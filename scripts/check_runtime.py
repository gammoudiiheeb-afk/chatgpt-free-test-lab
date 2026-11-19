#!/usr/bin/env python3
"""Free-only integration tests; never disable Chrome sandbox."""
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "reports"
OUT.mkdir(exist_ok=True)
results = []

def run(name, args, timeout=60, cwd=None):
    print("TEST", name, flush=True)
    try:
        p = subprocess.run(args, cwd=cwd or ROOT, text=True, capture_output=True, timeout=timeout)
        status = "PASS" if p.returncode == 0 else "FAIL"
        record = {"name":name,"status":status,"exit_code":p.returncode,
                  "stdout":p.stdout[-6000:],"stderr":p.stderr[-6000:],"command":args}
    except Exception as exc:
        record = {"name":name,"status":"FAIL","exit_code":None,"stdout":"","stderr":str(exc),"command":args}
    results.append(record)
    print(record["status"], record["exit_code"], record["stderr"][-350:], flush=True)
    return record

def fail(name, reason):
    results.append({"name":name,"status":"FAIL","exit_code":None,"stderr":reason,"stdout":""})
    print("FAIL",name,reason,flush=True)

run("python_subprocess", [sys.executable,"-c","print('PYTHON_CHILD_PASS')"])
node, npm = shutil.which("node"), shutil.which("npm")
if node:
    run("node_version", [node,"--version"])
    run("node_subprocess", [node,"-e","const p=require('child_process').spawnSync(process.execPath,['-e',\"console.log('NODE_CHILD_PASS')\"],{encoding:'utf8'}); if(p.status!==0 || !p.stdout.includes('NODE_CHILD_PASS')) process.exit(1); console.log(p.stdout)"])
else:
    fail("node_version", "Node is missing")
    fail("node_subprocess", "Node is missing")
if npm:
    run("npm_version", [npm,"--version"])
    with tempfile.TemporaryDirectory() as tmp:
        installed = run("npm_install", [npm,"install","--prefix",tmp,"--ignore-scripts","--no-audit","--no-fund","is-number@7.0.0"],timeout=120)
        if installed["status"]=="PASS" and node:
            run("npm_import", [node,"-e","const f=require(process.argv[1]); if(!f(42)||f('bad')) process.exit(1); console.log('NPM_IMPORT_PASS')",str(Path(tmp)/"node_modules"/"is-number")])
        else: fail("npm_import","npm install failed")
else:
    fail("npm_version", "npm is missing")
    fail("npm_install", "npm is missing")
    fail("npm_import", "npm is missing")
ffmpeg, ffprobe = shutil.which("ffmpeg"),shutil.which("ffprobe")
mp4 = OUT/"one_second_test.mp4"
if ffmpeg:
    r = run("ffmpeg_mp4", [ffmpeg,"-hide_banner","-loglevel","error","-y","-f","lavfi","-i","testsrc2=size=320x180:rate=25","-t","1","-c:v","libx264","-pix_fmt","yuv420p",str(mp4)],timeout=90)
    if r["status"]=="PASS" and (not mp4.exists() or not mp4.stat().st_size):
        r["status"]="FAIL"; r["stderr"]+="\nNo valid output file"
else: fail("ffmpeg_mp4","ffmpeg is missing")
if ffprobe and mp4.exists() and mp4.stat().st_size:
    r = run("ffprobe_mp4",[ffprobe,"-v","error","-show_entries","stream=codec_name,width,height,nb_frames:format=duration","-of","json",str(mp4)])
    if r["status"]=="PASS":
        try:
            d=json.loads(r["stdout"]); s=d["streams"][0]
            assert s["codec_name"]=="h264" and s["width"]==320 and s["height"]==180
            assert 0.95<=float(d["format"]["duration"])<=1.05
        except Exception as exc: r["status"]="FAIL"; r["stderr"]+="\nMetadata invalid: "+str(exc)
else: fail("ffprobe_mp4","ffprobe or MP4 missing")
chrome=next((shutil.which(v) for v in ("google-chrome","google-chrome-stable","chromium","chromium-browser") if shutil.which(v)),None)
if chrome:
    with tempfile.TemporaryDirectory() as tmp:
        shot=OUT/"chrome_screenshot.png"
        r=run("chrome_secure_headless",[chrome,"--headless=new","--disable-gpu","--no-first-run","--disable-background-networking",f"--user-data-dir={tmp}","--window-size=800,450",f"--screenshot={shot}",(ROOT/"tests"/"secure_chromium.html").resolve().as_uri()],timeout=60)
        if r["status"]=="PASS" and (not shot.exists() or shot.read_bytes()[:8]!=b"\x89PNG\r\n\x1a\n"):
            r["status"]="FAIL"; r["stderr"]+="\nNo valid screenshot"
else: fail("chrome_secure_headless","Chrome/Chromium executable not found")
passed=sum(x["status"]=="PASS" for x in results)
report={"timestamp":datetime.now(timezone.utc).isoformat(),"system":platform.platform(),"passed":passed,"total":len(results),"tests":results}
(OUT/"results.json").write_text(json.dumps(report,indent=2))
summary="# Free video environment test\n\n"+f"**{passed}/{len(results)} PASS**\n\n"+"| Test | Result | Exit |\n|---|---|---|\n"+"".join(f"| {r['name']} | {r['status']} | {r['exit_code']} |\n" for r in results)
(OUT/"SUMMARY.md").write_text(summary)
if os.environ.get("GITHUB_STEP_SUMMARY"):
    with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as f: f.write(summary)
print(summary)
sys.exit(0 if passed==len(results) else 1)
