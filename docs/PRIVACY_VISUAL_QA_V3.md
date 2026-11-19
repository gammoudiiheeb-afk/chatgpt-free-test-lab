# Privacy Short — Visual Quality Gate

## What we tested
- Original 20-shot native aiTrends v0.3.8 procedural 2D Shorts project.
- V3 project-only revisions of 11 scenes: physical hand-to-car contact, witness framing, viral screen with footage, reporters with microphones, scientist lab, moving crowd, café cup contact, and claustrophobic phone shots.
- V3 cloud preview: [Actions run 44636539368](https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/actions/runs/44636539368) — technically PASS.
- Human-side image comparison: **NOT creatively approved**. The animation remains too stiff and repetitive.
- V4 experiment: native Three.js stage with a real 3D car, rigged protagonist, street lights, shadows, and camera dolly. [Cinematic 3D proof workflow](https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/actions/workflows/car-3d-proof.yml).

## Why V3 is not final
Old and V3 preview movement measured as mean absolute frame difference on 135x240 grayscale frames (higher movement does not guarantee quality):

| Clip | Old | V3 |
|---|---:|---:|
| Car and recording | 2.09 | 1.65 |
| Reporters and crowd | 2.71 | 1.36 |
| Café | 1.28 | 0.90 |
| Freedom | 1.24 | 1.08 |

Café motion is still weak; repeated poses remain. A technical render PASS is **not** approval of cinematography or narrative acting.

## Required acceptance for a final YouTube Short
1. Clear actual car lift with hand-on-chassis physical contact and believable weight transfer.
2. Distinct shot composition, not static character poses repeated with different narration.
3. Tangible scene-specific actions (café cup reach, reporters' microphones, crowd recording, avoiding touch).
4. Full original 48.84-second WAV preserved; all 20 beats aligned; 9:16 1080x1920 H.264 + AAC.
5. Representative moving previews subject to manual visual review.
6. No unapproved paid APIs, no sandbox bypass, and do not auto-publish the result.

## Current status
**V3 output rejected for low visual quality** despite successful rendering. The 3D route is under test, and must not be called a quality success before inspecting its actual frames.
