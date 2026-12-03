---
name: make-2d-video
description: >
  Produce narrated, code-rendered 2D/2.5D aiTrends videos in 16:9 or 9:16.
  Owns the production workflow from intake to verified MP4. Stage commands route here.
---

# aiTrends 2D Studio: production workflow

## Non-negotiable rules

- [Production Manager](references/production-manager.md) owns the active stage, review artifacts, approvals and invalidation. Run `status` before resuming. At each reviewable stage: `begin`, do the work, `submit`, show the returned saved review, and stop. Call `approve --token <current-token>` only after explicit user approval of that exact review. No inferred, automatic or advance approvals. Do not edit state or receipts. Technical PASS is not artistic approval.
- Preserve the original narration, project files and saved reviews. Use the complete recording, including silence; extend the picture rather than trimming or replacing the audio. Follow [render and delivery QC](references/render-qc.md).
- Use the current bundled kit and a writable workspace. Author scenes and assets inside the project, not in the managed engine. Use native 2D/2.5D for new work; existing Three.js shots remain supported. No image/video generation models in the native workflow.
- Use the [recurring cast](references/recurring-cast.md) in new If Invers videos; preserve the approved character and art direction. Choose framing and movement for the story; never require stock locations or movement in every shot. Keep technical labels and debug overlays out of previews and final picture. Approved captions and text visible in the story, such as phone messages, are separate from diagnostics.

## Stage map

| Active stage | What to do |
|---|---|
| Intake | [Install or upgrade](references/install.md), require Version Guard, doctor and browser self-test PASS. Collect missing inputs only. Create using `tools/new_project.py`; for an existing project, follow the manager's `init` or `migrate` guidance rather than recreating it. |
| Storyboard | [Align the original narration](references/story-breakdown.md), plan the recurring cast and sets, author the semantic proposal, run the manager's `plan --proposal <file>` command, and submit the complete storyboard and compiled production plan. Approval builds the batch plan. Optional [Unified Director](references/unified-director.md) uses the same approved IDs and times. |
| Style | Set the selected config before rendering the representative sample. Use `--styles` or `--stills` per the [manager's review table](references/production-manager.md#review-generation). Use the generated `scenes/cast.js` unchanged for If Invers, and set the supporting roster in `scenes/cast-roster.js` before review. Remove diagnostic-only shot registrations before batch production. |
| Active batch | Work only in its assigned `source_dir` and exact shot range. Use `registerShot()`; mark new world-space shots with camera version 2. Keep shared cast and asset edits deliberate; they can invalidate earlier batches. Generate and watch the official silent batch review, then submit. |
| Sound | After all batches are approved, place custom assets under `audio/`. Follow [sound design](references/sound-design.md), audition the complete master, inspect timing and narration coverage, then submit. |
| Preview | Generate and watch the official full A/V review using the saved approved master. Resolve errors and disclose untested or review-only checks before submission. |
| Final | Begin only after the full A/V review is approved. Follow the [delivery checks](references/render-qc.md#final-delivery); never deliver a stale file or a preview as the final MP4. |

For a new intake, use `python tools/new_project.py --name <slug> --voice "<path>"` with explicit `--aspect`, `--resolution`, `--fps`, `--title`, `--batch-size`, and optional `--script`, `--lang`, `--captions` as appropriate. Default suggestions are 16:9, 1080p, 24 fps, dusk, automatic language and eight shots per batch. Set 9:16 for a vertical project and keep its composition native to that frame. Captions, music and SFX are project choices; confirm them at the applicable stage.

## Reference index (load only as needed)

| Reference | Authority |
|---|---|
| [install.md](references/install.md) | Installation, upgrades, Version Guard, dependencies and self-test |
| [production-manager.md](references/production-manager.md) | Enforced workflow, commands, file scopes, recovery and approvals |
| [story-breakdown.md](references/story-breakdown.md) | Script alignment, Arabic/RTL, timeline and storyboard |
| [native-production-planner.md](references/native-production-planner.md) | Mandatory semantic proposal, compiler, review and revisions |
| [style-bible.md](references/style-bible.md) | Visual identity, framing, colour, acting, aspect ratio |
| [engine-api.md](references/engine-api.md) | Config, scene APIs, shot schema, visual and camera libraries |
| [cinematic-camera.md](references/cinematic-camera.md) | World-space camera plans, targets, composition, deterministic movement and camera QC |
| [adaptive-camera.md](references/adaptive-camera.md) | Structured approved intent, actual target tracks, caption safe area and matched joins |
| [procedural-visual-builder.md](references/procedural-visual-builder.md) | Assemble original sets and use the shared depth/occlusion rule |
| [unified-director.md](references/unified-director.md) | Optional approved-beat compiler and unified camera, acting and procedural-set workflow |
| [facial-acting.md](references/facial-acting.md) | Optional expression tracks on the same character rig |
| [character-acting.md](references/character-acting.md) | Grounded walking, seat alignment and continuous hand/prop contact |
| [visual-motion-api.md](references/visual-motion-api.md) | IK, moving props, tracking badges and shadows |
| [spatial-2d-continuity.md](references/spatial-2d-continuity.md) | Connected spaces, windows, depth and spatial validation |
| [visual-library-gaps.md](references/visual-library-gaps.md) | Missing assets and fallback reporting |
| [sound-design.md](references/sound-design.md) | Music, SFX, ambience and action timing |
| [render-qc.md](references/render-qc.md) | Mandatory voice/render/media gates and visual/audio QC |

## Command routing

`/new-video`: intake or storyboard. `/video-styles`: style. `/video-sound`: sound. `/render-video`: active batch, preview or final. If the manager reports a different stage, state what needs work or approval. No command is an alternative path around the manager.


For new native acting, follow [Advanced Character Acting](references/advanced-character-acting.md): opt into the structured Acting V2 contract, validate contacts and collisions and review actual motion before approval.


For new kinetic captions, follow [Kinetic Typography](references/kinetic-typography.md): author timed semantic emphasis, optional word palette and independent reading/entrance directions; reserve actual subject-safe framing and inspect the rendered overlays before approval.


For new audio-synchronized native productions, follow [Audio-Visual Synchronization](references/audio-visual-sync.md). Review actual batch event evidence before mixing; use only the approved master for preview and delivery.


For structured native projects see [Unified Technical Quality](references/unified-quality.md): all-frame evidence, independent audio measurement and approved-master comparison are mandatory before technical approval. Artistic review remains required.

## Experimental reusable transport and architecture

On the v0.7.0 preview branch only, use the [transport asset registry](references/transport-assets.md) when appropriate. The native scene artist chooses the asset and declares its requiredVisuals ID; no example is a mandatory scene template.

### Experimental layout discipline (preview branch)

For new multi-object scenes use [Scene Layout & Layering](references/scene-layout.md), declare shot.layout.version=1, register occupied elements with support, bounds and depth, preflight the complete timeline, and reject accidental overlaps before rendering. Do not silently bypass a failed layout or automatically shift elements frame by frame.

### Experimental adaptive composition (preview branch)

When a multi-object shot must adapt to aspect and narrative priorities, use [Adaptive Scene Composition](references/adaptive-composition.md). Supply scene-specific legal placement alternatives, size ranges, deterministic motion and safe margins. Solve once per shot/aspect and draw via the validated composition; do not bypass an infeasible result.

### Experimental interaction

Use [asset interaction](references/asset-interaction.md) for explicit handle, seat and cabin contact constraints.

### Experimental intelligent asset selection

Use [semantic asset selection](references/intelligent-asset-selection.md) for reviewed visual intent, capability checks, explicit missing/ambiguous asset reports and native transport asset paint receipts.

### Experimental expanded native asset library

Use [expanded assets](references/expanded-assets.md) to select and stage the M006 medical, transport, architectural and interior assets, with explicit supports and real native paint receipts.
