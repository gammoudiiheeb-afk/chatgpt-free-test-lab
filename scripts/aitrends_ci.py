#!/usr/bin/env python3
"""GitHub Actions acceptance for aiTrends Mission 003; never grants user approval.

From the repository root, after installing dependencies:
    python scripts/aitrends_ci.py tests
    python scripts/aitrends_ci.py render
    python scripts/aitrends_ci.py package

All stages bind their evidence to the same checked-out commit, run and source
hashes. Only tracked plugin files enter the package. No managed file is edited.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
from fractions import Fraction
import hashlib
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
import zipfile


BASELINE_NAME = "aitrends-2d-studio-native-v0.4.0-mission002.plugin"
BASELINE_SHA = "811062729c22d94e070dc5ccce7e01f9acb5d451aea1bd19d2e5ced512087897"
RC_BASELINE_NAME = "aitrends-2d-studio-native-v0.4.1-mission003.plugin"
RC_BASELINE_SHA = "d1a40c7e8dc87667bc5e32d581801b52aed43ca0122bc42a7cb5026af8f9b45b"
KIT_PATH = Path("skills/make-2d-video/kit")
PYTHON_SUITES = [
    ("test_mission003.py", ["--browser"], 13),
    ("test_mission002.py", [], 14),
    ("test_mission001.py", ["--browser"], 14),
    ("test_audio_bank.py", [], 5),
    ("test_version_guard.py", [], 6),
]
NODE_SUITES = [
    "test_camera_v2.mjs", "test_character_clean.mjs", "test_mission001.mjs",
    "test_spatial_continuity.mjs", "test_visual_dna.mjs", "test_visual_gaps.mjs",
    "test_visual_quality.mjs", "test_visual_upgrades.mjs",
]


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def now():
    return datetime.now(timezone.utc).isoformat()


class Acceptance:
    def __init__(self, args):
        self.root = Path(__file__).resolve().parents[1]
        self.plugin = self.root / "plugin"
        self.kit = self.plugin / KIT_PATH
        self.baseline = self.root / "baselines" / BASELINE_NAME
        self.rc_baseline = self.root / "baselines" / RC_BASELINE_NAME
        self.evidence = (self.root / args.evidence).resolve()
        self.dist = (self.root / args.dist).resolve()
        self.evidence.mkdir(parents=True, exist_ok=True)
        require(os.environ.get("GITHUB_ACTIONS") == "true", "Run acceptance through GitHub Actions")
        self.commit = self.git("rev-parse", "HEAD").strip()
        require(self.commit == os.environ.get("GITHUB_SHA"), "Checkout does not match GITHUB_SHA")
        self.binding = {
            "commit": self.commit,
            "run_id": os.environ["GITHUB_RUN_ID"],
            "run_attempt": os.environ.get("GITHUB_RUN_ATTEMPT", "1"),
            "repository": os.environ["GITHUB_REPOSITORY"],
        }
        self.binding["run_url"] = (
            f"https://github.com/{self.binding['repository']}/actions/runs/{self.binding['run_id']}"
        )
        self.tracked = [p for p in self.git("ls-files", "-z", "--", "plugin/").split("\0") if p]
        require(self.tracked, "No committed plugin/ source files found")
        require(self.baseline.is_file(), "Original v0.4.0 upgrade fixture is missing")
        require(sha256(self.baseline.read_bytes()) == BASELINE_SHA, "Original v0.4.0 checksum changed")
        require(self.rc_baseline.is_file(), "Original v0.4.1 release candidate upgrade fixture is missing")
        require(sha256(self.rc_baseline.read_bytes()) == RC_BASELINE_SHA, "Original v0.4.1 checksum changed")
        self.manifest = read_json(self.kit / "release-manifest.json")
        metadata = read_json(self.plugin / ".claude-plugin/plugin.json")
        self.version = metadata["version"]
        require(re.fullmatch(r"\d+\.\d+\.\d+", self.version), "Unexpected plugin version")
        require(self.manifest["version"] == self.version, "Plugin/kit versions differ")
        require(len(self.manifest["files"]) >= 113, "Mission 003 managed-file inventory is incomplete")
        expected = {f"plugin/{KIT_PATH.as_posix()}/{p}" for p in self.manifest["files"]}
        require(expected.issubset(set(self.tracked)), "Managed manifest references uncommitted files")
        self.source = self.snapshot()
        self.binding["source_sha256"] = sha256(json.dumps(self.source, sort_keys=True).encode())
        write_json(self.evidence / "source-inventory.json", {
            **self.binding, "files": self.source, "baseline_sha256": BASELINE_SHA,
            "rc_baseline_sha256": RC_BASELINE_SHA,
        })

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True, encoding="utf-8")

    def snapshot(self):
        subprocess.run(
            ["git", "diff", "--quiet", "HEAD", "--", "plugin/", "baselines/"],
            cwd=self.root, check=True,
        )
        snapshot = {}
        for rel in self.tracked:
            path = self.root / rel
            require(path.is_file() and not path.is_symlink(), f"Missing file or symlink: {rel}")
            snapshot[rel] = sha256(path.read_bytes())
        require(sha256(self.baseline.read_bytes()) == BASELINE_SHA, "Baseline mutated during acceptance")
        require(sha256(self.rc_baseline.read_bytes()) == RC_BASELINE_SHA, "Release candidate baseline mutated during acceptance")
        return snapshot

    def unchanged(self):
        require(self.snapshot() == self.source, "Plugin source mutated during acceptance")

    def record(self, stage, **values):
        report = {"schema": "aitrends.mission003-ci.v1", **self.binding,
                  "stage": stage, "updated_at": now(), **values}
        write_json(self.evidence / f"{stage}.json", report)
        return report

    def prerequisite(self, stage):
        report = read_json(self.evidence / f"{stage}.json")
        require(report.get("status") == "PASS", f"{stage} has not passed")
        for key, value in self.binding.items():
            require(report.get(key) == value, f"Stale {stage} evidence: {key} mismatch")
        return report

    def portrait_evidence(self):
        directory = self.evidence / "portrait"
        report = read_json(directory / "summary.json")
        require(report.get("status") == "PASS", "Portrait render has not passed")
        for key in ("commit", "run_id", "run_attempt"):
            require(report.get(key) == self.binding[key], f"Stale portrait evidence: {key}")
        require(report.get("test_only") is True, "Portrait fixture must be identified as test-only")
        require((report.get("frames"), report.get("fps"), report.get("duration")) == (432, 24, 18),
                "Portrait timing or frame coverage differs")
        require((report.get("width"), report.get("height")) == (720, 1280), "Portrait dimensions differ")
        require(report.get("camera_status") in {"PASS", "REVIEW"}, "Portrait camera coverage failed")
        require(sha256((directory / "portrait.mp4").read_bytes()) == report.get("video_sha256"),
                "Portrait video no longer matches its evidence")
        return report

    def run(self, name, command, *, cwd=None, timeout=900, allow_failure=False):
        log = self.evidence / "logs" / f"{name}.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        print(f"::group::{name}", flush=True)
        print("COMMAND " + json.dumps([str(x) for x in command]), flush=True)
        started = time.monotonic()
        output, code = "", -1
        try:
            result = subprocess.run(
                [str(x) for x in command], cwd=cwd or self.kit,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, encoding="utf-8", errors="replace", timeout=timeout,
                env={**os.environ, "PYTHONUNBUFFERED": "1", "PYTHONUTF8": "1"},
            )
            output, code = result.stdout, result.returncode
        except subprocess.TimeoutExpired as exc:
            partial = exc.stdout or ""
            output = partial.decode("utf-8", "replace") if isinstance(partial, bytes) else partial
            output += f"\nCI command timed out after {timeout} seconds.\n"
        except OSError as exc:
            output = str(exc) + "\n"
        log.write_text(output, encoding="utf-8")
        print(output, end="" if output.endswith("\n") else "\n", flush=True)
        result = {"name": name, "command": [str(x) for x in command], "exit_code": code,
                  "seconds": round(time.monotonic() - started, 3),
                  "log": str(log.relative_to(self.evidence)), "status": "PASS" if code == 0 else "FAIL"}
        print(f"RESULT {name}: {result['status']} ({code})", flush=True)
        print("::endgroup::", flush=True)
        if not allow_failure:
            require(code == 0, f"{name} failed; see {result['log']}")
        return result, output

    def guard(self, label, kit=None):
        target = kit or self.kit
        outputs = []
        for language, command in [
            ("python", [sys.executable, "tools/version_guard.py", "check", "--json"]),
            ("node", ["node", "tools/version_guard.mjs", "--json"]),
        ]:
            result, output = self.run(f"{label}-guard-{language}", command, cwd=target)
            parsed = json.loads(output)
            require(parsed.get("status") == "PASS", f"{language} Version Guard did not pass")
            count = parsed.get("files_tracked", parsed.get("tracked"))
            require(count == len(self.manifest["files"]), "Version Guard inventory count mismatch")
            outputs.append({**result, "managed_files": count})
        return outputs

    def tests(self):
        self.record("tests", status="RUNNING", suites=[])
        suites = []
        try:
            guards = self.guard("before-tests")
            cases = [(filename, extra, minimum, filename) for filename, extra, minimum in PYTHON_SUITES]
            cases.append(("test_version_guard.py", ["--legacy", str(self.rc_baseline)], 6, "test_version_guard_v041.py"))
            for filename, extra, minimum, label in cases:
                arguments = list(extra)
                if filename == "test_version_guard.py" and not arguments:
                    arguments.extend(["--legacy", str(self.baseline)])
                row, output = self.run(label, [sys.executable, "tools/" + filename, *arguments], allow_failure=True)
                counts = re.findall(r"^Ran (\d+) tests? in ", output, flags=re.MULTILINE)
                outcomes = re.findall(r"^OK(?:[ \t]+\([^\n]*\))?[ \t]*$", output, flags=re.MULTILINE)
                clean_ok = bool(outcomes) and outcomes[-1].strip() == "OK"
                row.update(language="python", tests=int(counts[-1]) if counts else 0,
                           minimum_tests=minimum, zero_skips=clean_ok)
                if row["exit_code"] != 0 or not clean_ok or row["tests"] < minimum:
                    row["status"] = "FAIL"
                suites.append(row)
                self.record("tests", status="RUNNING", guards=guards, suites=suites)
            for filename in NODE_SUITES:
                row, output = self.run(filename, ["node", "tools/" + filename], allow_failure=True)
                row["language"] = "javascript"
                if filename == "test_camera_v2.mjs":
                    groups = re.search(r"Cinematic Camera V2: (\d+) acceptance groups passed", output)
                    row["acceptance_groups"] = int(groups[1]) if groups else 0
                    if row["acceptance_groups"] < 35:
                        row["status"] = "FAIL"
                suites.append(row)
                self.record("tests", status="RUNNING", guards=guards, suites=suites)
            self.unchanged()
            failed = [s["name"] for s in suites if s["status"] != "PASS"]
            require(not failed, "Failed or skipped regression suites: " + ", ".join(failed))
            guards += self.guard("after-tests")
            return self.record("tests", status="PASS", guards=guards, suites=suites,
                               python_tests=sum(s["tests"] for s in suites if s["language"] == "python"),
                               python_skipped=0, javascript_suites=len(NODE_SUITES),
                               baseline_sha256=BASELINE_SHA, rc_baseline_sha256=RC_BASELINE_SHA)
        except Exception as exc:
            self.record("tests", status="FAIL", suites=suites, error=str(exc))
            raise

    def render(self):
        self.prerequisite("tests")
        self.record("render", status="RUNNING")
        project = self.kit / "examples/camera-v2"
        copied = self.evidence / "native-camera-render"
        try:
            self.guard("before-render")
            self.run("native-camera-render", [
                "node", "render.mjs", "--project", "examples/camera-v2", "--from", "0",
                "--to", "18", "--scale", "1", "--workers", "1",
            ], timeout=1200)
            camera = read_json(project / "build/camera_quality.json")
            visual = read_json(project / "build/visual_quality.json")
            story = read_json(project / "story/shots.json")
            cfg = read_json(project / "config.json")
            require(cfg["fps"] == 24 and story["duration"] == 18, "Camera fixture timing changed")
            require(camera.get("schema") == "aitrends.camera-quality.v1", "Missing camera evidence schema")
            require(camera.get("scope") == "motion", "Camera evidence must cover motion, not samples alone")
            require(camera.get("status") in {"PASS", "REVIEW"}, "Camera report blocked or incomplete")
            require(camera.get("frame_range") == [0, 432], "Incorrect camera frame range")
            require(camera.get("checked_frames") == camera.get("observed_frames") == 432, "Missing output-frame camera evidence")
            require(camera.get("untested_shots") == 0, "Camera shot was untested")
            require(not any(i.get("severity") == "error" for i in camera["issues"]), "Fatal camera geometry issue")
            required = {s["id"]: s for s in story["shots"] if s.get("camera", {}).get("version") == 2}
            require(len(required) == len(story["shots"]) == camera.get("required_shots"), "Camera V2 shot declarations missing")
            require(len(camera["shots"]) == len(required), "Unexpected camera shot evidence count")
            observed_ids = set()
            for detail in camera["shots"]:
                shot_id = detail["shot_id"]
                require(shot_id in required and shot_id not in observed_ids, "Missing or duplicate shot evidence")
                observed_ids.add(shot_id)
                shot = required[shot_id]
                planned = math.ceil(shot["end"] * 24) - math.ceil(shot["start"] * 24)
                require(detail.get("required") is True, "Camera shot incorrectly marked optional")
                require(detail.get("status") in {"PASS", "REVIEW"}, "Camera shot evidence incomplete")
                require(detail["planned_frames"] == detail["checked_frames"] == detail["observed_frames"] == planned,
                        "Incorrect per-shot camera frame coverage")
            require(visual.get("camera") == camera, "Visual QC and camera evidence differ")
            require(visual.get("status") in {"PASS", "REVIEW", "PARTIALLY_TESTED"} and not visual.get("error"),
                    "Pixel QC could not complete")
            require(visual["planned_samples"] > 0 and visual["reviewed_samples"] == visual["planned_samples"],
                    "Incomplete pixel QC sampling")
            video = project / "build/preview.mp4"
            _, probe_text = self.run("native-video-ffprobe", [
                "ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", video,
            ])
            probe = json.loads(probe_text)
            write_json(self.evidence / "ffprobe.json", probe)
            streams = [s for s in probe["streams"] if s["codec_type"] == "video"]
            require(len(streams) == len(probe["streams"]) == 1, "Expected one silent video stream")
            stream = streams[0]
            require(stream["codec_name"] == "h264", "Expected H.264 video")
            require(int(stream["nb_read_frames"]) == 432, "Native preview is missing frames")
            require(Fraction(stream["avg_frame_rate"]) == 24, "Native preview frame rate differs")
            require(abs(float(probe["format"]["duration"]) - 18) < 1 / 24, "Native preview duration differs")
            require((stream["width"], stream["height"]) == (1280, 720), "Landscape preview dimensions differ")
            require(stream["pix_fmt"] == "yuv420p", "Unexpected video pixel format")
            self.run("native-video-full-decode", ["ffmpeg", "-v", "error", "-xerror", "-i", video, "-f", "null", "-"])
            self.run("portrait-camera-render", [
                sys.executable, self.root / "scripts/aitrends_portrait.py", "--output", self.evidence / "portrait",
            ], cwd=self.root, timeout=1200)
            portrait = self.portrait_evidence()
            self.unchanged()
            self.guard("after-render")
            return self.record("render", status="PASS", camera_status=camera["status"],
                               required_shots=len(required), frames=432, fps=24, duration=18,
                               width=stream["width"], height=stream["height"],
                               video_sha256=sha256(video.read_bytes()),
                               camera_warnings=[i for i in camera["issues"] if i.get("severity") == "warning"],
                               pixel_qc_status=visual["status"], pixel_samples=visual["reviewed_samples"],
                               portrait=portrait, visual_review_required=True)
        except Exception as exc:
            self.record("render", status="FAIL", error=str(exc))
            raise
        finally:
            # Retain diagnostics even when rendering or a coverage assertion fails.
            for folder in ("build", "out"):
                source = project / folder
                if source.is_dir():
                    shutil.copytree(source, copied / folder, dirs_exist_ok=True)

    def package(self):
        tests, render = self.prerequisite("tests"), self.prerequisite("render")
        self.record("package", status="RUNNING")
        name = f"aitrends-2d-studio-native-v{self.version}-mission003.plugin"
        self.dist.mkdir(parents=True, exist_ok=True)
        destination = self.dist / name
        destination.unlink(missing_ok=True)
        try:
            self.unchanged()
            require(self.portrait_evidence() == render["portrait"], "Portrait evidence changed after render acceptance")
            require(sha256((self.kit / "examples/camera-v2/build/preview.mp4").read_bytes()) == render["video_sha256"],
                    "Landscape video changed after render acceptance")
            self.guard("before-package")
            excluded_parts = {"node_modules", "__pycache__", ".git", "build", "out", ".cache", "dist", "reports"}
            entries = []
            for tracked in sorted(self.tracked):
                rel = Path(tracked).relative_to("plugin").as_posix()
                parts = PurePosixPath(rel).parts
                require(not excluded_parts.intersection(parts), f"Generated content is tracked in plugin: {rel}")
                require(not rel.endswith((".pyc", ".plugin", ".zip", ".tar", ".gz")), f"Archive/cache nested in plugin: {rel}")
                entries.append((rel, self.root / tracked))
            require(any(rel == ".claude-plugin/plugin.json" for rel, _ in entries), "Native plugin manifest missing")
            require(any(rel == "skills/make-2d-video/SKILL.md" for rel, _ in entries), "Main skill missing")
            timestamp = int(self.git("show", "-s", "--format=%ct", "HEAD").strip())
            zip_date = datetime.fromtimestamp(max(timestamp, 315532800), timezone.utc).timetuple()[:6]
            with tempfile.TemporaryDirectory(prefix="aitrends-package-") as tmp:
                temp_zip = Path(tmp) / name
                with zipfile.ZipFile(temp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
                    for rel, source in entries:
                        info = zipfile.ZipInfo(rel, zip_date)
                        info.compress_type = zipfile.ZIP_DEFLATED
                        info.create_system = 3
                        info.external_attr = (0o100755 if os.access(source, os.X_OK) else 0o100644) << 16
                        archive.writestr(info, source.read_bytes())
                fresh = Path(tmp) / "fresh"
                with zipfile.ZipFile(temp_zip) as archive:
                    require(len(archive.namelist()) == len(entries), "Duplicate or missing archive entries")
                    require(archive.testzip() is None, "Plugin ZIP CRC verification failed")
                    for rel, source in entries:
                        require(sha256(archive.read(rel)) == sha256(source.read_bytes()), "Package/source bytes differ: " + rel)
                    archive.extractall(fresh)
                self.guard("extracted-package", fresh / KIT_PATH)
                self.unchanged()
                shutil.copyfile(temp_zip, destination)
            digest = sha256(destination.read_bytes())
            report = self.record("package", status="PASS", version=self.version,
                                 package=name, package_sha256=digest, package_bytes=destination.stat().st_size,
                                 plugin_files=len(entries), managed_files=len(self.manifest["files"]),
                                 baseline_sha256=BASELINE_SHA,
                                 rc_baseline_sha256=RC_BASELINE_SHA,
                                 mission_status="AWAITING_USER_REVIEW", next_mission="NOT_STARTED")
            write_json(self.dist / "RELEASE_PROVENANCE.json", {**report, "tests": tests, "render": render})
            (self.dist / "SHA256SUMS").write_text(f"{digest}  {name}\n", encoding="utf-8")
            text = (
                f"# Mission 003 — verified technical acceptance\n\n"
                f"Version: {self.version}\n\nTested commit: `{self.commit}`\n\n"
                f"GitHub Actions: {self.binding['run_url']}\n\n"
                f"Python test executions: {tests['python_tests']} passed; 0 skipped. "
                "The six Version Guard cases run separately against both preserved baseline archives.\n\n"
                f"JavaScript suites: {tests['javascript_suites']} passed.\n\n"
                f"Native Chromium rendering: 432 frames, 18 seconds, 24 fps, "
                f"{render['width']}x{render['height']}; full H.264 decoding passed.\n\n"
                "Portrait rendering: 432 frames, 18 seconds, 24 fps, 720x1280; "
                "camera coverage, managed batch review and complete decoding passed.\n\n"
                f"Camera evidence: {render['camera_status']}; all {render['required_shots']} required shots covered.\n\n"
                f"Pixel QC: {render['pixel_qc_status']}; {render['pixel_samples']} samples reviewed.\n\n"
                f"Original v0.4.0 SHA-256: `{BASELINE_SHA}`.\n\n"
                f"Original v0.4.1 RC SHA-256: `{RC_BASELINE_SHA}`.\n\n"
                f"Package: `{name}`\n\nSHA-256: `{digest}`\n\n"
                "## Review boundary\n\n"
                "Technical checks passed. Camera composition warnings and cinematic quality require human "
                "review. The native demo is diagnostic and has no narration. Browser regression fixtures "
                "use synthetic audio and isolated test approvals. Their approval does not approve a user's "
                "production project or this mission. ASR/model accuracy and host installation remain outside "
                "this acceptance run. Mission 004 has not started.\n"
            )
            (self.dist / "MISSION003_TEST_REPORT.md").write_text(text, encoding="utf-8")
            print(text, flush=True)
            if os.environ.get("GITHUB_STEP_SUMMARY"):
                with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as handle:
                    handle.write(text)
            return report
        except Exception as exc:
            destination.unlink(missing_ok=True)
            self.record("package", status="FAIL", error=str(exc))
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=["tests", "render", "package", "all"])
    parser.add_argument("--evidence", default="reports/mission003")
    parser.add_argument("--dist", default="dist")
    args = parser.parse_args()
    try:
        acceptance = Acceptance(args)
        for stage in (["tests", "render", "package"] if args.stage == "all" else [args.stage]):
            getattr(acceptance, stage)()
        return 0
    except Exception:
        traceback.print_exc()
        return 1


if __name__ == "__main__":
    sys.exit(main())
