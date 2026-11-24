# Installing the studio (once per machine or workspace)

The studio is a small Node + Python toolkit that ships inside this plugin, in the `kit/` folder of the `make-2d-video` skill. Copy it into a writable workspace folder, because the plugin folder may be read-only and the studio needs `node_modules`, projects and renders next to it.

## 1. Locate the kit
- The kit is `kit/` inside the `make-2d-video` skill's base directory. Stage commands (`new-video`, `video-styles`, `render-video`, `video-sound`) reach it at `../make-2d-video/kit/` from their own base directory.
- If multiple installations exist, locate the kit belonging to the newly supplied plugin and confirm its release-manifest version; never choose the first search result blindly.

## 2. Choose the workspace and install/update with Version Guard

Keep only the current plugin active in the host. If the host retains multiple installed versions, disable/remove the superseded plugin package via the host interface; do not delete the writable studio or its projects. Old render receipts are release-bound. For projects without state, enroll with Production Manager `init`. For existing v0.4.0 or v0.4.1 state, run `python tools/production_manager.py migrate --project projects/<slug>` after upgrading, then `status`; preserve intact input/storyboard approvals and regenerate visual/downstream reviews. Do not overwrite existing state or project inputs.
- Use the user's connected project folder if there is one, otherwise the current working directory. The writable studio install is `aitrends-2d-studio/` (your projects live inside this folder).
- **Mandatory preflight:** Find the newly supplied plugin's **bundled** `kit/` directory, not a cached or previously installed copy. Use the new kit's `tools/version_guard.py`, even if a studio install already exists. Never just skip installation because `render.mjs` is present.
- Review the plan without changing any files: `python "<new-kit>/tools/version_guard.py" plan --target "<studio>"`.
- If the report has no `modified` or `unsafe` conflicts, explicitly apply: `python "<new-kit>/tools/version_guard.py" upgrade --target "<studio>" --apply`.
- Do not force-overwrite user-modified managed files if the plan is blocked. Report the exact file paths to the user and wait for instructions; keep custom assets and video projects untouched.
- Verify **all managed files** from the installed folder: `python tools/version_guard.py check` or `python tools/verify_kit.py` (inside `<studio>`). Require **PASS for the bundled release (0.4.3)** before any other tool runs. The equivalent Node command is `node tools/version_guard.mjs`.
- This updater preserves `projects/`, user narration, and additional files. No broad `cp -r` or unverified bulk overwrite is permitted for an existing install.

## 3. Install dependencies
Tell the user, in one short list, what is being installed and why: ffmpeg (video/audio encoding), Node.js packages (renderer, Three.js, fonts), a headless Chromium (draws the frames), and numpy, scipy and faster-whisper (sound synthesis and timestamps).

| Need | Windows | macOS | Linux |
|---|---|---|---|
| ffmpeg + ffprobe | `winget install --id Gyan.FFmpeg -e` (then open a new terminal) | `brew install ffmpeg` | `sudo apt-get install -y ffmpeg` |
| Node.js ≥ 18 | `winget install OpenJS.NodeJS.LTS` | `brew install node` | nodesource or distro package |
| Python ≥ 3.9 | python.org installer | `brew install python` | distro package |
| JS packages | `npm ci` (inside aitrends-2d-studio; uses the release lockfile) | same | same |
| Headless Chromium | `npx playwright install chromium` | same | same (`npx playwright install-deps chromium` if libraries are missing) |
| Python packages | `python -m pip install numpy scipy faster-whisper` | same | add `--break-system-packages` on managed Pythons |

### Browser selection for remote runners

The renderer enables the Chromium sandbox for every browser launch. By default it uses the Chromium installed by Playwright. On Ubuntu runners where that downloaded browser reports `No usable sandbox`, use the installed Google Chrome through Playwright's supported channel:

```yaml
# GitHub Actions job or step environment; inherited by the Python browser tests.
env:
  AITRENDS_BROWSER_CHANNEL: chrome
```

Chrome must already be installed on that runner; `npx playwright install-deps chromium` installs browser libraries, not Chrome itself. Run the actual browser acceptance tests on the chosen runner. The renderer fails if the browser cannot run with its sandbox and does not disable host security settings.

For a specific installed browser executable, set `AITRENDS_CHROMIUM` instead. Set only one of `AITRENDS_BROWSER_CHANNEL` and `AITRENDS_CHROMIUM`; conflicting settings and unsupported channels stop rendering before the local HTTP server starts. Unset both variables to return to Playwright's bundled Chromium. The supported channels are `chromium`, `chrome`, `chrome-beta`, `chrome-dev`, `chrome-canary`, `msedge`, `msedge-beta`, `msedge-dev`, and `msedge-canary`.

## 4. Check and self-test
1. `python tools/doctor.py`. Use `python3` where `python` isn't Python 3, and `py -3` on some Windows setups. Repeat until every line is OK. `python tools/doctor.py --install` runs the npm, playwright and pip fixes automatically.
2. Self-test: `node render.mjs --project examples/reaction-time --sheet --scale 0.3`. It should write `examples/reaction-time/build/sheets/sheet_01.png` with 14 finished frames (café scenes, giant faces, a 3D orbit, blueprint charts, a title card) and print no errors. Open the PNG to confirm. Generated example build files can be removed after inspection; never delete project inputs.
3. Camera V2 self-test: `node render.mjs --project examples/camera-v2 --from 0 --to 18 --scale 0.3 --workers 1`. Watch the 18-second diagnostic and inspect `out/camera_quality.md`; intentional reveal cropping is documented. Run `node tools/test_camera_v2.mjs` and `python tools/test_mission003.py --browser` for camera/production acceptance. Do not treat skipped or blocked browser checks as success.
4. Whisper downloads its model the first time it runs (~75 MB for `base`, ~500 MB for `small`). That needs internet access to huggingface.co.

## Notes
- On Linux servers and the Cowork VM there's no GPU. Chromium uses SwiftShader automatically (`--gl swiftshader` is the Linux default); browser availability and GPU support still require testing.
- Disk: ~600 MB for node_modules + Chromium, plus renders (a 10-minute 1080p video is ~150–300 MB).
- Updating: always use `tools/version_guard.py plan` from the **new plugin** followed by `upgrade --apply`, then a full version check. The installer does not touch `projects/` or voices. Unknown modifications to managed engine files block automatic replacement until reviewed; do not silently discard custom styles or altered code.

## Version Guard boundaries and outcomes


- Checks **SHA-256 for all managed files**, rather than trusting a version string, file timestamp, or an `install.json` receipt.
- Recognizes unmodified prior release files whose hashes are in `tools/version_guard_history.json` (including 0.4.0 and the 0.4.1 candidate) in the upgrade plan. Files with unknown content are treated as user-modified and **never silently replaced**.
- Keeps `projects/`, `node_modules/`, `build/`, `out/`, user audio, local customization files, and unknown files outside managed release paths. On a recognized upgrade, only release-owned paths are copied; no deletion is performed.
- Uses staged copies, creates backups of existing managed files, and restores changed paths if the write or final integrity verification fails. Does not modify the original source `.plugin` file.
- An *unguarded* legacy `render.mjs` cannot discover the new guard by itself. **Always run the updater from the newly provided package first**, then verify the resulting installation. The plugin cannot control which independent installed directory Codex chooses without this explicit step.
- External third-party scripts and project scenes are not audited for malicious behavior, and there is no cryptographic signature pinned outside the plugin. This is a release-content *consistency guard*, not proof of supply-chain authenticity.

## Results

- `PASS`: current release-owned files match their hashes.
- `FAIL` or `CONFLICT`: missing/mixed/modified/unsafe release-owned files; stop production until resolved.
- `UPGRADE_AVAILABLE`: only trusted prior-release files or missing files detected; safe upgrade is possible with explicit `--apply`.
- `CURRENT`: the workspace is already on the correct release.
