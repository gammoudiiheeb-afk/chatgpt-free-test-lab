# aiTrends native v0.3.8 — migration guide

The previous v0.3.5 **engine archive has been retired**. The new delivery is `aitrends_v038_native_strength_workspace.zip`, derived from the user-supplied `aitrends-2d-studio-native-v0.3.8(1).plugin`.

## Release provenance
- Original v0.3.8 plugin SHA-256: `278ba87b5c6a16b58afb7f3242d6e26b74855cf3badd33d5cc082b37bd04012b`.
- Native v0.3.8 release files: **100/100 PASS** when locally verified.
- The legacy v0.3.5 engine and rejected old shot designs are not part of this workspace.
- The supplied audio and script were copied verbatim into the new project; no new voice generated.
- v0.3.8 is a Version Guard maintenance update based on v0.3.4. It **does not** include the cancelled experimental Natural Character Acting functionality. It does include a new native strength demonstration scene. A higher release number does not by itself certify more cinematic animation.

## One manual upload
Download the new ZIP from this ChatGPT conversation and upload the intact file to `assets/aitrends_v038_native_strength_workspace.zip` on GitHub. The connector cannot accept this local binary file directly. An automatic **preview** starts on that asset push.

## Runs
- Preview mode: checks release SHA, runs the v0.3.8 native player/Chromium, visual QC and a moving 8-second preview; artifacts contain contact sheet and technical review.
- Full mode (manual): renders 54.44s 1080×1920 and mixes the original voiceover, then checks audio/video and saves MP4 as an artifact.

GitHub workflow: `.github/workflows/render-aitrends-short.yml`.

## Creative quality rule
The earlier low-quality video was rejected. The new example is a **technical starting point**, not a final creative approval. Do not auto-publish. Review actual motion and characters and improve specific weak shots before calling the final video complete.
