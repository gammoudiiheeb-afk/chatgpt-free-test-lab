# aiTrends Development and Video Test Lab

Mission 006 — Unified Director — continues on `aitrends/mission-006-unified-director` from the approved v0.4.5. Active source is [plugin/](plugin/); older upgrade inputs in [baselines/](baselines/) are preserved and never installed alongside it.

The [Mission 006 workflow](.github/workflows/aitrends-mission006.yml) runs release guards, Python/JS regressions, real Chrome depth-pixel checks, native horizontal and vertical previews, decoding and package integrity checks. Review the artifacts tied to the exact run and commit. Diagnostic files are separate from the video; packages are uploaded only when required checks pass.

See the [remote development guide](docs/AITRENDS_REMOTE_DEVELOPMENT.md). No automatic merge or next mission. Artistic approval belongs to the user.

## Preserved production experiments

The v0.3.8 workspaces in `assets/`, their workflows, `visuals/`, and existing
production review documents are retained as history. Their success does not
certify the current plugin. The original v0.3.8 archive is preserved inside
`assets/aitrends_v038_native_strength_workspace.zip`.

## Environment diagnostics

The current branch preflight is
[aiTrends remote environment preflight](.github/workflows/aitrends-preflight.yml).
It verifies original archive integrity, runtime dependencies, sandboxed Chrome,
local HTTP, Canvas/WebGL, browser frame capture and H.264 encoding/decoding.

The older `Free video environment checks` workflow remains manual and
public-repository-only. It skips execution in a private repository; use the
current branch's preflight and mission acceptance workflows here.

## Optional Colab experiment

The existing [interactive notebook](colab/interactive_video_lab.ipynb) is retained.
Current plugin tests and rendering run on GitHub Actions. This repository does
not establish a Google Colab connection or request paid services.

GitHub Actions usage follows the account's existing allowance. Workflows use
standard Ubuntu CPU runners, read-only repository permissions inside jobs,
bounded timeouts and expiring artifacts. Never commit credentials or disable
browser security to force a test to pass. Original narration stays unchanged.
