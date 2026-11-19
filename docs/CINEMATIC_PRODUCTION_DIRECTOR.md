# Cinematic Shorts production direction — quality-first, free resources

## Decision
The 54.44s 1080×1920 release produced earlier is a **technical prototype**, NOT the quality target. Its repeated HUD, headings, sparse sets, static figure poses and simple float-to-lift motion are specifically rejected. More pixels or a lower CRF will not fix the problem. The original voiceover and aiTrends v0.3.5 managed engine remain unchanged.

## Shot-level tool routing
Use the tool that best serves each beat, **not** every tool inside the same shot:

| Story beat | Director's shot and action | Preferred free tool |
|---|---|---|
| 0–5s fracture hook | Extreme close-up: grip, skeletal strain, snap, reaction; three distinct camera axes, no title card | aiTrends 2D/2.5D + procedural anatomical overlay |
| 5–11s discovery | Actual wake-up in bedroom with window light, startled character action and match-cut to parking area | aiTrends locations + rig/keyframed action |
| 11–17s car attempt | Character crouches, physically grips chassis, weight transfer, lift, recoil; car not floating separately | aiTrends custom 2.5D set and rigged reaction |
| 17–25s hidden danger | Anatomical bones, tendons, joints inside single moving body silhouette, with a clear cause/effect visualization | Procedural Canvas anatomy + camera reveal |
| 25–36s handshake/hug/door | Continuous visible reach, contact hesitation and recoil; object interaction must be physically legible | aiTrends 2D rig, prop attachment and continuity |
| 36–46s fear of touch | Emotional close-up and hand hovering over fragile objects, multiple intentional camera perspectives | aiTrends acting, camera and depth |
| 46–54s gentleness | Attempt to handle fragile flower without breaking it; controlled gesture, relief, then restrained CTA | aiTrends keyframe action + readable typography |

## Creative requirements / acceptance
- No static infographic disguised as a film. Every spoken action must have a matching **physical** visual action.
- No redundant top-of-screen HUD or progress bar, no repeated text cards; subtitles may appear in a safe area, but do not compete with the action.
- Keep one protagonist's clothing, face and proportions consistent, with screen-direction continuity.
- Use original voiceover and time it to actions; no substitute voice or arbitrary gaps.
- Render representative **moving** previews (not only contact sheets), then inspect the actual frames before exporting entire 54s.
- Vertical 1080×1920, H.264 + AAC, 24fps (or 30fps if validated), with actual ffprobe and full decode checks.
- CI technical PASS is not creative-quality PASS. Creative review needs visual inspection and motion sampling; if poor, record failure honestly.
- Zero paid APIs, no purchased services, no bypass of browser sandbox, no publishing the final result automatically.
- Run the scene source from this repository's private assets; never modify the original 96 managed aiTrends 0.3.5 files.

## Current status
- Original source bundle uploaded and verified in private GitHub repository.
- Original v0.3.5 render was started as a technical test.
- A new preview-first workflow performs scene contact-sheet and technical frame QC automatically. It does **not** upload a final MP4 unless explicitly run in `full` mode.
- The next **creative** implementation must not reuse the rejected 22-shot scene designs unchanged.
