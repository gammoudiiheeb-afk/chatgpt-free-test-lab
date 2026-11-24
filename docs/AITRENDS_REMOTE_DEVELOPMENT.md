# aiTrends development and acceptance on GitHub Actions

## Development branch

Work on `aitrends/mission-003-camera-v2`, starting at main commit
`845e031824ffff0a4cb09f39767c32f881389e13`. The original plugin and existing
production assets are retained unchanged. Do not merge to main automatically.

The repository is currently private. Use its standard Ubuntu CPU runners within
the account's existing Actions allowance; this setup does not change billing,
repository visibility, or runner plans. The old public-only environment check
does not describe the current private repository configuration.

## Initial readiness check

`.github/workflows/aitrends-preflight.yml` verifies the existing v0.3.8 original
archive checksum, runs the nine existing runtime checks, and exercises a
sandboxed Chrome through Playwright against a local HTTP server. It renders 24 actual
browser frames and checks H.264 encoding, frame count, resolution, duration and
full decoding. WebGL uses software rendering and keeps the Chromium sandbox on.

The first fresh run failed when Playwright's downloaded Chromium headless shell
reported `No usable sandbox` on Ubuntu 24.04. The nine system runtime checks,
including the installed Chrome sandbox, passed. The preflight now explicitly
uses Playwright's `channel: 'chrome'` with `chromiumSandbox: true` and records
the actual browser version. It does not disable AppArmor, change kernel policy,
or disable the sandbox. Do not infer that the downloaded Chromium headless shell
is validated. See the failed run:
https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/actions/runs/45473934181

Official channel and sandbox references:
https://playwright.dev/docs/browsers#google-chrome--microsoft-edge
https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md

The downloaded evidence is named `aitrends-preflight-RUN_ID-ATTEMPT`. A successful
environment check is **not** acceptance of the plugin or cinematic output.

### Verified result — 24 November 2026

- GitHub Actions completed successfully on tested commit
  `1b016812f572642adea49e6d12edc05163802e68`:
  https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/actions/runs/45474345592
- Runtime checks: **9/9 PASS**. Browser captures: **24/24 distinct frames**.
  Canvas2D and WebGL2 pixel readback passed. The 320x180, 24 fps, one-second
  H.264 video passed metadata assertions and complete FFmpeg decoding.
- Browser: installed Chrome **157.0.8103.78**, controlled by Playwright **1.56.0**,
  with `chromiumSandbox: true`; WebGL used ANGLE/SwiftShader.
- Original v0.3.8 archive checksum passed. Main remained at
  `845e031824ffff0a4cb09f39767c32f881389e13`; the development diff adds only the
  workflow, its script, and this guide.
- Evidence upload and download verified: **45 files**, **160007 bytes**,
  artifact SHA-256
  `d0f544069475337b8c6de025fc3aa11eaea0e76d61e0dd7aa1835e277b59a269`.
  https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/actions/runs/45474345592/artifacts/14957694097
- Verdict: the remote runtime is ready for configuring and executing Mission
  003 acceptance. The v0.4.1 plugin acceptance itself is still pending.

This result records the exact tested code commit. Subsequent documentation-only
updates do not constitute another test run. Artifacts have seven-day retention.

## Current mission

Mission 002 v0.4.0 was approved by the user. Mission 003, Cinematic Camera V2,
continues as v0.4.2 in `plugin/`, based on the earlier v0.4.1 candidate. This
version adds the tested secure browser selection to the actual renderer,
locked npm dependencies, stronger failure assertions and state migration from
the candidate. The dedicated `aitrends-mission003.yml` workflow runs the current
acceptance harness, including native landscape and portrait diagnostics.
Technical acceptance passed on source commit
`1283101bc1b35ad04a651c45a08f3d354ac7df40` in
[Actions run 45479155925](https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/actions/runs/45479155925).
The run completed 58 Python test executions (52 unique methods), eight
JavaScript suites, native 1280x720 and 720x1280 camera renders, complete media
decoding and fresh-package validation. No Python test was skipped.
Both videos contain 432 frames over 18 seconds at 24 fps. Per-frame camera
coverage is complete; intentional reveal composition notices remain REVIEW.
The diagnostic frames and shot boundaries were visually inspected after download.
Mission 003 is awaiting the user's cinematic approval; Mission 004 has not
started. See the [Arabic release report](MISSION003_RELEASE_REPORT_AR.md).
Older v0.3.8 workflows do not certify this code. Documentation-only commits
after the tested commit do not represent a new execution of the source tests.

For Mission 003, retain the exact v0.4.0 plugin outside the current source tree
as the upgrade fixture. Its SHA-256 is
`811062729c22d94e070dc5ccce7e01f9acb5d451aea1bd19d2e5ced512087897`.
The preserved earlier candidate's SHA-256 is
`d1a40c7e8dc87667bc5e32d581801b52aed43ca0122bc42a7cb5026af8f9b45b`.

## Acceptance requirements

- Run the Python and JavaScript regression suites in GitHub Actions, explicitly
  enabling `--browser` for Mission 001 and Mission 003 tests and supplying the
  original v0.4.0 `--legacy` archive to the upgrade tests.
- Inspect logs and correct failures in actual source. Keep Version Guard enabled
  and update the release manifest when managed files change.
- Render the current camera example with the native player and Chromium, retain
  frame coverage and quality reports, and verify the entire MP4 with FFmpeg and
  FFprobe. Do not use `--skip-qc` as acceptance evidence.
- Upload logs even on failure. Upload a releasable `.plugin` only after all
  required tests and rendering checks pass; bind the package to the tested
  commit and its SHA-256. Exclude dependencies, caches, build outputs and old
  releases from the package.
- Human review decides cinematic quality. Automated PASS alone cannot approve
  a mission. Wait for the user's explicit approval before starting Mission 004.

No automatic publishing, production approval, or merge is part of this workflow.
