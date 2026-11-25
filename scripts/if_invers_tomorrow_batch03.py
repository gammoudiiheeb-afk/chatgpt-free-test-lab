"""Produce only batch-003 after the owner's exact second-part approval.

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
REPORTS = ROOT / "reports/if-invers-tomorrow-batch03"
CHECKPOINTS = ROOT / "work/batch03-checkpoints"
VOICE_SHA = "8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905"
PROJECT_ID = "da994519839f44edaa07aacd9a6db1db"
STORYBOARD_REVIEW = "e04b192f610f4361b0e366f17aee3409"
STYLE_REVIEW = "035ffb2fc3a6437bb589ae083894f09d"
FIRST_BATCH_REVIEW = "21cc73154748475fb92c0735338d4146"
PREVIOUS_BATCH_ID = "batch-002"
PREVIOUS_BATCH_REVIEW = "d1218693d2e64ff9b12d908e91274caa"
BATCH_ID = "batch-003"
BATCH_SHOTS = [f"s{i:03}" for i in range(17, 22)]
BATCH_START, BATCH_END = 45.78, 58.4
BATCH_SOURCE_DIR = "scenes/batches/batch-003"
FPS = 24
FRAME_START = math.ceil(BATCH_START * FPS)
FRAME_END = math.ceil(BATCH_END * FPS)
FRAME_COUNT = FRAME_END - FRAME_START
# Native sampleFramePlan gives three distinct samples for each of these five shots.
PIXEL_SAMPLE_COUNT = 3 * len(BATCH_SHOTS)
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


def restore(request):
    source = request["source_checkpoint"]
    if Path(source["file_name"]).name != source["file_name"]:
        raise ValueError("Checkpoint filename must be a basename")
    if type(source["run_id"]) is not int or source["run_id"] <= 0:
        raise ValueError("Invalid source run ID")
    downloads = ROOT / "work/batch03-source-checkpoint"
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
        if archive.testzip() is not None or sum(item.file_size for item in archive.infolist()) > 200_000_000:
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


def protected_sources(review_paths=None):
    paths = [PROJECT / "config.json", PROJECT / "input/voiceover.wav", PROJECT / "scenes/cast.js"]
    for name in ("story", "timeline", "style", "scenes/shared", "scenes/batches/batch-001", "scenes/batches/batch-002"):
        paths.extend(path for path in (PROJECT / name).rglob("*") if path.is_file())
    # Freeze every pre-existing review copy, including superseded style reviews.
    # New current-batch reviews are allowed, while existing review bytes must stay intact.
    if review_paths is None:
        paths.extend(path for path in (PROJECT / "production/reviews").rglob("*") if path.is_file())
    else:
        paths.extend(PROJECT / relative for relative in review_paths)
    if any(not path.is_file() or path.is_symlink() for path in paths):
        raise RuntimeError("An approved source or preserved review is missing or unsafe")
    return {path.relative_to(PROJECT).as_posix(): digest(path) for path in sorted(paths)}


def require_approved_dependencies():
    stages = read_json(PROJECT / "production/state.json")["stages"]
    for stage_id, review_id in [("storyboard", STORYBOARD_REVIEW), ("style", STYLE_REVIEW),
                               ("batch-001", FIRST_BATCH_REVIEW), (PREVIOUS_BATCH_ID, PREVIOUS_BATCH_REVIEW)]:
        stage = next((x for x in stages if x["id"] == stage_id), {})
        if stage.get("status") != "APPROVED" or stage.get("review", {}).get("id") != review_id:
            raise RuntimeError("The exact approved dependency is not retained: " + stage_id)


def validate_batch(status):
    if status.get("active", {}).get("id") != BATCH_ID:
        raise RuntimeError("The active stage is not batch-003")
    stage = next((x for x in status["stages"] if x["id"] == BATCH_ID), {})
    if (stage.get("shots") != BATCH_SHOTS or stage.get("source_dir") != BATCH_SOURCE_DIR
        or stage.get("start") != BATCH_START or stage.get("end") != BATCH_END):
        raise RuntimeError("Official batch plan differs from the exact approved third part")
    seen = False
    for item in status["stages"]:
        if item["id"] == BATCH_ID:
            seen = True
        elif seen and item["status"] != "NOT_STARTED":
            raise RuntimeError("A later stage was unexpectedly started: " + item["id"])
    return stage


def begin_batch(request, status):
    active = status.get("active", {})
    if active.get("id") == PREVIOUS_BATCH_ID:
        approval = request.get("owner_approval", {})
        if (approval.get("stage") != PREVIOUS_BATCH_ID or approval.get("approved_review_id") != PREVIOUS_BATCH_REVIEW
            or approval.get("message") != "اوك اكمل" or approval.get("date") != "2026-11-25"):
            raise RuntimeError("Explicit owner approval of this exact second-part review is missing")
        if active.get("status") != "AWAITING_APPROVAL" or active.get("review", {}).get("id") != PREVIOUS_BATCH_REVIEW:
            raise RuntimeError("Checkpoint is not the exact owner-approved pending second part")
        token = active["submission"]["token"]
        SECRETS.add(token)
        manager("approve", "--token", token)
        status = manager("status")
        active = status["active"]
    require_approved_dependencies()
    validate_batch(status)
    if active.get("status") not in {"NOT_STARTED", "IN_PROGRESS", "QC_FAILED", "CHANGES_REQUESTED", "INVALIDATED"}:
        raise RuntimeError("Batch-003 work is not currently authorized")
    manager("begin")


def authored_sources(request, *, copy):
    supplied = request.get("batch_files", [])
    if not supplied or len(supplied) != len(set(supplied)) or not any(x.endswith(".js") for x in supplied):
        raise RuntimeError("The exact batch source file list is missing or duplicated")
    hashes = {}
    for relative in supplied:
        p = PurePosixPath(relative)
        if p.is_absolute() or ".." in p.parts or "\\" in relative or p.parts[:3] != ("scenes", "batches", BATCH_ID) or len(p.parts) < 4:
            raise RuntimeError("Source path escapes the current batch directory: " + relative)
        original = SOURCE / "batch003" / relative
        if not original.is_file() or original.is_symlink() or original.stat().st_size == 0:
            raise RuntimeError("Batch source missing or unsafe: " + relative)
        destination = PROJECT / relative
        if copy:
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(original, destination)
        if not destination.is_file() or digest(original) != digest(destination):
            raise RuntimeError("Repository source differs from the rendered checkpoint: " + relative)
        hashes[relative] = digest(destination)
    actual = {f.relative_to(PROJECT).as_posix() for f in (PROJECT / BATCH_SOURCE_DIR).rglob("*") if f.is_file()}
    if actual != set(supplied):
        raise RuntimeError("Unlisted current-batch files found; review the explicit source manifest")
    write_json(REPORTS / "authored-source-manifest.json", hashes)
    return hashes


def require_style_registrations_absent():
    path = PROJECT / "scenes/style-samples.js"
    if path.exists():
        raise RuntimeError("Style-only registrations unexpectedly returned after the approved earlier batches")
    write_json(REPORTS / "style-registration-check.json", {
        "path": "scenes/style-samples.js", "status": "ABSENT_AS_REQUIRED",
        "scope": "No shared or earlier-batch source was removed or changed during batch-003.",
    })


def collect_review(status):
    review = status["active"].get("review", {})
    if not review.get("id") or not review.get("files"):
        raise RuntimeError("The native renderer did not create a saved review")
    paths = {}
    for item in review["files"]:
        relative = PurePosixPath(item["path"])
        if relative.is_absolute() or ".." in relative.parts:
            raise RuntimeError("Unsafe official review path")
        original = PROJECT / str(relative)
        if digest(original) != item["sha256"]:
            raise RuntimeError("Official saved review bytes changed")
        destination = REPORTS / "saved-review" / str(relative)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, destination)
        paths[item["original"]] = original
    if set(paths) != {"build/batch_preview.mp4", "build/visual_quality.json"}:
        raise RuntimeError("Missing or unexpected native batch review artifacts")
    for filename in ("camera_quality.json", "camera_quality.md", "visual_quality.json", "visual_quality.md",
                     "missing_visual_assets.json", "missing_visual_assets.md", "version_guard.json", "version_guard.md",
                     "spatial_continuity.json", "spatial_continuity.md"):
        source = PROJECT / "out" / filename
        if source.is_file():
            destination = REPORTS / "renderer-reports" / filename
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)
    qc_sheet = PROJECT / "build/visual_qc/review_contact_sheet.png"
    if qc_sheet.is_file():
        shutil.copy2(qc_sheet, REPORTS / "native-review-contact-sheet.png")
    return review, paths


def verify_saved_media(paths):
    media = paths["build/batch_preview.mp4"]
    probe = json.loads(run("saved-preview-ffprobe", ["ffprobe", "-v", "error", "-count_frames",
        "-show_streams", "-show_format", "-of", "json", media]))
    videos = [s for s in probe["streams"] if s.get("codec_type") == "video"]
    audios = [s for s in probe["streams"] if s.get("codec_type") == "audio"]
    expected_frames = FRAME_COUNT
    if len(videos) != 1 or audios:
        raise RuntimeError("This gate requires exactly one silent video stream")
    v = videos[0]
    if (v.get("codec_name") != "h264" or (v["width"], v["height"]) != (540, 960)
        or Fraction(v["avg_frame_rate"]) != FPS or int(v["nb_read_frames"]) != expected_frames):
        raise RuntimeError("Saved preview codec, dimensions, frame rate or decoded frame coverage is wrong")
    if abs(float(v.get("duration", probe["format"]["duration"])) - expected_frames / FPS) > 1 / FPS:
        raise RuntimeError("Saved preview duration does not cover the exact current batch")
    run("saved-preview-decode", ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", media,
        "-map", "0:v:0", "-f", "null", "-"])
    qc = read_json(paths["build/visual_quality.json"])
    if qc.get("status") not in {"REVIEW", "PARTIALLY_TESTED"} or qc.get("planned_samples") != PIXEL_SAMPLE_COUNT or qc.get("reviewed_samples") != PIXEL_SAMPLE_COUNT:
        raise RuntimeError("Required native sampled pixel QC did not complete")
    camera = qc.get("camera", {})
    if (camera.get("scope") != "motion" or camera.get("status") not in {"PASS", "REVIEW"}
        or camera.get("frame_range") != [FRAME_START, FRAME_END] or camera.get("checked_frames") != expected_frames
        or camera.get("observed_frames") != expected_frames or camera.get("untested_shots") != 0
        or camera.get("required_shots") != len(BATCH_SHOTS)
        or {item.get("shot_id") for item in camera.get("shots", [])} != set(BATCH_SHOTS)):
        raise RuntimeError("Required per-frame Camera V2 coverage did not complete")
    storyboard = read_json(PROJECT / "story/shots.json")["shots"]
    for shot in (item for item in storyboard if item["id"] in BATCH_SHOTS):
        row = next(item for item in camera["shots"] if item["shot_id"] == shot["id"])
        count = min(FRAME_END, math.ceil(shot["end"] * FPS)) - max(FRAME_START, math.ceil(shot["start"] * FPS))
        if (row.get("required") is not True or row.get("status") not in {"PASS", "REVIEW"}
            or any(row.get(field) != count for field in ("planned_frames", "checked_frames", "observed_frames"))):
            raise RuntimeError("Native camera coverage differs from the exact current shot: " + shot["id"])
    write_json(REPORTS / "media-verification.json", {
        "status": "PASS", "scope": "Decoded media structure, complete native sampled pixel QC and per-frame Camera V2 evidence only.",
        "source": str(media.relative_to(PROJECT)), "sha256": digest(media),
        "frames": expected_frames, "fps": FPS, "width": 540, "height": 960,
        "duration_seconds": expected_frames / FPS, "audio_streams": 0,
        "global_frame_range": [FRAME_START, FRAME_END], "story_time_range": [BATCH_START, BATCH_END],
        "encoded_first_global_seconds": FRAME_START / FPS,
        "original_narration_unchanged_sha256": VOICE_SHA,
        "pixel_qc_status": qc["status"], "pixel_samples": qc["reviewed_samples"],
        "camera_status": camera["status"], "camera_frames": camera["checked_frames"],
        "artistic_motion_review": "REQUIRED_SEPARATELY", "perceptual_audio_sync": "NOT_TESTED_SILENT_BATCH_GATE",
    })
    return media


def inspection_frames(media, request):
    times = request.get("inspection_global_times", [])
    if (not times or len(times) > 64 or any(type(t) not in (int, float) or not math.isfinite(t)
        or not BATCH_START <= t < BATCH_END for t in times)):
        raise RuntimeError("Inspection frame times must lie within batch-003")
    global_frames = sorted(set(math.floor(t * FPS + .5) for t in times))
    if any(not FRAME_START <= frame < FRAME_END for frame in global_frames):
        raise RuntimeError("A rounded inspection frame falls outside the saved batch clip")
    # Native Camera V2 counts absolute storyboard frames. FFmpeg's n is local to
    # the saved clip, whose first decoded frame is absolute frame FRAME_START.
    frames = [frame - FRAME_START for frame in global_frames]
    folder = REPORTS / "inspection-frames"
    folder.mkdir(parents=True, exist_ok=True)
    selected = "+".join(f"eq(n\\,{frame})" for frame in frames)
    run("derived-inspection-frames", ["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror", "-i", media,
        "-vf", "select=" + selected, "-vsync", "0", "-q:v", "2", folder / "frame_%03d.jpg"])
    actual = sorted(folder.glob("frame_*.jpg"))
    if len(actual) != len(frames):
        raise RuntimeError("Derived inspection frame extraction incomplete")
    write_json(folder / "index.json", {
        "derived_from": "Exact saved official batch MP4; these are inspection aids, not new approval-gate outputs.",
        "source_sha256": digest(media),
        "global_frame_range": [FRAME_START, FRAME_END], "fps": FPS,
        "frames": [{"file": f.name, "source_frame": global_n, "local_frame": local_n,
            "global_seconds": global_n / FPS, "local_seconds": local_n / FPS,
            "sheet": f"inspection_sheet_{i // 16 + 1:02}.png", "cell": i % 16 + 1}
            for i, (f, global_n, local_n) in enumerate(zip(actual, global_frames, frames))],
    })
    run("derived-inspection-sheets", ["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror",
        "-framerate", "1", "-i", folder / "frame_%03d.jpg",
        "-vf", "scale=162:288,tile=4x4:padding=6:margin=6:color=0x111111",
        "-frames:v", math.ceil(len(actual) / 16), REPORTS / "inspection_sheet_%02d.png"])
    run("derived-motion-overview", ["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror", "-i", media,
        "-vf", "fps=2,scale=162:288,tile=8x6:padding=6:margin=6:color=0x111111", "-frames:v", "1",
        REPORTS / "motion-overview-2fps.png"])


def render(request, status):
    begin_batch(request, status)
    require_style_registrations_absent()
    authored_sources(request, copy=True)
    # A read-only native-player diagnostic proves that the scoped background
    # cache changes no pixels. It cannot create or replace a production review.
    status = manager("status")
    validate_batch(status)
    if status["active"]["status"] != "IN_PROGRESS":
        raise RuntimeError("Cache parity requires the authorized batch to be in progress")
    run("background-cache-parity", ["node", ROOT / "scripts/if_invers_tomorrow_batch03_parity.mjs",
        "--studio", STUDIO, "--project", PROJECT, "--reports", REPORTS], live=True)
    parity = read_json(REPORTS / "background-cache-parity.json")
    if (parity.get("status") != "PASS" or parity.get("stage") != BATCH_ID
        or [item.get("shot") for item in parity.get("cases", [])] != ["s018", "s019", "s020"]
        or parity.get("caption_clearance", {}).get("status") != "PASS"
        or parity.get("production_state_sha256_before") != parity.get("production_state_sha256_after")):
        raise RuntimeError("The required native cache/caption diagnostic did not pass")
    workers = request.get("workers", 2)
    if workers not in (1, 2):
        raise RuntimeError("Batch render worker count must be one or two")
    run("official-batch-preview", ["node", "render.mjs", "--project", f"projects/{SLUG}",
        "--batch-preview", "--workers", workers, "--format", "jpeg"], live=True)
    status = manager("status")
    validate_batch(status)
    if status["active"]["status"] != "IN_PROGRESS":
        raise RuntimeError("Batch render unexpectedly advanced or failed its stage")
    review, paths = collect_review(status)
    media = verify_saved_media(paths)
    gaps = read_json(PROJECT / "out/missing_visual_assets.json")
    if gaps.get("total_missing") != 0 or gaps.get("gaps") != []:
        raise RuntimeError("The final visual batch must leave no missing registered shots or declared visual assets")
    inspection_frames(media, request)
    write_json(REPORTS / "batch-result.json", {
        "status": "BATCH_003_READY_FOR_DIRECTOR_INSPECTION", "review_id": review["id"],
        "owner_submission_pending": True, "shots": BATCH_SHOTS, "start": BATCH_START, "end": BATCH_END,
        "preview_kind": "Silent native motion review at half-scale. Audio mastering belongs to the later sound stage.",
        "visual_inspection": "REQUIRED_BEFORE_SUBMIT", "later_stage_started": False,
    })
    return status


def submit(request, status):
    require_approved_dependencies()
    validate_batch(status)
    active = status["active"]
    expected = request.get("expected_batch_review_id")
    if active.get("status") != "IN_PROGRESS" or not expected or active.get("review", {}).get("id") != expected:
        raise RuntimeError("Submit requires the exact inspected in-progress batch-003 review")
    if (PROJECT / "scenes/style-samples.js").exists():
        raise RuntimeError("Style-only registrations unexpectedly returned")
    authored_sources(request, copy=False)
    review, paths = collect_review(status)
    verify_saved_media(paths)
    result = manager("submit")
    status = manager("status")
    validate_batch(status)
    if status["active"]["status"] != "AWAITING_APPROVAL":
        raise RuntimeError("Batch submission did not stop at owner approval")
    if status["active"]["review"]["id"] != expected or result["review"]["id"] != expected:
        raise RuntimeError("Submission changed the inspected batch review")
    write_json(REPORTS / "batch-result.json", {
        "status": "AWAITING_OWNER_BATCH_003_APPROVAL", "review_id": review["id"],
        "shots": BATCH_SHOTS, "start": BATCH_START, "end": BATCH_END,
        "original_narration_sha256": VOICE_SHA, "later_stage_started": False,
        "scope": "Silent third-part motion only; no sound, full-preview or final approval.",
    })
    return status


def checkpoint(phase, status):
    CHECKPOINTS.mkdir(parents=True, exist_ok=True)
    target = CHECKPOINTS / f"{SLUG}-batch03-{phase}.zip"
    included, excluded = [], []
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(PROJECT.rglob("*")):
            if path.is_symlink():
                raise RuntimeError("Unsafe project symlink")
            if not path.is_file():
                continue
            relative = path.relative_to(PROJECT)
            if relative.parts[0] in {"build", "out"} or "__pycache__" in relative.parts:
                excluded.append(relative.as_posix())
                continue
            archive.write(path, path.relative_to(PROJECT.parent).as_posix())
            included.append(relative.as_posix())
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise RuntimeError("Checkpoint CRC check failed")
    if not all(x in included for x in ("production/state.json", "input/voiceover.wav", "config.json")):
        raise RuntimeError("Checkpoint omitted required continuation data")
    write_json(REPORTS / "checkpoint.json", {
        "file_name": target.name, "sha256": digest(target), "size_bytes": target.stat().st_size,
        "under_50_mib": target.stat().st_size < 50 * 1024 * 1024,
        "project_id": PROJECT_ID, "active_stage": status["active"]["id"], "status": status["active"]["status"],
        "run_id": os.getenv("GITHUB_RUN_ID"), "run_attempt": os.getenv("GITHUB_RUN_ATTEMPT"),
        "artifact_name": f"if-invers-tomorrow-batch03-project-{os.getenv('GITHUB_RUN_ID')}-{os.getenv('GITHUB_RUN_ATTEMPT')}",
        "contents": "All original input, project source, unmodified manager state and every saved review. Only reproducible build/out/cache files omitted.",
        "included_files": included, "omitted_generated_files": excluded,
        "state_policy": "Active approval tokens remain only in this private checkpoint, never repository source or readable logs.",
    })


def main():
    REPORTS.mkdir(parents=True, exist_ok=True)
    try:
        request = read_json(SOURCE / "batch03-request.json")
        if request.get("schema") != "if-invers.batch03-request.v1" or request.get("phase") not in ("render", "submit"):
            raise RuntimeError("Unsupported batch-003 request")
        install(request["phase"] == "render")
        initial = restore(request)
        protected = protected_sources()
        preserved_review_paths = [path for path in protected if path.startswith("production/reviews/")]
        result = {"render": render, "submit": submit}[request["phase"]](request, initial)
        if protected_sources(preserved_review_paths) != protected:
            raise RuntimeError("Batch work changed approved input, story, visual identity, earlier-batch source or a preserved review")
        write_json(REPORTS / "preserved-inputs-style-and-earlier-batch.json", {
            "status": "UNCHANGED", "sha256": protected,
            "scope": "Approved input/config/story/timeline/style/shared cast and art, batch-001 and batch-002 source, and every pre-existing saved review copy.",
        })
        checkpoint(request["phase"], result)
        write_json(REPORTS / "provenance.json", {
            "phase": request["phase"], "commit": os.getenv("GITHUB_SHA"), "run_id": os.getenv("GITHUB_RUN_ID"),
            "engine_release": "0.5.1", "engine_manifest_sha256": digest(BUNDLED / "release-manifest.json"),
            "source_checkpoint": request["source_checkpoint"], "completed_at": now(),
            "owner_approval": request.get("owner_approval"), "intake_browser_preflight_run": 45581302507,
            "director_inspection": request.get("director_inspection"),
            "scope": "Batch-003 only. Native runtime, approved visual identity and both earlier batches unchanged. No later stage started.",
        })
        print("Batch-003 saved at its approval boundary; no later stage started.", flush=True)
        return 0
    except Exception as error:
        write_json(REPORTS / "failure.json", {"error": str(error), "at": now()})
        print("FAILED: " + sanitize(str(error)), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
