# 2D/2.5D spatial continuity

Use when a character stays in one place across shots or travels between connected spaces. Never change architectural geometry in the same uncut shot merely to fit a new action. Door, window, bed and wall anchors must come from a stable map.

## Shared window / depth drawing

- For all **new or modified 2D scenes**, call `drawClippedWindow(g,x,y,w,h,M,{city:true,seed})` from `engine/location-library.js` instead of directly drawing skyline over the wall. The function uses Canvas `g.save()` → rectangular `g.clip()` → exterior draw → `g.restore()` → frame. Never render external buildings after restoring the clip. Existing independent legacy custom sets must be migrated to the helper; no renderer can automatically clip arbitrary third-party drawing code to an undeclared window.
- Reuse `drawLocation(g,id,{pass:'back'})` then draw the actor then `drawLocation(g,id,{pass:'front'})`; the reusable indoor sets include shared plane separation and furniture grounding. Additional bespoke interiors can use `drawRoomDepth`, `furnitureContactShadow`, `furnitureEdge` from `engine/scene-depth.js`. Furniture must retain material contrast at both near and far depths.
- Verify city pixels exist only inside the window opening, including after camera pan/zoom.

## Connected world flow

1. Create `story/space-map.json` describing `rooms` with unique IDs, reusable `location` IDs, stable `setPieces` and adjacency `connections`. Do not invent a door in a later shot.
2. Declare `shots[].space` with `room`, optionally `layoutId`, fixed `setPieces` and `roomChanges` to adjacent rooms. Use `in.type='cut'` for an intentional edit, or `space.transition='follow'|'pan'|'doorway'|'walk'` with a physical connection for continuous travel. A non-cut room change MUST be connected.
3. Use `createSpaceMap` *once*, `drawConnectedSpace` for persistent backgrounds, `drawWorldActors` for actors in shared world coordinates, and `followWorldCamera` for the camera. The example `examples/connected-home/scenes/demo.js` demonstrates the pass order. Camera motion must be continuous at boundaries.
4. Before rendering, run `node tools/continuity_report.mjs --project projects/<slug>`; `render.mjs` also validates automatically when a space map is present. Invalid continuity writes a separate report and stops rendering, instead of hiding the error in the video.
5. Open contact sheets and inspect actual movement; the preflight detects declarative conflicts but **cannot guarantee** spatial continuity in arbitrary custom JavaScript.

## Invariant examples

- Good: person stands, then camera tracks to the established door at x=...; the same fixed door is revealed by the pan.
- Good: a deliberate cut to a new side of the same room, with the door and bed in consistent positions relative to world layout.
- Bad: `bedroom` remains on screen but new `door` appears in the middle of a shot without the camera revealing it.
- Bad: bedroom changes directly to kitchen with `follow`, yet there is no connecting doorway or hallway.

Do not draw any validation notices, geometry markers or missing-asset reports on the video. Reports belong in `out/*.md` and `out/*.json` next to the MP4.
