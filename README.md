# aiTrends Development and Video Test Lab

The current plugin development branch is `aitrends/mission-003-camera-v2`.
The repository is private. The original production assets remain preserved.

## Current development: Mission 003 — Cinematic Camera V2

- **Active source:** [`plugin/`](plugin/), containing the current native plugin.
- **Preserved upgrade inputs:** [`baselines/`](baselines/), never included in the
  active plugin package or treated as additional installed plugins.
- **Acceptance:** [aiTrends Mission 003 acceptance](.github/workflows/aitrends-mission003.yml).
  Source changes on the development branch run Python/JavaScript tests, actual
  browser integration, landscape and portrait native camera renders, media
  validation and fresh-package integrity checks.
- **Release artifacts:** the `.plugin` is uploaded only after all required
  checks pass. Logs and diagnostic evidence are uploaded on failure too.
- **Operating guide and evidence:** [AITRENDS_REMOTE_DEVELOPMENT.md](docs/AITRENDS_REMOTE_DEVELOPMENT.md).
- **Verified v0.4.2 delivery:** [Arabic Mission 003 report](docs/MISSION003_RELEASE_REPORT_AR.md),
  with the exact tested commit, successful Actions run, HD previews and package checksum.

Do not merge to main or start the next mission without the user's approval.
Automated success does not approve cinematic quality or a user's production.
Use only the current source in `plugin/`; the archived inputs below retain the
old production experiments and are not instructions for new plugin development.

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
