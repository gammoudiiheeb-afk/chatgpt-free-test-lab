"""Render and submit only the owner-authorized aiTrends style stage.

The official manager owns every approval and state transition. Live approval
tokens stay inside the private project checkpoint and in process memory.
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
REPORTS = ROOT / "reports/if-invers-tomorrow-style"
CHECKPOINTS = ROOT / "work/style-checkpoints"
VOICE_SHA = "8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905"
PROJECT_ID = "da994519839f44edaa07aacd9a6db1db"
STORYBOARD_REVIEW = "e04b192f610f4361b0e366f17aee3409"
SECRETS: set[str] = set()
ALLOWED_STYLE_FILES = {
    "scenes/cast.js", "scenes/style-samples.js", "scenes/shared/world.js",
    "scenes/shared/style-tokens.js", "scenes/shared/phone.js", "scenes/shared/captions.js",
    "style/identity.md",
}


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


def run(label, command, *, cwd=STUDIO, private_json=False):
    command = [str(part) for part in command]
    result = subprocess.run(command, cwd=cwd, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    output, value = result.stdout, None
    if private_json and result.returncode == 0:
        value = json.loads(output)
        register_tokens(value)
        output = json.dumps(sanitize(value), ensure_ascii=False, indent=2) + "\n"
    safe_output = sanitize(output)
    logs = REPORTS / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    (logs / f"{label}.log").write_text(safe_output, encoding="utf-8")
    write_json(logs / f"{label}.command.json", {
        "command": command, "cwd": str(cwd), "returncode": result.returncode, "completed_at": now(),
    })
    print(f"[{label}] exit {result.returncode}", flush=True)
    print(safe_output, end="" if safe_output.endswith("\n") else "\n", flush=True)
    if result.returncode:
        raise RuntimeError(f"{label} failed; inspect the saved sanitized log")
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
        # The sandboxed Chrome channel already passed the intake browser tests
        # on Ubuntu 24.04. The actual style render verifies it on this new runner.
        run("chrome-version", ["/opt/google/chrome/chrome", "--version"])
        run("node-version", ["node", "--version"])


def restore(request):
    source = request["source_checkpoint"]
    if Path(source["file_name"]).name != source["file_name"]:
        raise ValueError("Checkpoint filename must be a basename")
    if type(source["run_id"]) is not int or source["run_id"] <= 0:
        raise ValueError("Invalid source run ID")
    downloads = ROOT / "work/style-source-checkpoint"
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


def protected_sources():
    paths = [PROJECT / "config.json", PROJECT / "input/voiceover.wav"]
    for directory in (PROJECT / "story", PROJECT / "timeline"):
        paths.extend(path for path in directory.rglob("*") if path.is_file())
    return {path.relative_to(PROJECT).as_posix(): digest(path) for path in sorted(paths)}


def require_approved_storyboard():
    state = read_json(PROJECT / "production/state.json")
    storyboard = next((stage for stage in state["stages"] if stage["id"] == "storyboard"), {})
    if storyboard.get("status") != "APPROVED" or storyboard.get("review", {}).get("id") != STORYBOARD_REVIEW:
        raise RuntimeError("The exact approved storyboard is not retained")


def begin_style(request, status):
    active = status.get("active", {})
    if active.get("id") == "storyboard":
        approval = request.get("owner_approval", {})
        if (approval.get("stage") != "storyboard" or approval.get("approved_review_id") != STORYBOARD_REVIEW
            or approval.get("message") != "Approved" or approval.get("date") != "2026-11-25"):
            raise RuntimeError("Explicit owner approval of this exact storyboard is missing")
        if active.get("status") != "AWAITING_APPROVAL" or active.get("review", {}).get("id") != STORYBOARD_REVIEW:
            raise RuntimeError("Checkpoint is not the exact owner-approved pending storyboard")
        token = active["submission"]["token"]
        SECRETS.add(token)
        manager("approve", "--token", token)
        status = manager("status")
        active = status["active"]
    require_approved_storyboard()
    if active.get("id") != "style" or active.get("status") not in {"NOT_STARTED", "IN_PROGRESS", "QC_FAILED", "CHANGES_REQUESTED", "INVALIDATED"}:
        raise RuntimeError("Style work is not currently authorized")
    manager("begin")


def style_sources(request, *, copy):
    supplied = request.get("style_files", [])
    if (not {"scenes/cast.js", "scenes/style-samples.js", "style/identity.md"}.issubset(supplied)
        or len(supplied) != len(set(supplied)) or any(path not in ALLOWED_STYLE_FILES for path in supplied)):
        raise RuntimeError("Missing or invalid authored style files")
    hashes = {}
    for relative in supplied:
        original = SOURCE / "style" / relative
        if not original.is_file() or original.is_symlink() or original.stat().st_size == 0:
            raise RuntimeError("Style source missing or unsafe: " + relative)
        destination = PROJECT / relative
        if copy:
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(original, destination)
        if not destination.is_file() or digest(original) != digest(destination):
            raise RuntimeError("Current repository source differs from the rendered checkpoint: " + relative)
        hashes[relative] = digest(destination)
    write_json(REPORTS / "authored-source-manifest.json", hashes)
    return hashes


def sample_plan(request):
    times = request.get("sample_times", [])
    duration = read_json(PROJECT / "config.json")["duration"]
    if (not 1 <= len(times) <= 24 or len(times) != len(set(times))
        or any(type(t) not in (int, float) or not math.isfinite(t) or not 0 <= t < duration for t in times)):
        raise RuntimeError("Style samples must be unique valid times within the original narration")
    story = read_json(PROJECT / "story/shots.json")
    plan = []
    fps = read_json(PROJECT / "config.json")["fps"]
    for time in times:
        # Match Math.round(time * fps) in the native renderer for nonnegative times.
        frame = math.floor(time * fps + 0.5)
        actual = frame / fps
        shot = next((s for s in story["shots"] if s["start"] <= actual < s["end"]), None)
        if shot is None:
            raise RuntimeError("Sample does not fall inside an approved storyboard shot")
        plan.append({"requested_time": time, "frame": frame, "rendered_time": actual, "shot_id": shot["id"]})
    write_json(REPORTS / "sample-plan.json", {
        "samples": plan, "scale": 0.5, "selected_style": read_json(PROJECT / "config.json")["style"],
        "unsampled_shots": [s["id"] for s in story["shots"] if s["id"] not in {item["shot_id"] for item in plan}],
        "unsampled_scope": "EXPECTED_STYLE_ONLY: later production batches have not started; no placeholder shot registrations are required.",
    })
    return times


def collect_evidence(status):
    review = status["active"].get("review", {})
    if not review.get("id") or not review.get("files"):
        raise RuntimeError("The official style renderer did not create a saved review")
    for item in review["files"]:
        relative = PurePosixPath(item["path"])
        if relative.is_absolute() or ".." in relative.parts:
            raise RuntimeError("Unsafe official review path")
        original = PROJECT / str(relative)
        if digest(original) != item["sha256"]:
            raise RuntimeError("Official saved review hash changed")
        destination = REPORTS / "saved-review" / str(relative)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, destination)
    if (PROJECT / "build/stills").is_dir():
        shutil.copytree(PROJECT / "build/stills", REPORTS / "individual-stills", dirs_exist_ok=True)
    for filename in ("camera_quality.json", "camera_quality.md", "visual_quality.json", "visual_quality.md",
                     "missing_visual_assets.json", "missing_visual_assets.md", "version_guard.json", "version_guard.md"):
        source = PROJECT / "out" / filename
        if source.is_file():
            destination = REPORTS / "renderer-reports" / filename
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)
    shutil.copy2(PROJECT / "style/identity.md", REPORTS / "style-identity.md")
    return review


def render(request, status):
    begin_style(request, status)
    style_sources(request, copy=True)
    times = sample_plan(request)
    run("official-style-stills", ["node", "render.mjs", "--project", f"projects/{SLUG}",
        "--stills", ",".join(str(t) for t in times), "--scale", "0.5"])
    status = manager("status")
    if status["active"]["id"] != "style" or status["active"]["status"] != "IN_PROGRESS":
        raise RuntimeError("Style render unexpectedly advanced or failed its stage")
    review = collect_evidence(status)
    write_json(REPORTS / "style-result.json", {
        "status": "STYLE_STILLS_READY_FOR_DIRECTOR_INSPECTION", "review_id": review["id"],
        "owner_submission_pending": True, "sample_count": len(times),
        "validation_scope": "Official still generation, PNG decode and sampled runtime/camera checks only. Full visual/motion/audio QC is not part of style mode.",
        "visual_inspection": "REQUIRED_BEFORE_SUBMIT", "later_stage_started": False,
    })
    return status


def submit(request, status):
    require_approved_storyboard()
    active = status.get("active", {})
    expected = request.get("expected_style_review_id")
    if (active.get("id") != "style" or active.get("status") != "IN_PROGRESS" or not expected
        or active.get("review", {}).get("id") != expected):
        raise RuntimeError("Submit requires the exact inspected in-progress style review checkpoint")
    style_sources(request, copy=False)
    sample_plan(request)
    result = manager("submit")
    status = manager("status")
    if status["active"]["id"] != "style" or status["active"]["status"] != "AWAITING_APPROVAL":
        raise RuntimeError("Style submission did not stop at owner approval")
    review = collect_evidence(status)
    if review["id"] != expected or result["review"]["id"] != expected:
        raise RuntimeError("Submission changed the inspected style review")
    write_json(REPORTS / "style-result.json", {
        "status": "AWAITING_OWNER_STYLE_APPROVAL", "review_id": review["id"],
        "original_narration_sha256": VOICE_SHA, "later_stage_started": False,
        "validation_scope": "Saved representative style stills only; no motion/batch/audio/final approval.",
    })
    return status


def checkpoint(phase, status):
    CHECKPOINTS.mkdir(parents=True, exist_ok=True)
    target = CHECKPOINTS / f"{SLUG}-style-{phase}.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(PROJECT.rglob("*")):
            if path.is_symlink():
                raise RuntimeError("Unsafe project symlink")
            if path.is_file():
                archive.write(path, path.relative_to(PROJECT.parent).as_posix())
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise RuntimeError("Checkpoint CRC check failed")
    write_json(REPORTS / "checkpoint.json", {
        "file_name": target.name, "sha256": digest(target), "size_bytes": target.stat().st_size,
        "project_id": PROJECT_ID, "active_stage": status["active"]["id"], "status": status["active"]["status"],
        "run_id": os.getenv("GITHUB_RUN_ID"), "run_attempt": os.getenv("GITHUB_RUN_ATTEMPT"),
        "artifact_name": f"if-invers-tomorrow-style-project-{os.getenv('GITHUB_RUN_ID')}-{os.getenv('GITHUB_RUN_ATTEMPT')}",
        "state_policy": "Complete manager state retained only in this private project checkpoint; never commit live approval tokens to repository.",
    })


def main():
    REPORTS.mkdir(parents=True, exist_ok=True)
    try:
        request = read_json(SOURCE / "style-request.json")
        if request.get("schema") != "if-invers.style-request.v1" or request.get("phase") not in ("render", "submit"):
            raise RuntimeError("Unsupported style request")
        install(request["phase"] == "render")
        initial = restore(request)
        protected = protected_sources()
        result = {"render": render, "submit": submit}[request["phase"]](request, initial)
        if protected_sources() != protected:
            raise RuntimeError("Style work changed original narration, config, storyboard or timeline")
        write_json(REPORTS / "preserved-inputs.json", {"status": "UNCHANGED", "sha256": protected})
        checkpoint(request["phase"], result)
        write_json(REPORTS / "provenance.json", {
            "phase": request["phase"], "commit": os.getenv("GITHUB_SHA"), "run_id": os.getenv("GITHUB_RUN_ID"),
            "engine_release": "0.5.1", "engine_manifest_sha256": digest(BUNDLED / "release-manifest.json"),
            "source_checkpoint": request["source_checkpoint"], "completed_at": now(),
            "owner_approval": request.get("owner_approval"), "intake_browser_preflight_run": 45581302507,
            "scope": "Representative style stills only. Engine unchanged. No batch, sound, full-preview or final production started.",
        })
        print("Style work saved at its approval boundary; no later stage started.", flush=True)
        return 0
    except Exception as error:
        write_json(REPORTS / "failure.json", {"error": str(error), "at": now()})
        print("FAILED: " + sanitize(str(error)), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
