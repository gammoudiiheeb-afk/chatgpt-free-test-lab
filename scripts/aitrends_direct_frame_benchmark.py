#!/usr/bin/env python3
"""One bounded, silent A/B benchmark; no automatic retries or production promotion."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import statistics
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / "plugin/skills/make-2d-video/kit"
OUT = ROOT / "direct-frame-evidence"
OUT.mkdir(exist_ok=True)
FRAMES = 96
SPECS = {"16x9": ("director-v1", 1280, 720), "9x16": ("director-v1-portrait", 720, 1280)}
BASE = "bd5c0d6f2166ad409dc9526c3788904eaf79fab1"
PAGE = os.sysconf("SC_PAGE_SIZE")
HZ = os.sysconf("SC_CLK_TCK")
INTERVAL = 0.10

def save(path, data):
    path.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8")

def proc_snapshot():
    """Linux RSS and CPU ticks by PID, including detached browser descendants."""
    result = {}
    for path in Path("/proc").iterdir():
        if not path.name.isdigit():
            continue
        try:
            s = (path / "stat").read_text()
            end = s.rfind(")")
            name = s[s.find("(")+1:end]
            fields = s[end+2:].split()
            pid = int(path.name)
            result[pid] = (name, int(fields[1]), int(fields[3]), int(fields[19]),
                           max(0, int(fields[21])) * PAGE, int(fields[11]) + int(fields[12]))
        except (OSError, ValueError, IndexError):
            pass
    return result

def kind(name):
    n = name.lower()
    if "chrome" in n or "chromium" in n:
        return "chrome"
    if n.startswith("node"):
        return "node"
    if n.startswith("ffmpeg"):
        return "ffmpeg"
    return "other"

def measure(cmd, log, deadline):
    start = time.monotonic()
    peaks = {"node": 0, "chrome": 0, "ffmpeg": 0, "target_sum": 0, "tree_sum": 0}
    render_peaks = peaks.copy()
    seen = {}
    cpu = {}
    count = 0
    rendering = False
    timed_out = False
    offset = 0
    with log.open("wb") as output, log.open("rb") as reader:
        proc = subprocess.Popen(cmd, cwd=KIT, stdout=output, stderr=subprocess.STDOUT, start_new_session=True)
        try:
            while True:
                snapshot = proc_snapshot()
                # Track by identity as well as ancestry, in case Chrome uses a new process session.
                ids = {p for p, r in snapshot.items() if p == proc.pid or r[2] == proc.pid or seen.get(p) == r[3]}
                changed = True
                while changed:
                    size = len(ids)
                    ids.update(p for p, r in snapshot.items() if r[1] in ids)
                    changed = len(ids) != size
                reader.seek(offset)
                new = reader.read()
                offset = reader.tell()
                if b"Rendering " in new and b" frames with " in new:
                    rendering = True
                if b"Rendered candidate" in new:
                    rendering = False
                totals = {"node": 0, "chrome": 0, "ffmpeg": 0, "other": 0}
                for p in ids:
                    n, _, _, identity, rss, ticks = snapshot[p]
                    seen[p] = identity
                    k = kind(n)
                    totals[k] += rss
                    if k == "ffmpeg":
                        cpu[(p, identity)] = max(ticks, cpu.get((p, identity), 0))
                values = {**{k: totals[k] for k in ("node","chrome","ffmpeg")},
                          "target_sum": sum(totals[k] for k in ("node","chrome","ffmpeg")),
                          "tree_sum": sum(totals.values())}
                for k, v in values.items():
                    peaks[k] = max(peaks[k], v)
                    if rendering:
                        render_peaks[k] = max(render_peaks[k], v)
                count += 1
                if proc.poll() is not None:
                    break
                if time.monotonic() >= deadline:
                    timed_out = True
                    break
                time.sleep(INTERVAL)
        finally:
            if proc.poll() is None:
                snapshot = proc_snapshot()
                for p, identity in seen.items():
                    if p in snapshot and snapshot[p][3] == identity:
                        try:
                            os.kill(p, signal.SIGKILL)
                        except ProcessLookupError:
                            pass
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                proc.wait()
    return {"exit_code": proc.returncode, "timed_out":timed_out, "wall_ms": (time.monotonic()-start)*1000,
            "rss_peak_bytes": peaks, "render_rss_peak_bytes": render_peaks,
            "sample_count": count, "sample_interval_ms": INTERVAL*1000,
            "ffmpeg_cpu_seconds_sampled_lower_bound": sum(cpu.values())/HZ}

def command(args, deadline):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError("benchmark deadline reached")
    return subprocess.check_output(args, stderr=subprocess.STDOUT, timeout=min(90, remaining), text=True)

def decoded_hashes(video, width, height, deadline):
    meta = json.loads(command(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(video)], deadline))
    streams = meta["streams"]
    assert len(streams) == 1 and streams[0]["codec_type"] == "video", "Expected silent video only"
    v = streams[0]
    assert (v["width"], v["height"], v["codec_name"], v["pix_fmt"], int(v["nb_frames"])) == (width,height,"h264","yuv420p",FRAMES), v
    assert v["avg_frame_rate"] == "24/1" and abs(float(meta["format"]["duration"])-4) <= 1/24, v
    content = command(["ffmpeg","-nostdin","-v","error","-xerror","-i",str(video),"-map","0:v:0","-fps_mode","passthrough","-c:v","rawvideo","-pix_fmt","yuv420p","-threads","1","-f","framemd5","-"],deadline)
    rows = [[x.strip() for x in line.split(",")] for line in content.splitlines() if line and not line.startswith("#")]
    assert len(rows) == FRAMES, "decoded frame count"
    assert [int(r[2]) for r in rows] == list(range(FRAMES)), "missing, duplicate, or nonsequential PTS"
    assert all(int(r[3])==1 and int(r[4])==width*height*3//2 for r in rows), "bad decoded frame shape/timing"
    return {"hashes":[r[-1] for r in rows],"metadata":v,"framemd5":content}

def one(ratio, mode, number, deadline, validation=False):
    example, w, h = SPECS[ratio]
    project = KIT / "examples" / example
    label = f"{ratio}-{'validation' if validation else 'r'+str(number)}-{mode}"
    dest = OUT / label
    dest.mkdir(exist_ok=False)
    print("BENCH_START", label, flush=True)
    build = project / "build"
    for name in ["preview.mp4","frame_pipeline_profile.json","visual_quality.json","camera_quality.json"]:
        (build/name).unlink(missing_ok=True)
    cmd = ["node","render.mjs","--project",f"examples/{example}","--from","0","--to","4","--workers","2","--format","png","--preset","medium","--crf","18","--frame-pipeline",mode,"--profile-render"]
    if validation:
        cmd += ["--input-hash"]
    info = measure(cmd,dest/"render.log",deadline)
    save(dest/"process.json",info)
    for name in ["frame_pipeline_profile.json","visual_quality.json","camera_quality.json"]:
        if (build/name).is_file():
            shutil.copy2(build/name,dest/name)
    if (project/"out/version_guard.json").is_file():
        shutil.copy2(project/"out/version_guard.json",dest/"version_guard.json")
    if info["timed_out"]:
        raise TimeoutError(f"{label}: benchmark wall-clock deadline reached; see partial process.json and render.log")
    assert info["exit_code"] == 0, f"{label}: render failed; see render.log"
    assert json.loads((dest/"version_guard.json").read_text())["status"] == "PASS"
    q = json.loads((dest/"visual_quality.json").read_text())
    assert q["status"] in ("REVIEW","PARTIALLY_TESTED") and q["planned_samples"] == q["reviewed_samples"] > 0, q["status"]
    c = json.loads((dest/"camera_quality.json").read_text())
    assert c["status"] in ("PASS","REVIEW"), c["status"]
    profile = json.loads((dest/"frame_pipeline_profile.json").read_text())
    assert profile["exit_code"] == 0 and profile["frames"] == FRAMES and profile["worker_count"] == 2
    assert sum(w["frames"] for w in profile["workers"]) == FRAMES
    assert info["render_rss_peak_bytes"]["target_sum"] > 0, "missing render RSS samples"
    video = dest/"preview.mp4"
    shutil.copy2(build/"preview.mp4",video)
    decoded = decoded_hashes(video,w,h,deadline)
    (dest/"decoded.framemd5").write_text(decoded["framemd5"])
    save(dest/"ffprobe.json",decoded["metadata"])
    # Keep only the first pair and validation videos for human review; every trial retains all hashes.
    if not validation and number != 1:
        video.unlink()
    keys = ["draw_js_ms","draw_rpc_ms","assert_ms","capture_transport_ms","raw_readback_ms","http_roundtrip_ms","http_receive_ms","bytes","pipe_wait_ms","browser_boot_ms","encoder_lifetime_ms","encoder_tail_ms"]
    sums = {k:sum(x.get(k,0) for x in profile["workers"]) for k in keys}
    result = {"ratio":ratio,"mode":mode,"round":number,"validation":validation,"render_ms":profile["render_ms"],
              "wall_ms":info["wall_ms"],"preflight_ms":profile["preflight_ms"],"qc_ms":profile["qc_ms"],"concat_ms":profile["concat_ms"],
              "rss_peak_bytes":info["rss_peak_bytes"],"render_rss_peak_bytes":info["render_rss_peak_bytes"],
              "ffmpeg_cpu_seconds_sampled_lower_bound":info["ffmpeg_cpu_seconds_sampled_lower_bound"],
              "worker_sums":sums,"browser_versions":[x["browser_version"] for x in profile["workers"]],
              "decoded_hashes":decoded["hashes"],"visual_qc":q["status"],"camera_qc":c["status"],
              "input_hashes":[h for worker in profile["workers"] for h in worker.get("input_hashes",[])] if validation else None}
    if validation:
        assert len(result["input_hashes"]) == FRAMES, "input hash coverage incomplete"
    save(dest/"result.json",result)
    print("BENCH_RESULT",json.dumps({k:v for k,v in result.items() if k not in ("decoded_hashes","input_hashes")},sort_keys=True),flush=True)
    return result

def summarize(results, validations, failures):
    data = {"base_commit":BASE,"head_commit":os.environ.get("GITHUB_SHA"),"silent":True,
            "audio_sync":"PENDING_APPROVED_AUDIO","method":"same runner, alternating AB/BA, process tree RSS sampled at 100 ms; worker times overlap",
            "ratios":{},"failures":failures}
    for ratio in SPECS:
        a = [r for r in results if r["ratio"]==ratio and r["mode"]=="png"]
        b = [r for r in results if r["ratio"]==ratio and r["mode"]=="rgba"]
        pairs = [(x,y) for x in a for y in b if x["round"]==y["round"]]
        row = {"completed_pairs":len(pairs),"a_runs":len(a),"b_runs":len(b)}
        if pairs:
            aa,bb=zip(*pairs)
            am=statistics.median(x["render_ms"] for x in aa)
            bm=statistics.median(x["render_ms"] for x in bb)
            peak_a=max(x["rss_peak_bytes"]["target_sum"] for x in aa)
            peak_b=max(x["rss_peak_bytes"]["target_sum"] for x in bb)
            same=all(r["decoded_hashes"]==aa[0]["decoded_hashes"] for r in [*aa,*bb])
            val=[r for r in validations if r["ratio"]==ratio]
            va=next((r for r in val if r["mode"]=="png"),None)
            vb=next((r for r in val if r["mode"]=="rgba"),None)
            raw_equal=(va["input_hashes"]==vb["input_hashes"] and va["decoded_hashes"]==vb["decoded_hashes"]==aa[0]["decoded_hashes"]) if va and vb else None
            worst=max((y["rss_peak_bytes"]["target_sum"]/x["rss_peak_bytes"]["target_sum"]-1)*100 for x,y in pairs)
            row.update(a_median_render_ms=am,b_median_render_ms=bm,speed_gain_percent=(1-bm/am)*100,
                       a_median_wall_ms=statistics.median(x["wall_ms"] for x in aa),b_median_wall_ms=statistics.median(x["wall_ms"] for x in bb),
                       a_max_rss_bytes=peak_a,b_max_rss_bytes=peak_b,max_peak_increase_percent=(peak_b/peak_a-1)*100,
                       worst_paired_peak_increase_percent=worst,decoded_all_equal=same,input_all_equal=raw_equal,
                       a_stage_medians={k:statistics.median(x["worker_sums"][k] for x in aa) for k in aa[0]["worker_sums"]},
                       b_stage_medians={k:statistics.median(x["worker_sums"][k] for x in bb) for k in bb[0]["worker_sums"]})
            row["threshold_pass"] = len(pairs)==3 and row["speed_gain_percent"]>=20 and row["max_peak_increase_percent"]<=10 and worst<=10 and same and raw_equal is True
        else:
            row["threshold_pass"]=False
        data["ratios"][ratio]=row
    data["decision"]="CANDIDATE_REVIEW_ONLY" if not failures and all(r["threshold_pass"] for r in data["ratios"].values()) else "KEEP_PNG_DEFAULT_NOT_APPROVED"
    return data

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--job-start",type=Path,required=True)
    args=parser.parse_args()
    # Two minutes reserved for artifact upload/cleanup under the 18-minute job cap.
    remaining=float(args.job_start.read_text().strip())+16*60-time.time()
    deadline=time.monotonic()+max(0,remaining)
    results=[]; validations=[]; failures=[]
    def run_pair(ratio, n, validation=False):
        prior=[r["wall_ms"]/1000 for r in results if r["ratio"]==ratio]
        estimate=max(125,2.6*max(prior,default=55)) if validation else max(120,2.35*max(prior,default=55))
        if deadline-time.monotonic()<estimate:
            raise TimeoutError(f"budget cannot safely accommodate {ratio} {'input-pixel parity' if validation else 'timed round '+str(n)} pair")
        for mode in (("rgba","png") if not validation and n%2==0 else ("png","rgba")):
            record=one(ratio,mode,n,deadline,validation=validation)
            (validations if validation else results).append(record)
            save(OUT/"partial-summary.json",summarize(results,validations,failures))
    try:
        # Establish a timed pair in both aspects, then untimed input parity in both.
        # Keep remaining timed repetitions independent of the extra hashing work.
        for ratio in SPECS:
            run_pair(ratio,1)
        for ratio in SPECS:
            run_pair(ratio,0,validation=True)
        for n in (2,3):
            for ratio in SPECS:
                run_pair(ratio,n)
    except Exception as e:
        details=e.output if isinstance(e,subprocess.CalledProcessError) else None
        failures.append(f"{type(e).__name__}: {e}" + ("; output: "+str(details)[-2000:] if details else ""))
        print("BENCH_LIMIT_OR_FAILURE",failures[-1],flush=True)
    summary=summarize(results,validations,failures)
    save(OUT/"summary.json",summary)
    print("BENCH_SUMMARY",json.dumps(summary,sort_keys=True),flush=True)
    # A failed gate or budget cutoff must not be mistaken for a successful acceptance.
    return 0 if summary["decision"]=="CANDIDATE_REVIEW_ONLY" else 2

if __name__=="__main__":
    raise SystemExit(main())
