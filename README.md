# Free Video Test Lab

Free-first experiments with **GitHub Actions** for automated diagnostics and **Google Colab** for interactive Python/FFmpeg experiments.

## GitHub Actions (automatic diagnostics)
1. Go to **Actions → Free video environment checks → Run workflow**.
2. The workflow runs **manually only**, on a standard public-repository Ubuntu runner (15-minute job limit).
3. Inspect the job summary, and download the **free-video-test-results** artifact (JSON report, one-second MP4, and a Chrome screenshot if it works).
4. Chrome is run with normal sandboxing; no `--no-sandbox` or security bypasses.

The workflow tests Python subprocesses, Node.js 22, npm, installing a small npm module, FFmpeg H.264 creation, FFprobe metadata, and secure Chrome headless rendering.

## Google Colab (interactive experiments)
Open [the notebook in Colab](https://colab.research.google.com/github/gammoudiiheeb-afk/chatgpt-free-test-lab/blob/main/colab/interactive_video_lab.ipynb), choose the **CPU** free tier, then run the cells in order. This generates a short MP4 and verifies it with FFprobe.

## Colab MCP
Google publishes an official remote Colab MCP endpoint: `https://colaboratory.googleapis.com/mcp`. It offers runtime/session management and `execute_code`, but requires Google authentication, MCP service enablement, and an MCP client that supports connecting to the endpoint. **It is not automatically connected to this ChatGPT conversation.** Google's older open-source `googlecolab/colab-mcp` local stdio server is a different integration, intended for local agent clients.

Official docs: https://developers.google.com/colab/api/reference/mcp

## Safety and costs
- Public repo only; do not add credentials, private project data, or OAuth tokens.
- The diagnostic workflow does not run on push or a timer.
- It is skipped in private repositories to avoid billable runner minutes.
- Free Colab runtimes can disconnect and are subject to quotas. Do not use unauthorized proxies, SSH, or keepalive workarounds.
- No paid machines, GPUs, APIs, or services are part of these tests.
- Only actual GitHub Actions/Colab execution results count as cloud PASS.
