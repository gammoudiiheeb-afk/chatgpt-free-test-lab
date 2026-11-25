"""Prepare the selected aiTrends kit and submit one real, unapproved intake.

This driver never approves a review or creates production shots. The official
manager remains the only writer of project state and saved review snapshots.
"""

from __future__ import annotations

import argparse
from array import array
from datetime import datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import wave
import zipfile


ROOT = Path(__file__).resolve().parents[1]
BUNDLED = ROOT / "plugin/skills/make-2d-video/kit"
STUDIO = ROOT / "work/aitrends-2d-studio"
SLUG = "if-invers-tomorrow-short"
PROJECT = STUDIO / "projects" / SLUG
REPORTS = ROOT / "reports" / SLUG
SOURCE = ROOT / "video-projects" / SLUG / "source/voiceover.wav"
SOURCE_SHA256 = "8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905"
SELECTED_COMMIT = "bd9cb5fc57ae9179911c389c3574e020b674f248"
CHECKPOINT = ROOT / "work/checkpoints" / f"{SLUG}-intake.zip"


def now():
    return datetime.now(timezone.utc).isoformat()


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def run(label, command, *, cwd=STUDIO):
    """Capture the real output and fail on a nonzero command status."""
    folder = REPORTS / "logs"
    folder.mkdir(parents=True, exist_ok=True)
    print(f"[{label}] {subprocess.list2cmdline([str(x) for x in command])}", flush=True)
    completed = subprocess.run([str(x) for x in command], cwd=cwd, text=True,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    (folder / f"{label}.log").write_text(completed.stdout, encoding="utf-8")
    print(completed.stdout, end="" if completed.stdout.endswith("\n") else "\n", flush=True)
    write_json(folder / f"{label}.command.json", {
        "command": [str(x) for x in command], "cwd": str(cwd),
        "returncode": completed.returncode, "completed_at": now(),
    })
    if completed.returncode:
        raise RuntimeError(f"{label} failed with exit code {completed.returncode}; see saved log")
    return completed.stdout


def json_command(label, command, *, cwd=STUDIO):
    value = json.loads(run(label, command, cwd=cwd))
    write_json(REPORTS / f"{label}.json", value)
    return value


def source_check():
    if not SOURCE.is_file() or SOURCE.is_symlink():
        raise RuntimeError("The original narration must be a regular WAV file in the declared source path")
    actual = sha256(SOURCE)
    if actual != SOURCE_SHA256:
        raise RuntimeError("The original narration SHA-256 does not match the supplied recording")
    return actual


def setup():
    source_check()
    guard = BUNDLED / "tools/version_guard.py"
    plan = json_command("version-plan", [sys.executable, guard, "plan", "--target", STUDIO, "--json"], cwd=ROOT)
    conflicts = plan.get("files", {})
    if conflicts.get("modified") or conflicts.get("unsafe"):
        raise RuntimeError("Version Guard found modified or unsafe paths; no overwrite attempted")
    json_command("version-install", [sys.executable, guard, "upgrade", "--target", STUDIO, "--apply", "--json"], cwd=ROOT)
    installed = json_command("version-check", [sys.executable, "tools/version_guard.py", "check", "--json"])
    if installed.get("status") != "PASS":
        raise RuntimeError("Installed runtime failed Version Guard")
    run("npm-ci", ["npm", "ci", "--no-audit", "--no-fund", "--ignore-scripts"])
    # Doctor checks the bundled browser's presence even when rendering uses Chrome.
    run("playwright-browser", ["npx", "--no-install", "playwright", "install", "chromium"])
    run("playwright-libraries", ["npx", "--no-install", "playwright", "install-deps", "chromium"])
    for label, command in (
        ("node-version", ["node", "--version"]),
        ("python-version", [sys.executable, "--version"]),
        ("python-packages", [sys.executable, "-m", "pip", "freeze"]),
        ("npm-packages", ["npm", "ls", "--depth=0"]),
        ("chrome-version", ["/opt/google/chrome/chrome", "--version"]),
        ("ffmpeg-version", ["ffmpeg", "-version"]),
    ):
        run(label, command)
    write_json(REPORTS / "provenance.json", {
        "selected_plugin_commit": SELECTED_COMMIT,
        "workflow_commit": os.getenv("GITHUB_SHA"),
        "workflow_run_id": os.getenv("GITHUB_RUN_ID"),
        "workflow_run_attempt": os.getenv("GITHUB_RUN_ATTEMPT"),
        "repository": os.getenv("GITHUB_REPOSITORY"),
        "branch": os.getenv("GITHUB_REF_NAME"),
        "runtime_release": "0.5.1",
        "release_manifest_sha256": sha256(BUNDLED / "release-manifest.json"),
        "original_voice_sha256": SOURCE_SHA256,
        "created_at": now(),
    })


def copy_evidence(source, relative_destination):
    destination = REPORTS / "browser-preflight" / relative_destination
    if not source.exists():
        raise RuntimeError(f"Expected browser evidence was not created: {source}")
    if source.is_dir():
        shutil.copytree(source, destination, dirs_exist_ok=True)
    else:
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)


def preflight():
    doctor = run("doctor", [sys.executable, "tools/doctor.py"])
    # The supplied doctor prints missing prerequisites but returns zero.
    if "MISSING " in doctor or "All good." not in doctor:
        raise RuntimeError("Doctor did not confirm every prerequisite; inspect its saved output")
    run("reaction-time-sheet", ["node", "render.mjs", "--project", "examples/reaction-time", "--sheet", "--scale", "0.3"])
    copy_evidence(STUDIO / "examples/reaction-time/build/sheets", "reaction-time/sheets")
    run("camera-v2-browser-preview", ["node", "render.mjs", "--project", "examples/camera-v2", "--from", "0", "--to", "18", "--scale", "0.3", "--workers", "1"])
    copy_evidence(STUDIO / "examples/camera-v2/build/preview.mp4", "camera-v2/preview.mp4")
    copy_evidence(STUDIO / "examples/camera-v2/out", "camera-v2/reports")
    run("camera-v2-javascript", ["node", "tools/test_camera_v2.mjs"])
    browser_tests = run("mission003-browser", [sys.executable, "tools/test_mission003.py", "--browser"])
    if "skipped=" in browser_tests or "BLOCKED" in browser_tests:
        raise RuntimeError("Camera acceptance was skipped or blocked; inspect the saved browser log")
    write_json(REPORTS / "preflight-result.json", {
        "status": "TECHNICAL_PREFLIGHT_COMPLETED", "completed_at": now(),
        "checks": ["version-guard", "doctor", "reaction-time-browser-sheet", "camera-v2-browser-preview", "camera-v2-javascript", "mission003-browser"],
        "visual_review": "REQUIRED: inspect the saved contact sheet and camera preview before presenting intake as ready",
        "production_approval": "NONE",
    })


def audio_report():
    source_check()
    metadata = json_command("narration-ffprobe", ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", SOURCE], cwd=ROOT)
    # Read the unchanged PCM to inspect measured duration and digital levels only.
    with wave.open(str(SOURCE), "rb") as wav:
        channels, sample_width, rate, frames = wav.getnchannels(), wav.getsampwidth(), wav.getframerate(), wav.getnframes()
        if sample_width != 2 or wav.getcomptype() != "NONE":
            raise RuntimeError("The supplied recording is not the expected uncompressed PCM16 WAV")
        samples = array("h", wav.readframes(frames))
    if sys.byteorder != "little":
        samples.byteswap()
    if not samples or len(samples) != channels * frames:
        raise RuntimeError("Narration PCM is empty or incomplete")
    peak = max(abs(x) for x in samples)
    rms = math.sqrt(sum(x * x for x in samples) / len(samples))
    result = {
        "original_filename": "Generated Audio November 25, 2026 - 9_36AM.wav",
        "source_relative_path": SOURCE.relative_to(ROOT).as_posix(),
        "sha256": SOURCE_SHA256, "size_bytes": SOURCE.stat().st_size,
        "duration_seconds": frames / rate, "sample_rate_hz": rate,
        "channels": channels, "bits_per_sample": 8 * sample_width,
        "sample_frames": frames,
        "peak_dbfs": 20 * math.log10(peak / 32768) if peak else None,
        "rms_dbfs": 20 * math.log10(rms / 32768) if rms else None,
        "samples_at_pcm_limit": sum(x in (-32768, 32767) for x in samples),
        "source_audio_preserved": True,
        "listening_review": "NOT_TESTED_BY_THIS_SCRIPT",
        "note": "PCM levels do not certify perceived audio quality; no audio was trimmed, normalized, resampled or replaced.",
    }
    write_json(REPORTS / "narration-audit.json", result)
    return result


def intake():
    preflight_result = REPORTS / "preflight-result.json"
    if not preflight_result.is_file() or json.loads(preflight_result.read_text())["status"] != "TECHNICAL_PREFLIGHT_COMPLETED":
        raise RuntimeError("Required preflight completion is missing")
    if PROJECT.exists():
        raise RuntimeError("Project already exists; restore and resume its saved state rather than reinitializing intake")
    audio = audio_report()
    run("project-create", [sys.executable, "tools/new_project.py", "--name", SLUG,
        "--voice", SOURCE, "--aspect", "9:16", "--resolution", "1080p", "--fps", "24",
        "--title", "What If You Got a Message From Tomorrow?", "--batch-size", "8",
        "--lang", "en", "--captions"])
    config_path = PROJECT / "config.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    # Project style fields, set before the first submission. Engine stays intact.
    config.update({"fadeIn": 0, "fadeOut": 0})
    write_json(config_path, config)
    if sha256(PROJECT / "input/voiceover.wav") != SOURCE_SHA256:
        raise RuntimeError("Project narration differs from the supplied source")
    manager = [sys.executable, "tools/production_manager.py"]
    project_args = ["--project", f"projects/{SLUG}"]
    json_command("intake-before", manager + ["status"] + project_args)
    json_command("intake-begin", manager + ["begin"] + project_args)
    submitted = json_command("intake-submitted", manager + ["submit"] + project_args)
    status = json_command("intake-status", manager + ["status"] + project_args)
    active = status.get("active", {})
    if active.get("id") != "intake" or active.get("status") != "AWAITING_APPROVAL":
        raise RuntimeError("Intake did not stop at the required approval boundary")
    if any(s["status"] != "NOT_STARTED" for s in status["stages"] if s["id"] != "intake"):
        raise RuntimeError("A later production stage unexpectedly started")
    review = submitted["review"]
    for item in review["files"]:
        rel = Path(item["path"])
        if rel.is_absolute() or ".." in rel.parts:
            raise RuntimeError("Unsafe saved review path")
        saved = PROJECT / rel
        if sha256(saved) != item["sha256"]:
            raise RuntimeError("Saved intake review checksum mismatch")
        destination = REPORTS / "saved-review" / rel
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(saved, destination)
    summary = f"""# If Invers — مراجعة إعداد مشروع الشورت

## النتيجة الحالية

اكتمل إعداد المشروع تقنيًا، والمرحلة الحالية **intake / AWAITING_APPROVAL**.
لم يُمنح أي اعتماد تلقائي، ولم تبدأ مرحلة الستوريبورد أو إنتاج مشاهد الشورت.

## ما نراجعه الآن

- التسجيل الأصلي: {audio['original_filename']}.
- مدة التسجيل المقاسة كاملة: **{audio['duration_seconds']:.3f} ثانية**، بما فيها الصمت.
- الصوت: {audio['sample_rate_hz']} Hz، {audio['channels']} قناة، {audio['bits_per_sample']} bit.
- نسبة الإطار: **9:16**، والدقة النهائية **1080×1920**، **24 إطارًا/ثانية**.
- اللغة: الإنجليزية؛ الترجمة المكتوبة مفعّلة مبدئيًا لمراجعتها مع تصميم الشورت.
- عنوان العمل: **What If You Got a Message From Tomorrow?**.
- الصورة ستبدأ مباشرة دون تلاشي افتتاحي أو ختامي. التصميم البصري يُراجع في مرحلته.
- لم يُحدَّد عدد مشاهد أو مدة سردية إضافية. توقيت الستوريبورد سيتبع التسجيل.
- حد التجميع التقني ثمانية مشاهد للمراجعة الواحدة؛ هذا ليس عدد مشاهد مقررًا للفيديو.

## حدود الفحص

المخرجات البصرية المرفقة أمثلة اختبار للمحرّك وليست لقطات من الشورت.
يلزم مشاهدة أمثلة الاختبار ومراجعة جودة التسجيل بشريًا؛ قياسات PCM لا تثبت الجودة الفنية.
اختبارات ASR والمحاذاة تقع في مرحلة الستوريبورد بعد اعتماد هذا الإعداد.

## المراجعة المحفوظة

- معرّف المراجعة: `{review['id']}`.
- الملفات الأصلية للمراجعة محفوظة داخل `production/reviews/` في حزمة المشروع.
- تفاصيل الحالة ورمز المراجعة الفعلي في `intake-submitted.json` و`intake-status.json`.
- بصمة التسجيل: `{SOURCE_SHA256}`.

ننتظر موافقتك على هذا الإعداد قبل الانتقال إلى الستوريبورد، وفق طلبك وتعليمات Production Manager.
"""
    (REPORTS / "INTAKE_REVIEW_AR.md").write_text(summary, encoding="utf-8")
    CHECKPOINT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(CHECKPOINT, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(PROJECT.rglob("*")):
            if path.is_symlink():
                raise RuntimeError("Project checkpoint cannot contain symlinks")
            if path.is_file():
                archive.write(path, path.relative_to(PROJECT.parent).as_posix())
    with zipfile.ZipFile(CHECKPOINT) as archive:
        if archive.testzip() is not None:
            raise RuntimeError("Checkpoint ZIP verification failed")
    write_json(REPORTS / "checkpoint.json", {
        "file": CHECKPOINT.relative_to(ROOT).as_posix(), "sha256": sha256(CHECKPOINT),
        "size_bytes": CHECKPOINT.stat().st_size, "project_id": json.loads((PROJECT / "production/state.json").read_text())["project_id"],
        "review_id": review["id"], "active_stage": "intake", "status": "AWAITING_APPROVAL",
        "complete_source_and_saved_reviews": True,
        "resume": "Restore the entire project, run status, then approve only this review after explicit user approval. Never edit state or reuse this initialization as a resume command.",
    })
    step_summary = os.getenv("GITHUB_STEP_SUMMARY")
    if step_summary:
        with open(step_summary, "a", encoding="utf-8") as stream:
            stream.write(summary)
    print(f"Intake saved for review: {review['id']}. Awaiting explicit user approval; no later stage started.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("setup", "preflight", "intake"))
    args = parser.parse_args()
    REPORTS.mkdir(parents=True, exist_ok=True)
    try:
        {"setup": setup, "preflight": preflight, "intake": intake}[args.stage]()
    except Exception as exc:
        write_json(REPORTS / "failure.json", {"stage": args.stage, "error": str(exc), "at": now(), "production_approval": "NONE"})
        print(f"FAILED {args.stage}: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
