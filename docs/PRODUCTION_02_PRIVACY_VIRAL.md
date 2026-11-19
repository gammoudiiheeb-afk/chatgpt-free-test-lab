# Production 02: TEN MILLION VIEWS — LOST FREEDOM

**Status:** Editable 20-shot native aiTrends v0.3.8 project prepared, original English WAV matched to 48.84 seconds. It has NOT been rendered or creatively approved on GitHub yet.

## Story
The protagonist lifts a car, is recorded by a stranger, goes viral (10M views), faces reporters, scientists and phone-wielding crowds, cannot walk or buy coffee privately, and discovers fame cost freedom. Final question: trade privacy for 10x strength?

## Technical settings
- YouTube Short: **9:16 portrait**, **1080x1920**, **24 fps**
- Narration: exact user-supplied `Generated Audio November 19, 2026 - 11_22PM.wav`, 48.84 seconds, **not re-recorded**
- Dynamic narrative scene module in `projects/privacy-viral-short/scenes/viral.js`
- 20 original scene beats, storyboard, English optional SRT
- Original managed aiTrends v0.3.8 engine remains unchanged and protected by Version Guard
- No paid APIs, no GPU required; rendering occurs on GitHub standard Ubuntu runner

## One-time file upload
1. Download **privacy_viral_short_aiTrends_v038.zip** from the ChatGPT response.
2. Upload this intact ZIP to `assets/privacy_viral_short_aiTrends_v038.zip` in this repository. The existing engine ZIP `assets/aitrends_v038_native_strength_workspace.zip` stays unchanged.
3. This asset upload triggers **Privacy Viral Short — aiTrends v0.3.8** in GitHub Actions.
4. Preview run produces contact sheets, QC and four representative moving video previews.
5. Inspect those moving previews. A technical pass does not imply acceptable visual storytelling.
6. To render the full 48.84s MP4 with original voice: **Actions → Privacy Viral Short — aiTrends v0.3.8 → Run workflow → mode: full**.
7. Download artifacts from the successful run. The final artifact includes MP4, optional SRT, ffprobe JSON and QC.

## Security and budget
Private-repository Actions minutes use GitHub's included free allowance. No paid tools are selected. Workflow does not set an arbitrary 15-minute timeout. GitHub's own maximum job duration still applies. No automatic YouTube publishing.

## Important creative note
The earlier car-wrist Short was rejected for weak visuals. This is a NEW 20-beat narrative, not the same recycled shot sequence. It uses native procedural character/camera scenes; there is no evidence yet that its acting is cinema-quality. Review a real preview before making that claim.
