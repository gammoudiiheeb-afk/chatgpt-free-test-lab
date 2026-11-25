---
name: make-2d-video
description: >
  Produce narrated, code-rendered aiTrends cinematic stick-figure videos from a voiceover and optional script. Use for complete 2D or layered 2.5D videos, scene planning, style selection, staged animation, previews, music and SFX, Arabic or multilingual narration, and guarded MP4 delivery in 16:9 or 9:16. This is the authoritative workflow; stage commands delegate to it.
---

# aiTrends 2D Studio — master workflow

Use this release's bundled `kit/`, installed into a writable `aitrends-2d-studio/` workspace. Draw in Canvas 2D/2.5D, capture with Chromium, encode with FFmpeg; retain legacy Three.js compatibility. Do not use image/video generation models or modify managed engine code during ordinary production.

## Operating contract

- Work on one selected project. Follow the persistent Production Manager in [production-manager.md](references/production-manager.md). It is the source of truth for the current stage, approved artifacts, batch order and revisions. Always run `status` before resuming; do not infer approvals from chat history or filenames.
- `begin` the active stage, do its work, `submit` and show the saved review files. Stop. Obtain the user's explicit approval of that exact review before calling `approve --token <current-token>`. Never approve on the user's behalf, infer approval from silence, preapprove later stages, or edit state, receipts, tests or internal commands to bypass a failure. A technical PASS is not artistic approval.
- Preserve narration and deterministic rendering. Follow [render-qc.md](references/render-qc.md). If source changes invalidate an approval, return to the reported active stage. An old MP4 is not a current delivery. Keep user projects and review history.
- Use visual and audio tools that fit the actual story. Reuse library components and report genuine gaps; don't force fixed places, camera movement or unnecessary effects.

- Keep technical explanations and debug overlays out of production picture exports. Report diagnostics separately.

## Reference index (load only as needed)

| Reference | Authority |
|---|---|
| [install.md](references/install.md) | Installation, upgrades, Version Guard, dependencies and self-test |
| [production-manager.md](references/production-manager.md) | Enforced workflow, commands, file scopes, recovery and approvals |
| [story-breakdown.md](references/story-breakdown.md) | Script alignment, Arabic/RTL, timeline and storyboard |
| [style-bible.md](references/style-bible.md) | Visual identity, framing, colour, acting, aspect ratio |
| [engine-api.md](references/engine-api.md) | Config, scene APIs, shot schema, visual and camera libraries |
| [cinematic-camera.md](references/cinematic-camera.md) | World-space camera plans, targets, composition, deterministic movement and camera QC |
| [procedural-visual-builder.md](references/procedural-visual-builder.md) | Assemble original sets and use the shared depth/occlusion rule |
| [unified-director.md](references/unified-director.md) | Optional approved-beat compiler and unified camera, acting and procedural-set workflow |
| [facial-acting.md](references/facial-acting.md) | Optional expression tracks on the same character rig |
| [character-acting.md](references/character-acting.md) | Grounded walking, seat alignment and continuous hand/prop contact |
| [visual-motion-api.md](references/visual-motion-api.md) | IK, moving props, tracking badges and shadows |
| [spatial-2d-continuity.md](references/spatial-2d-continuity.md) | Connected spaces, windows, depth and spatial validation |
| [visual-library-gaps.md](references/visual-library-gaps.md) | Missing assets and fallback reporting |
| [sound-design.md](references/sound-design.md) | Music, SFX, ambience and action timing |
| [render-qc.md](references/render-qc.md) | Mandatory voice/render/media gates and visual/audio QC |

## 1. Install / verify and create intake

Use [install.md](references/install.md) with the newly supplied kit, not a cached installation. Require current Version Guard PASS, doctor and actual browser self-test. Block production if dependencies or self-test fail. Collect only missing inputs: voiceover (required), optional script, title, aspect, resolution, fps, captions, language, music and SFX preferences. Propose defaults: 16:9, 1080p, 24 fps, captions off (on for 9:16), generated music/SFX, `dusk`, language auto-detected, eight shots per batch (adjust to story complexity before creation).

From the verified studio, run `python tools/new_project.py --name <slug> --voice "<path>" --aspect 16:9 --resolution 1080p --title "<title>" --batch-size 8` with optional `--script`, `--lang`, `--fps`, `--captions`. New projects get state automatically. For a legacy project with no state, use `init` in the manager reference; never recreate the project or overwrite voice. Set chosen config options. Begin `intake`, submit, show settings and input details, stop for approval. Style and sound choices are separately approved later.

## 2. Storyboard

After intake approval, begin `storyboard`. Read [story-breakdown.md](references/story-breakdown.md), [style-bible.md](references/style-bible.md), and [engine-api.md](references/engine-api.md). Build the timing data from the original narration, `story/bible.md`, `scenes/cast.js`, and contiguous `story/shots.json`. Plan space continuity before approval. For supported actions, optionally use the [Unified Director](references/unified-director.md) plan, keeping shot timing and approval with the Production Manager. Mark new world-space V2 shots with `"camera":{"version":2}`; use [cinematic-camera.md](references/cinematic-camera.md) for their geometry and framing. Submit, show the saved plan and stop. Its approval creates the ordered batch plan using the configured batch size. No batch order or timestamps may be silently changed.

## 3. Visual style

Begin `style`. Create representative shot samples with the intended character design and setting. Use `node render.mjs --project projects/<slug> --styles dusk,midnight,golden,neon,storybook --at <t1>,<t2>,<t3> --scale 0.5` or `--stills <t1>,<t2>,<t3> --scale 0.5` for the selected style. Set the desired `config.json` style **before** generating the review; regenerate after any selection/config change. Use optional `style/identity.md` for approved art direction. Show the saved visual samples, submit and stop for approval. Avoid persistent prototype shot registrations conflicting with production; place production-ready code in its assigned batch or remove temporary prototype code before batch one. Do not change managed styles during production.

## 4. Produce one batch at a time

Begin the current `batch-NNN` only. Use its exact `shots`, `start`, `end`, `source_dir` from the manager. Put its shot modules and batch-owned assets in `scenes/batches/batch-NNN/`. Put reusable code in `scenes/cast.js`, `scenes/sets/` or project shared assets; stabilize shared components early, because shared edits require review of dependent batches. Never write later batch shot code just to advance faster. Use `registerShot()` with deterministic time/seed and consistent cast, motivated framing, depth, continuity, and relevant sound-action metadata. Read API references as needed.

Run `node render.mjs --project projects/<slug> --batch-preview`. The renderer derives range from the active batch, uses half resolution, checks all its registered shots, renders the actual motion and samples visual quality. Missing future shots are not accepted in the current batch. Watch the saved MP4 and inspect QC; fix any problem. Submit, show the exact saved review and stop. Repeat only after approval; each batch is its own stage.

## 5. Sound design

Begin `sound` only after all batches are approved. Read [sound-design.md](references/sound-design.md). Use actual action times, contiguous music moods, compatible cues and ambience. Put custom sound files under project `audio/`; configure music/SFX in `config.json` and sound metadata in `story/shots.json`. Run `python audio/mix.py --project projects/<slug> --audio-only`. Listen to the master, inspect separate gap/timing reports and original voice coverage. Submit and stop for approval. Final mux uses the exact approved master copy, not a regenerated score. Changes to visual dependencies can return to an earlier stage.

## 6. Complete preview and final authorization

Begin `preview`. Run `node render.mjs --project projects/<slug> --review-preview` to produce the full half-resolution A/V review with the approved audio master. Optional `--qc-only` or `--sheet --scale 0.5` diagnostics do not satisfy submission. Watch the complete review and inspect all reports, resolve critical errors, disclose REVIEW/NOT_TESTED limits. Submit and show the saved full preview. Stop; its explicit approval authorizes final rendering and mux, not a claim of perfect art.

## 7. Final render and delivery

Begin `final` only after full preview approval. Run `node render.mjs --project projects/<slug>` without preview overrides, then `python audio/mix.py --project projects/<slug>` with no output/audio overrides. Require current render receipt and delivery safety PASS, manager `DELIVERED`, matching media SHA-256 and actual final playback. Deliver current MP4 and applicable separate reports; if playback not verified, report that limitation. If blocked, report the actual error and resume the required stage; never deliver a stale or preview MP4 as final.

## Stage command routing

`/new-video` routes to intake/storyboard; `/video-styles` to style; `/render-video` to batches or preview/final; `/video-sound` to sound. Always obey the manager's actual stage. If another stage is active, stop and report what approval/work is required; no alternate route bypasses the gates.
