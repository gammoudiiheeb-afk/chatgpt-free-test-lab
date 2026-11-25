# aiTrends 2D Studio Native — v0.5.1

Code-rendered cinematic 2D/2.5D stick-figure video production from user narration, with reusable visual libraries, word timing, music/SFX and guarded MP4 delivery. Native Canvas rendering; existing Three.js projects remain compatible.

## Start here

The sole production workflow is [skills/make-2d-video/SKILL.md](skills/make-2d-video/SKILL.md). The four stage commands are thin routing skills. Install/upgrade using that workflow's installation reference and the bundled Version Guard. Use the current supplied studio and preserve the project's production state.

## Included

- 16 reusable locations, 12 style presets, the original clean figure rig, motion/IK helpers, depth, diagrams and overlays.
- Cinematic Camera V2: arbitrary rectangular worlds, declared subject/group framing, deterministic tracking, authored pan/dolly/reveal moves, safe areas and shared parallax transforms.
- 23 compact original synthesized Ogg clips plus procedural SFX, music, ambience and narration-preserving mixing.
- Arabic text/timing foundations, stage approvals, sequential batches, source-bound render/delivery receipts and technical QC reports.
- Reference projects and regression tests. Examples demonstrate implementation; they do not prescribe the user's story setting.

Mission 003 adds the new camera, actual-frame camera evidence, world-sized scenery adapters and explicit migration from v0.4.0 project state. Existing legacy camera calls retain their framing; new world-space scenes use V2. Camera geometry checks use author-declared target boxes and do not detect objects, occlusion or artistic quality. See [cinematic-camera.md](skills/make-2d-video/references/cinematic-camera.md) for the single camera reference and [CHANGELOG.md](CHANGELOG.md) for historical scope.

Production Manager and protected approved-audio delivery remain active. After upgrading, use the documented `migrate` command for a project with v0.4.0 through v0.5.0 state; regenerate visual/downstream reviews. Release v0.4.2 completes the Mission 003 candidate with sandboxed browser selection and locked JavaScript dependencies. The remote acceptance workflow requires Python/JavaScript regressions, actual browser integration, landscape and portrait camera renders, media decoding and fresh-package integrity before packaging. Review the evidence for the exact tested commit; an automated pass does not approve cinematic quality. Windows execution and actual host installation still require their own target-environment acceptance.

Mission 004 adds opt-in [grounded character acting](skills/make-2d-video/references/character-acting.md): planted walking, seat contact and mirrored hand-to-prop choreography. Camera V2 remains unchanged. Production previews omit diagnostic overlays.

Mission 005 adds a [declarative visual builder](skills/make-2d-video/references/procedural-visual-builder.md) with reusable assets, world anchors, and automatic overlap coverage based on declared depth. Existing custom scenes are not rewritten.

Mission 006 adds the opt-in [Unified Director](skills/make-2d-video/references/unified-director.md). Approved shot timing still comes from the production plan; no model calls or automatic approvals.

Facial Acting adds optional [expression tracks](skills/make-2d-video/references/facial-acting.md) for the existing rig. The default face and palette stay unchanged.
