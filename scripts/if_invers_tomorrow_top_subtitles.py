"""Revise top subtitles and finish the current Short under explicit user authorization.

The official Production Manager owns every state transition and saved review.
Pending approval tokens are retained only in private checkpoints and memory.
"""
from __future__ import annotations

from datetime import datetime, timezone
from fractions import Fraction
import hashlib
import json
import math
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SLUG = "if-invers-tomorrow-short"
REPOSITORY = "gammoudiiheeb-afk/chatgpt-free-test-lab"
SOURCE = ROOT / "video-projects" / SLUG
BUNDLED = ROOT / "plugin/skills/make-2d-video/kit"
STUDIO = ROOT / "work/aitrends-2d-studio"
PROJECT = STUDIO / "projects" / SLUG
REPORTS = ROOT / "reports/if-invers-tomorrow-top-subtitles"
CHECKPOINTS = ROOT / "work/top-subtitles-checkpoints"
VOICE_SHA = "8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905"
PROJECT_ID = "da994519839f44edaa07aacd9a6db1db"
STORYBOARD_REVIEW = "e04b192f610f4361b0e366f17aee3409"
STYLE_REVIEW = "035ffb2fc3a6437bb589ae083894f09d"
FIRST_BATCH_REVIEW = "21cc73154748475fb92c0735338d4146"
FPS = 24
FRAME_COUNT = 1402
EDITABLE = ("scenes/shared/captions.js", "scenes/batches/batch-003/final-choice.js")
SOURCE_REVISION = SOURCE / "top-subtitles"
STAGE_ORDER = ["intake", "storyboard", "style", "batch-001", "batch-002", "batch-003", "sound", "preview", "final"]
TIMELINE_SHA = "af51e8ec0ec9d95fe4ae0fe43cbece435cff94a287acfe8bc073f6d994791b5a"
SECRETS: set[str] = set()


def now():
    return datetime.now(timezone.utc).isoformat()


def digest(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def sanitize(value):
    if isinstance(value, dict):
        return {key: "[kept in project checkpoint]" if key == "token" else sanitize(child)
                for key, child in value.items()}
    if isinstance(value, list):
        return [sanitize(child) for child in value]
    if isinstance(value, str):
        for secret in SECRETS:
            value = value.replace(secret, "[kept in project checkpoint]")
    return value


def register_tokens(value):
    if isinstance(value, dict):
        for key, child in value.items():
            if key == "token" and isinstance(child, str):
                SECRETS.add(child)
            else:
                register_tokens(child)
    elif isinstance(value, list):
        for child in value:
            register_tokens(child)


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(sanitize(value), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def run(label, command, *, cwd=STUDIO, private_json=False, live=False):
    command = [str(part) for part in command]
    if private_json and live:
        raise ValueError("Private manager JSON must be sanitized before logging")
    if live:
        process = subprocess.Popen(command, cwd=cwd, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        lines = []
        assert process.stdout is not None
        for line in process.stdout:
            safe = sanitize(line)
            lines.append(safe)
            print(safe, end="", flush=True)
        returncode = process.wait()
        output = "".join(lines)
    else:
        result = subprocess.run(command, cwd=cwd, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        output, returncode = result.stdout, result.returncode
    value = None
    if private_json and returncode == 0:
        value = json.loads(output)
        register_tokens(value)
        output = json.dumps(sanitize(value), ensure_ascii=False, indent=2) + "\n"
    safe_output = sanitize(output)
    logs = REPORTS / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    (logs / f"{label}.log").write_text(safe_output, encoding="utf-8")
    write_json(logs / f"{label}.command.json", {
        "command": command, "cwd": str(cwd), "returncode": returncode, "completed_at": now(),
    })
    print(f"[{label}] exit {returncode}", flush=True)
    if not live:
        print(safe_output, end="" if safe_output.endswith("\n") else "\n", flush=True)
    if returncode:
        raise RuntimeError(f"{label} failed; inspect the sanitized saved log")
    return value if private_json else output


def manager(action, *extra):
    result = run("manager-" + action, [sys.executable, "tools/production_manager.py", action,
        "--project", f"projects/{SLUG}", *extra], private_json=True)
    write_json(REPORTS / f"manager-{action}.json", result)
    return result


def install(render_dependencies):
    guard = BUNDLED / "tools/version_guard.py"
    plan = json.loads(run("version-plan", [sys.executable, guard, "plan", "--target", STUDIO, "--json"], cwd=ROOT))
    if plan.get("files", {}).get("modified") or plan.get("files", {}).get("unsafe"):
        raise RuntimeError("Version Guard found unsafe or modified runtime files")
    run("version-upgrade", [sys.executable, guard, "upgrade", "--target", STUDIO, "--apply", "--json"], cwd=ROOT)
    check = json.loads(run("version-check", [sys.executable, "tools/version_guard.py", "check", "--json"]))
    if check.get("status") != "PASS":
        raise RuntimeError("Selected runtime did not pass Version Guard")
    if render_dependencies:
        run("npm-ci", ["npm", "ci", "--no-audit", "--no-fund", "--ignore-scripts"])
        run("chrome-version", ["/opt/google/chrome/chrome", "--version"])
        run("node-version", ["node", "--version"])
    run("audio-dependencies", [sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "numpy", "scipy"])


def restore(request):
    source = request["source_checkpoint"]
    if Path(source["file_name"]).name != source["file_name"]:
        raise ValueError("Checkpoint filename must be a basename")
    if type(source["run_id"]) is not int or source["run_id"] <= 0:
        raise ValueError("Invalid source run ID")
    downloads = ROOT / "work/top-subtitles-source-checkpoint"
    downloads.mkdir(parents=True, exist_ok=True)
    if PROJECT.exists():
        raise RuntimeError("Refusing to overwrite an existing project")
    run("checkpoint-download", ["gh", "run", "download", source["run_id"], "--repo", REPOSITORY,
        "--name", source["artifact_name"], "--dir", downloads], cwd=ROOT)
    archive_path = downloads / source["file_name"]
    if not archive_path.is_file() or digest(archive_path) != source["sha256"]:
        raise RuntimeError("Source checkpoint hash mismatch")
    target = STUDIO / "projects"
    target.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive_path) as archive:
        if archive.testzip() is not None or sum(item.file_size for item in archive.infolist()) > 1_000_000_000:
            raise RuntimeError("Invalid or unexpectedly large checkpoint")
        for item in archive.infolist():
            path = PurePosixPath(item.filename)
            if (path.is_absolute() or ".." in path.parts or "\\" in item.filename
                or not path.parts or path.parts[0] != SLUG or stat.S_ISLNK(item.external_attr >> 16)):
                raise RuntimeError("Unsafe checkpoint entry")
        archive.extractall(target)
    state = read_json(PROJECT / "production/state.json")
    register_tokens(state)
    if state.get("project_id") != PROJECT_ID:
        raise RuntimeError("Restored checkpoint belongs to another project")
    if digest(PROJECT / "input/voiceover.wav") != VOICE_SHA or digest(SOURCE / "source/voiceover.wav") != VOICE_SHA:
        raise RuntimeError("Original narration hash mismatch")
    return manager("status")


def protect_existing():
    paths = []
    for folder in ("input", "story", "timeline", "style", "scenes", "production/reviews"):
        paths.extend(p for p in (PROJECT / folder).rglob("*") if p.is_file())
    return {p.relative_to(PROJECT).as_posix(): digest(p) for p in sorted(paths)
            if p.relative_to(PROJECT).as_posix() not in EDITABLE}


def check_preserved(before, original_config):
    for relative, expected in before.items():
        if not (PROJECT / relative).is_file() or digest(PROJECT / relative) != expected:
            raise RuntimeError("An original source or saved review changed: " + relative)
    cfg = read_json(PROJECT / "config.json")
    allowed = json.loads(json.dumps(original_config))
    allowed.setdefault("music", {})["enabled"] = False
    allowed.setdefault("sfx", {})["enabled"] = False
    if cfg != allowed:
        raise RuntimeError("Config changed beyond the requested voice-only sound settings")
    if digest(PROJECT / "timeline/words.json") != TIMELINE_SHA:
        raise RuntimeError("Original word timings changed")
    write_json(REPORTS / "preservation.json", {"status": "PASS", "protected_count": len(before),
        "sha256": before, "voice_sha256": VOICE_SHA, "timeline_sha256": TIMELINE_SHA,
        "allowed_changes": [*EDITABLE, "config.music.enabled=false", "config.sfx.enabled=false"]})


def apply_revision(copy):
    for relative in EDITABLE:
        source, target = SOURCE_REVISION / relative, PROJECT / relative
        if not source.is_file() or source.is_symlink() or not target.is_file():
            raise RuntimeError("Required caption revision source is missing: " + relative)
        if copy:
            shutil.copy2(source, target)
        if digest(source) != digest(target):
            raise RuntimeError("Restored caption source differs from the reviewed revision: " + relative)
    cfg = read_json(PROJECT / "config.json")
    if copy:
        cfg.setdefault("music", {})["enabled"] = False
        cfg.setdefault("sfx", {})["enabled"] = False
        (PROJECT / "config.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if cfg.get("music", {}).get("enabled") is not False or cfg.get("sfx", {}).get("enabled") is not False:
        raise RuntimeError("This revision requires original-voice-only sound")


def require_stage(status, stage, state=None):
    current = status.get("active") or {}
    if current.get("id") != stage or (state and current.get("status") != state):
        raise RuntimeError("Expected active stage " + stage + " / " + str(state))
    for prior in status["stages"][:STAGE_ORDER.index(stage)]:
        if prior["status"] != "APPROVED":
            raise RuntimeError("Unapproved predecessor: " + prior["id"])
    for later in status["stages"][STAGE_ORDER.index(stage) + 1:]:
        if later["status"] != "NOT_STARTED":
            raise RuntimeError("A later stage started unexpectedly: " + later["id"])
    return current


def approve_inspected(request, status):
    accepted = request.get("director_review")
    if not accepted:
        return status
    current = status.get("active") or {}
    if current.get("status") != "AWAITING_APPROVAL" or accepted.get("stage") != current.get("id"):
        raise RuntimeError("Director review does not name the current pending stage")
    review = current.get("review", {})
    if accepted.get("review_id") != review.get("id") or accepted.get("decision") != "ACCEPTED_AFTER_INSPECTION":
        raise RuntimeError("Exact current inspected review is required before approval")
    actual = {x["original"]: x["sha256"] for x in review.get("files", [])}
    if accepted.get("review_files_sha256") != actual or not accepted.get("scope") or not accepted.get("findings"):
        raise RuntimeError("Director evidence must cover the exact saved review files")
    token = current.get("submission", {}).get("token")
    if not token:
        raise RuntimeError("Current native approval token is missing")
    # The latest user request explicitly delegates revision, review and complete
    # export. This records assistant inspection under that authorization; it does
    # not claim the user personally watched a not-yet-delivered review.
    manager("approve", "--token", token)
    write_json(REPORTS / "accepted-director-review.json", {
        "authorization": request["owner_authorization"], "director_review": accepted,
        "approval_basis": "User requested complete export after assistant review, superseding previous conversational stage stops."})
    return manager("status")


def collect_review(status):
    current = status.get("active") or {}
    review = current.get("review", {})
    if not review.get("id") or not review.get("files"):
        raise RuntimeError("Native stage did not generate a review")
    paths = {}
    for item in review["files"]:
        relative = PurePosixPath(item["path"])
        if relative.is_absolute() or ".." in relative.parts:
            raise RuntimeError("Unsafe review path")
        source = PROJECT / str(relative)
        if digest(source) != item["sha256"]:
            raise RuntimeError("Native saved review hash differs")
        destination = REPORTS / "saved-review" / str(relative)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
        paths[item["original"]] = source
    return review, paths


def copy_reports():
    for p in (PROJECT / "out").glob("*"):
        if p.is_file() and p.suffix in {".json", ".md"}:
            dest = REPORTS / "native-reports" / p.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dest)
    p = PROJECT / "build/visual_qc/review_contact_sheet.png"
    if p.is_file():
        shutil.copy2(p, REPORTS / "native-contact-sheet.png")


def visual_media(media, qc_path, stage, final=False):
    story = read_json(PROJECT / "story/shots.json")["shots"]
    if stage.startswith("batch-"):
        data = next(s for s in read_json(PROJECT / "production/state.json")["stages"] if s["id"] == stage)
        shot_ids = data["shots"]
        start, end = math.ceil(data["start"] * FPS), math.ceil(data["end"] * FPS)
    else:
        start, end, shot_ids = 0, FRAME_COUNT, [s["id"] for s in story]
    probe = json.loads(run("media-probe", ["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", media]))
    videos = [s for s in probe["streams"] if s.get("codec_type") == "video"]
    audios = [s for s in probe["streams"] if s.get("codec_type") == "audio"]
    size = (1080, 1920) if final else (540, 960)
    expected_audio = 0 if stage.startswith("batch-") else 1
    if len(videos) != 1 or len(audios) != expected_audio:
        raise RuntimeError("Unexpected video/audio stream count")
    v = videos[0]
    if (v.get("codec_name") != "h264" or (v["width"], v["height"]) != size
        or Fraction(v["avg_frame_rate"]) != FPS or int(v["nb_read_frames"]) != end - start
        or abs(float(v["duration"]) - (end - start) / FPS) > 1 / FPS):
        raise RuntimeError("Decoded video dimensions, frame count or timeline are wrong")
    run("media-full-decode", ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", media, "-f", "null", "-"])
    qc = read_json(qc_path)
    count = 3 * len(shot_ids)
    camera = qc.get("camera", {})
    if qc.get("planned_samples") != count or qc.get("reviewed_samples") != count:
        raise RuntimeError("Native sampled pixel coverage is incomplete")
    if (camera.get("scope") != "motion" or camera.get("status") not in {"PASS", "REVIEW"}
        or camera.get("frame_range") != [start, end] or camera.get("checked_frames") != end - start
        or camera.get("observed_frames") != end - start or camera.get("untested_shots") != 0
        or {s.get("shot_id") for s in camera.get("shots", [])} != set(shot_ids)):
        raise RuntimeError("Native per-frame camera coverage is incomplete")
    gaps = read_json(PROJECT / "out/missing_visual_assets.json")
    if gaps.get("total_missing") != 0:
        raise RuntimeError("A visual asset or shot registration is missing")
    write_json(REPORTS / "media-verification.json", {"status": "PASS", "stage": stage,
        "sha256": digest(media), "width": size[0], "height": size[1], "frames": end-start,
        "fps": FPS, "range": [start, end], "duration": (end-start)/FPS, "audio_streams": expected_audio,
        "camera_status": camera["status"], "camera_frames": camera["checked_frames"],
        "pixel_qc_status": qc.get("status"), "pixel_samples": count,
        "scope": "Decoded media integrity, exact frame timeline, complete native camera evidence and sampled pixel QC; actual visual inspection remains separate."})
    return start, end, [s for s in story if s["id"] in shot_ids]


def inspection_frames(media, stage, coverage):
    start, end, shots = coverage
    spec = read_json(SOURCE_REVISION / "caption-layout-spec.json")
    times = []
    for s in shots:
        times.extend(s["start"] + (s["end"] - s["start"]) * k for k in (.18, .5, .82))
    keys = [stage] if stage.startswith("batch-") else ["batch-001", "batch-002", "batch-003"]
    for key in keys:
        times.extend(spec["visual_review_times"][key])
    frames = sorted(set(max(start, min(end-1, round(t * FPS))) for t in times))
    folder = REPORTS / "inspection-frames"
    folder.mkdir(parents=True, exist_ok=True)
    selected = "+".join(f"eq(n\\,{n-start})" for n in frames)
    run("inspection-extract", ["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror", "-i", media,
        "-vf", "select=" + selected, "-vsync", "0", "-q:v", "2", folder / "frame_%03d.jpg"])
    actual = sorted(folder.glob("frame_*.jpg"))
    if len(actual) != len(frames):
        raise RuntimeError("Inspection frames incomplete")
    write_json(folder / "index.json", {"source_sha256": digest(media), "range": [start, end], "fps": FPS,
        "frames": [{"file": p.name, "absolute_frame": n, "global_seconds": n / FPS,
                    "local_seconds": (n-start)/FPS, "shot": next(s["id"] for s in shots if s["start"] <= n/FPS < s["end"]),
                    "sheet": i // 16 + 1, "cell": i % 16 + 1}
                   for i, (p, n) in enumerate(zip(actual, frames))]})
    run("inspection-sheets", ["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror", "-framerate", "1",
        "-i", folder / "frame_%03d.jpg", "-vf", "scale=216:384,tile=4x4:padding=6:margin=6:color=0x111111",
        "-frames:v", math.ceil(len(actual)/16), REPORTS / "inspection_sheet_%02d.png"])


def sound_paths():
    state = read_json(PROJECT / "production/state.json")
    sound = next(s for s in state["stages"] if s["id"] == "sound")
    paths = {x["original"]: PROJECT / x["path"] for x in sound.get("review", {}).get("files", [])}
    if not {"build/voice_full.wav", "build/mix.wav"} <= set(paths):
        raise RuntimeError("Current native sound review is missing")
    return paths


def audit_audio(stage, media=None):
    paths = sound_paths()
    cmd = [sys.executable, ROOT / "scripts/audit_original_audio.py", "--project", PROJECT,
        "--voice-stem", paths["build/voice_full.wav"], "--master", paths["build/mix.wav"],
        "--report", REPORTS / f"{stage}-audio-sync.json", "--write-listening-excerpts"]
    if media:
        cmd.extend(["--video", media])
    if stage == "preview":
        cmd.extend(["--expected-width", "540", "--expected-height", "960"])
    run("original-audio-sync", cmd, live=True)


def checkpoint(stage, status):
    CHECKPOINTS.mkdir(parents=True, exist_ok=True)
    target = CHECKPOINTS / f"{SLUG}-top-subtitles-{stage}.zip"
    final = stage == "final"
    kept = []
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        for p in sorted(PROJECT.rglob("*")):
            if p.is_symlink():
                raise RuntimeError("Project symlink in checkpoint")
            if not p.is_file():
                continue
            rel = p.relative_to(PROJECT)
            if "__pycache__" in rel.parts:
                continue
            if rel.parts[0] == "out" and not final:
                continue
            if rel.parts[0] == "build" and not (final and len(rel.parts) == 2 and
                (p.suffix == ".json" or p.name in {"video_silent.mp4", "mix.wav", "voice_full.wav"})):
                continue
            archive.write(p, p.relative_to(PROJECT.parent).as_posix())
            kept.append(rel.as_posix())
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise RuntimeError("Checkpoint CRC failed")
    write_json(REPORTS / "checkpoint.json", {"file_name": target.name, "sha256": digest(target),
        "size_bytes": target.stat().st_size, "run_id": os.getenv("GITHUB_RUN_ID"),
        "artifact_name": f"if-invers-tomorrow-top-subtitles-project-{os.getenv('GITHUB_RUN_ID')}-{os.getenv('GITHUB_RUN_ATTEMPT')}",
        "active": status.get("active"), "included_files": kept,
        "state_policy": "Native manager state and tokens remain in the private continuation checkpoint only."})


def main():
    REPORTS.mkdir(parents=True, exist_ok=True)
    try:
        request = read_json(SOURCE / "top-subtitles-request.json")
        phase = request.get("phase")
        stage = request.get("stage")
        if request.get("schema") != "if-invers.top-subtitles-request.v1" or phase not in {"preflight", "render"}:
            raise RuntimeError("Unsupported revision request")
        authorization = request.get("owner_authorization", {})
        if (authorization.get("complete_export_after_assistant_review") is not True or
            authorization.get("publish_youtube") is not False or not authorization.get("message")):
            raise RuntimeError("Explicit user completion scope is required")
        install(True)
        status = restore(request)
        before = protect_existing()
        original_config = read_json(PROJECT / "config.json")
        if phase == "preflight":
            if request.get("director_review"):
                raise RuntimeError("Preflight cannot approve a review")
            manager("reopen", "--stage", "batch-001", "--reason", "User requested upper safe subtitles in all three parts and complete reviewed export with original voice.")
            apply_revision(copy=True)
            status = manager("status")
            require_stage(status, "batch-001")
            manager("begin")
            run("top-subtitles-preflight", ["node", ROOT / "scripts/if_invers_tomorrow_top_preflight.mjs",
                "--studio", STUDIO, "--project", PROJECT, "--reports", REPORTS], live=True)
            status = manager("status")
            require_stage(status, "batch-001", "IN_PROGRESS")
            stage = "preflight"
        else:
            if stage not in STAGE_ORDER[3:]:
                raise RuntimeError("Unknown render stage")
            apply_revision(copy=False)
            status = approve_inspected(request, status)
            require_stage(status, stage)
            if (status.get("active") or {}).get("status") == "AWAITING_APPROVAL":
                raise RuntimeError("Current review must be inspected before continuing")
            manager("begin")
            gl = request.get("renderer_gl")
            if gl not in {"auto", "swiftshader"} or request.get("workers", 2) != 2:
                raise RuntimeError("Use a reviewed native graphics backend and two workers")
            if stage == "sound":
                run("native-sound", [sys.executable, "audio/mix.py", "--project", f"projects/{SLUG}", "--audio-only"], live=True)
                status = manager("status")
                collect_review(status)
                audit_audio("sound")
            else:
                cmd = ["node", "render.mjs", "--project", f"projects/{SLUG}", "--workers", "2", "--format", "jpeg", "--gl", gl]
                if stage.startswith("batch-"):
                    cmd.append("--batch-preview")
                elif stage == "preview":
                    cmd.append("--review-preview")
                run("native-render", cmd, live=True)
                if stage == "final":
                    run("native-final-mux", [sys.executable, "audio/mix.py", "--project", f"projects/{SLUG}"], live=True)
                    media = PROJECT / "out/What_If_You_Got_a_Message_From_Tomorrow.mp4"
                    qc_path = PROJECT / "build/visual_quality.json"
                else:
                    status = manager("status")
                    _, paths = collect_review(status)
                    key = "build/batch_preview.mp4" if stage.startswith("batch-") else "build/review_preview.mp4"
                    media, qc_path = paths[key], paths["build/visual_quality.json"]
                coverage = visual_media(media, qc_path, stage, final=stage == "final")
                inspection_frames(media, stage, coverage)
                if stage in {"preview", "final"}:
                    audit_audio(stage, media)
                if stage == "final":
                    gate = read_json(PROJECT / "out/delivery_safety.json")
                    if gate.get("status") != "PASS" or gate.get("media", {}).get("sha256") != digest(media):
                        raise RuntimeError("Final delivery safety receipt mismatch")
                    shutil.copy2(media, REPORTS / "If_Invers_Message_From_Tomorrow_1080x1920.mp4")
            if stage != "final":
                manager("submit")
            status = manager("status")
            if stage == "final":
                final_state = next(s for s in status["stages"] if s["id"] == "final")
                if final_state["status"] != "DELIVERED":
                    raise RuntimeError("Native final stage is not delivered")
            else:
                require_stage(status, stage, "AWAITING_APPROVAL")
                collect_review(status)
        copy_reports()
        check_preserved(before, original_config)
        checkpoint(stage, status)
        write_json(REPORTS / "result.json", {"phase": phase, "stage": stage,
            "active": status.get("active"), "stages": status["stages"],
            "user_authorization": request["owner_authorization"], "commit": os.getenv("GITHUB_SHA"),
            "run_id": os.getenv("GITHUB_RUN_ID"), "renderer_gl": request.get("renderer_gl"),
            "completed_at": now(), "youtube_published": False,
            "scope": "Revised existing scenes and preserved complete original voice/timings. Native manager and engine unchanged."})
        return 0
    except Exception as error:
        write_json(REPORTS / "failure.json", {"error": str(error), "at": now()})
        print("FAILED: " + sanitize(str(error)), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())


