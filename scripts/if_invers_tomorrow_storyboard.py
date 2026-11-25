"""Resume the owner-approved intake, align narration, or submit storyboard.

No approval token is stored in repository source or printed in public evidence.
The official manager exclusively owns state. Its complete unmodified state is
retained only inside the downloaded and newly produced project checkpoints.
"""

from __future__ import annotations

from datetime import datetime, timezone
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
REPORTS = ROOT / "reports/if-invers-tomorrow-storyboard"
CHECKPOINTS = ROOT / "work/storyboard-checkpoints"
VOICE_SHA = "8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905"
PROJECT_ID = "da994519839f44edaa07aacd9a6db1db"
INTAKE_REVIEW = "f5ffe4f9eddc4e93b3473af4de7d86cd"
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
        return {k: "[kept in project checkpoint]" if k == "token" else sanitize(v) for k, v in value.items()}
    if isinstance(value, list):
        return [sanitize(v) for v in value]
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


def run(label, command, *, cwd=STUDIO, private_json=False):
    """Capture commands; manager data is parsed before any log is written."""
    command = [str(part) for part in command]
    completed = subprocess.run(command, cwd=cwd, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    output = completed.stdout
    if private_json and completed.returncode == 0:
        value = json.loads(output)
        register_tokens(value)
        output = json.dumps(sanitize(value), ensure_ascii=False, indent=2) + "\n"
    else:
        value = None
    safe_output = sanitize(output)
    folder = REPORTS / "logs"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{label}.log").write_text(safe_output, encoding="utf-8")
    write_json(folder / f"{label}.command.json", {
        "command": command, "cwd": str(cwd), "returncode": completed.returncode,
        "completed_at": now(),
    })
    print(f"[{label}] exit {completed.returncode}", flush=True)
    print(safe_output, end="" if safe_output.endswith("\n") else "\n", flush=True)
    if completed.returncode:
        raise RuntimeError(f"{label} failed; see sanitized saved log")
    return value if private_json else output


def manager(action, *extra):
    result = run("manager-" + action, [sys.executable, "tools/production_manager.py", action,
        "--project", f"projects/{SLUG}", *extra], private_json=True)
    write_json(REPORTS / f"manager-{action}.json", result)
    return result


def install():
    guard = BUNDLED / "tools/version_guard.py"
    plan = json.loads(run("version-plan", [sys.executable, guard, "plan", "--target", STUDIO, "--json"], cwd=ROOT))
    if plan.get("files", {}).get("modified") or plan.get("files", {}).get("unsafe"):
        raise RuntimeError("Version Guard found unsafe or modified runtime files")
    run("version-upgrade", [sys.executable, guard, "upgrade", "--target", STUDIO, "--apply", "--json"], cwd=ROOT)
    check = json.loads(run("version-check", [sys.executable, "tools/version_guard.py", "check", "--json"]))
    if check.get("status") != "PASS":
        raise RuntimeError("Selected runtime did not pass Version Guard")


def restore(request):
    source = request["source_checkpoint"]
    if Path(source["file_name"]).name != source["file_name"]:
        raise ValueError("Checkpoint filename must be a basename")
    if type(source["run_id"]) is not int or source["run_id"] <= 0:
        raise ValueError("Invalid source run ID")
    downloads = ROOT / "work/storyboard-source-checkpoint"
    downloads.mkdir(parents=True, exist_ok=True)
    if PROJECT.exists():
        raise RuntimeError("Refusing to overwrite a restored project")
    run("checkpoint-download", ["gh", "run", "download", source["run_id"], "--repo", REPOSITORY,
        "--name", source["artifact_name"], "--dir", downloads], cwd=ROOT)
    archive_path = downloads / source["file_name"]
    if not archive_path.is_file() or digest(archive_path) != source["sha256"]:
        raise RuntimeError("Source checkpoint hash mismatch")
    target = STUDIO / "projects"
    target.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive_path) as archive:
        if archive.testzip() is not None or sum(x.file_size for x in archive.infolist()) > 200_000_000:
            raise RuntimeError("Invalid or unexpectedly large checkpoint")
        for item in archive.infolist():
            path = PurePosixPath(item.filename)
            if (path.is_absolute() or ".." in path.parts or "\\" in item.filename
                or not path.parts or path.parts[0] != SLUG
                or stat.S_ISLNK(item.external_attr >> 16)):
                raise RuntimeError("Unsafe checkpoint entry")
        archive.extractall(target)
    state = read_json(PROJECT / "production/state.json")
    register_tokens(state)
    if state.get("project_id") != PROJECT_ID:
        raise RuntimeError("Restored checkpoint is not the selected production project")
    if digest(PROJECT / "input/voiceover.wav") != VOICE_SHA or digest(SOURCE / "source/voiceover.wav") != VOICE_SHA:
        raise RuntimeError("Original narration hash mismatch")
    return manager("status")


def align(request, status):
    approval = request.get("owner_approval", {})
    if (approval.get("stage") != "intake" or approval.get("approved_review_id") != INTAKE_REVIEW
        or approval.get("message") != "موافق على الإعداد، ابدأ الستوريبورد"
        or approval.get("date") != "2026-11-25"):
        raise RuntimeError("The explicit owner approval of this intake is missing")
    active = status.get("active", {})
    if active.get("id") != "intake" or active.get("status") != "AWAITING_APPROVAL" or active.get("review", {}).get("id") != INTAKE_REVIEW:
        raise RuntimeError("Checkpoint is not the exact owner-approved pending intake")
    token = active["submission"]["token"]
    SECRETS.add(token)
    manager("approve", "--token", token)
    status = manager("status")
    if status.get("active", {}).get("id") != "storyboard" or status["stages"][0]["status"] != "APPROVED":
        raise RuntimeError("Official manager did not advance to storyboard after owner approval")
    manager("begin")
    # The selected manager snapshots story/shots.json when authorizing ASR.
    # Initialize only a new, unreviewed draft after intake has been approved.
    # This is project authoring; no manager state or engine is edited.
    draft = PROJECT / "story/shots.json"
    if draft.exists():
        raise RuntimeError("Fresh alignment expected no existing shot plan; refusing to overwrite it")
    config = read_json(PROJECT / "config.json")
    write_json(draft, {"title": config["title"], "duration": config["duration"],
        "shots": [], "draft_status": "Awaiting original narration transcription"})
    model, lang = request.get("model"), request.get("language")
    if (model, lang) != ("small", "en"):
        raise RuntimeError("This request is configured for small.en narration alignment")
    run("narration-transcription", [sys.executable, "tools/transcribe.py", "--project", f"projects/{SLUG}", "--model", "small", "--lang", "en"])
    # Retain the unedited ASR evidence alongside any later reviewed correction.
    raw = PROJECT / "timeline/asr-original"
    raw.mkdir(parents=True, exist_ok=True)
    for name in ("words.json", "sentences.json", "transcript.txt"):
        shutil.copy2(PROJECT / "timeline" / name, raw / name)
    if read_json(draft).get("shots") != []:
        raise RuntimeError("Draft scaffold changed; refusing to replace authored shots")
    run("draft-beats", [sys.executable, "tools/beats.py", "--project", f"projects/{SLUG}", "--tail", "0", "--force"])
    shutil.copytree(PROJECT / "timeline", REPORTS / "timeline", dirs_exist_ok=True)
    shutil.copy2(PROJECT / "story/shots.json", REPORTS / "shots.draft.json")
    status = manager("status")
    if status["active"]["id"] != "storyboard" or status["active"]["status"] != "IN_PROGRESS":
        raise RuntimeError("Alignment unexpectedly advanced beyond storyboard work")
    write_json(REPORTS / "alignment-result.json", {
        "status": "ALIGNMENT_READY_FOR_AUTHOR_REVIEW", "word_count": len(read_json(PROJECT / "timeline/words.json")["words"]),
        "source": "whisper:small.en", "timing_quality": "ASR_ESTIMATED_REQUIRES_CONTENT_AND_SYNC_REVIEW",
        "complete_narration_seconds": 58.4, "owner_approved_stage": "intake", "storyboard_submitted": False,
        "original_narration_sha256": VOICE_SHA,
    })
    return status


def submit(request, status):
    active = status.get("active", {})
    if active.get("id") != "storyboard" or active.get("status") != "IN_PROGRESS" or status["stages"][0]["status"] != "APPROVED":
        raise RuntimeError("Submit requires the in-progress storyboard checkpoint")
    allowed = {"story/shots.json", "story/bible.md", "story/shotlist.csv", "story/visual_review.md",
               "timeline/words.json", "timeline/sentences.json", "timeline/transcript.txt", "timeline/timing-review.json"}
    supplied = request.get("storyboard_files", [])
    if not {"story/shots.json", "story/bible.md"}.issubset(supplied) or any(x not in allowed for x in supplied) or len(set(supplied)) != len(supplied):
        raise RuntimeError("Missing or invalid authored storyboard files")
    for relative in supplied:
        original = SOURCE / "storyboard" / relative
        if not original.is_file() or original.is_symlink() or original.stat().st_size == 0:
            raise RuntimeError("Authored storyboard source missing or unsafe: " + relative)
        destination = PROJECT / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, destination)
    story = read_json(PROJECT / "story/shots.json")
    for shot in story.get("shots", []):
        if not isinstance(shot.get("scene"), str) or not shot["scene"].strip() or shot["scene"].strip().upper() == "TODO":
            raise RuntimeError("Every reviewed shot requires a concrete picture description")
    words = read_json(PROJECT / "timeline/words.json")["words"]
    for word in words:
        start, end = word["start"], word["end"]
        if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in (start, end)) or start < 0 or end < start or end > 58.45:
            raise RuntimeError("A narration word timestamp is invalid or outside the original recording")
    run("storyboard-narration-preflight", [sys.executable, "tools/production_safety.py", "preflight", "--project", f"projects/{SLUG}", "--state", REPORTS / "narration-preflight.json"])
    submitted = manager("submit")
    status = manager("status")
    if status["active"]["id"] != "storyboard" or status["active"]["status"] != "AWAITING_APPROVAL":
        raise RuntimeError("Storyboard did not stop at its approval boundary")
    for item in submitted["review"]["files"]:
        relative = PurePosixPath(item["path"])
        if relative.is_absolute() or ".." in relative.parts:
            raise RuntimeError("Unsafe official review path")
        original = PROJECT / str(relative)
        if digest(original) != item["sha256"]:
            raise RuntimeError("Saved official review changed after submission")
        destination = REPORTS / "saved-review" / str(relative)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, destination)
    shutil.copytree(PROJECT / "story", REPORTS / "story", dirs_exist_ok=True)
    shutil.copytree(PROJECT / "timeline", REPORTS / "timeline", dirs_exist_ok=True)
    write_json(REPORTS / "storyboard-result.json", {
        "status": "AWAITING_OWNER_STORYBOARD_APPROVAL", "review_id": submitted["review"]["id"],
        "duration_seconds": story["duration"], "shot_count": len(story["shots"]),
        "original_narration_sha256": VOICE_SHA,
        "later_stage_started": False,
        "preview_scope": "Narration-aligned written storyboard only; no rendered production shots or visual-style approval.",
    })
    return status


def checkpoint(phase, status):
    if digest(PROJECT / "input/voiceover.wav") != VOICE_SHA:
        raise RuntimeError("Narration changed while preparing storyboard")
    CHECKPOINTS.mkdir(parents=True, exist_ok=True)
    target = CHECKPOINTS / f"{SLUG}-storyboard-{phase}.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(PROJECT.rglob("*")):
            if path.is_symlink():
                raise RuntimeError("Unsafe project symlink")
            if path.is_file():
                archive.write(path, path.relative_to(PROJECT.parent).as_posix())
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise RuntimeError("New project checkpoint CRC check failed")
    write_json(REPORTS / "checkpoint.json", {
        "file_name": target.name, "sha256": digest(target), "size_bytes": target.stat().st_size,
        "project_id": PROJECT_ID, "active_stage": status["active"]["id"], "status": status["active"]["status"],
        "run_id": os.getenv("GITHUB_RUN_ID"), "run_attempt": os.getenv("GITHUB_RUN_ATTEMPT"),
        "artifact_name": f"if-invers-tomorrow-storyboard-project-{os.getenv('GITHUB_RUN_ID')}-{os.getenv('GITHUB_RUN_ATTEMPT')}",
        "state_policy": "Complete original manager state retained only in this project checkpoint; do not commit pending tokens to repository.",
    })


def main():
    REPORTS.mkdir(parents=True, exist_ok=True)
    try:
        request = read_json(SOURCE / "storyboard-request.json")
        if request.get("schema") != "if-invers.storyboard-request.v1" or request.get("phase") not in ("align", "submit"):
            raise RuntimeError("Unsupported storyboard request")
        install()
        initial = restore(request)
        result = {"align": align, "submit": submit}[request["phase"]](request, initial)
        checkpoint(request["phase"], result)
        write_json(REPORTS / "provenance.json", {
            "phase": request["phase"], "commit": os.getenv("GITHUB_SHA"), "run_id": os.getenv("GITHUB_RUN_ID"),
            "engine_release": "0.5.1", "engine_manifest_sha256": digest(BUNDLED / "release-manifest.json"),
            "source_checkpoint": request["source_checkpoint"], "completed_at": now(),
            "owner_approval": request.get("owner_approval"),
            "intake_browser_preflight_run": 45581302507,
            "scope": "Narration and storyboard; existing verified engine unchanged. No style, visual-batch, sound, full-preview or final approval.",
        })
        print("Storyboard work saved. No later stage was approved or started.", flush=True)
        return 0
    except Exception as error:
        write_json(REPORTS / "failure.json", {"error": str(error), "at": now()})
        print("FAILED: " + sanitize(str(error)), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
