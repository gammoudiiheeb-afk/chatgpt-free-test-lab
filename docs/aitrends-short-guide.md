# aiTrends v0.3.5 video rendering with GitHub Actions

A finished 54.44-second **1080 × 1920** YouTube Short was produced in ChatGPT using the original aiTrends v0.3.5 JavaScript drawing engine and an alternate Canvas capture pipeline. The original Playwright-based GitHub renderer has **not yet run for this video**; this workflow is ready for a fresh independent cloud render.

## One-time input step

1. Download **aitrends_v035_ten_times_stronger_editable_source.zip** from the ChatGPT conversation.
2. In this GitHub repository open **Code → Add file → Upload files**.
3. Upload it with exact repository path `assets/aitrends_v035_ten_times_stronger_editable_source.zip`. For upload via GitHub UI, create an `assets` folder first if necessary.
4. Go to **Actions → Render aiTrends v0.3.5 YouTube Short → Run workflow**.
5. Download the **aitrends-10x-strength-short** artifact with MP4 and QC reports.

No secret, external API or GPU is required. Uses an ordinary Ubuntu runner and only starts manually. Existing free usage quotas apply; private-repository minutes might be billable after the included allowance. There is no artificial renderer timeout; GitHub's own service limits still apply.

The released engine files are verified by SHA-256 version guard before rendering. Never bypass it. Do not alter user voiceover audio. Output reports reflect actual runtime verification.
