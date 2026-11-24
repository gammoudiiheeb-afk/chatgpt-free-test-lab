# Reusable visual-library gaps — 2D/2.5D only

## User-facing purpose

Every video should tell its creator what reusable visual components were requested but unavailable in the current library. This makes subsequent library development evidence-led rather than guessing which backgrounds/objects to add. **Never put the note on video frames. Never interrupt a render because the library lacks a named background if an honest fallback exists.** Missing-shot and rendering failures block full delivery under `render-qc.md`; they belong in separate reports and runtime logs.

After **any** `node render.mjs --project projects/<slug> ...`, read:

- `projects/<slug>/out/missing_visual_assets.md` — short Arabic-readable list with requested items, shot IDs, fallbacks and proposed reusable components.
- `projects/<slug>/out/missing_visual_assets.json` — structured entries for deduplication, prioritization, and later development.

Copies of both reports are also kept in `build/`. The `out/` copies sit beside the final MP4 and remain separate files.

An empty report means **nothing was flagged by the implemented checks**, not that every request in natural language was met.

## What is detected automatically?

1. If `drawLocation(g, 'hospital-corridor', {pass:'back'})` names a location other than an exact registered location ID, it uses a feasible fallback and records `location: hospital-corridor` along with that fallback. Available IDs are in `engine/location-library.js` (`LOCATION_IDS`).
2. If `setStyle('unknown-style')` or `mood('unknown-mood')` falls back, record that style/mood request.
3. If `drawBlueprint(g, {kind:'pie',items:[...]})` receives a kind that is not supported, record the missing diagram type and use the existing bars/flow formatter. Supported kinds: `flow`, `bars`, `line`, `steps`.
4. If a storyboard shot has no `registerShot` implementation, record the missing `shot` module. Shot-render failures are also recorded as `render-error` entries, without writing errors on video frames.
5. Explicit storyboard requests in `requiredVisuals` (see below) are checked against known locations, styles, diagram kinds and eight built-in held props. Scenes are free to construct custom assets, but these do not become reusable library assets automatically.

**Limits:** The renderer does NOT parse an entire prompt, semantically understand raw voiceover, or inspect pixels to discover missing objects by itself. Codex must accurately declare any requested custom item it could not find, even when it draws an acceptable one-off approximation.

## Declare a requested component in a storyboard

Add `requiredVisuals` in the relevant shot of `story/shots.json`:

```json
{
  "id": "shot_07",
  "start": 14,
  "end": 17,
  "scene": "A character walks through a crowded hospital corridor",
  "requiredVisuals": [
    {"type": "location", "name": "hospital-corridor", "fallback": "hallway", "reason": "Needs emergency signage, hospital doors and gurneys"},
    {"type": "prop", "name": "stretcher", "available": false, "fallback": "generic furniture", "suggestion": "Add a reusable wheeled stretcher to the 2D prop library"},
    {"type": "prop", "name": "custom-name-tag", "implementedInScene": true, "needsReusableAsset": true, "suggestion": "Promote the shot-only name tag into a reusable 2D asset"}
  ]
}
```

- `type` can be `location`, `style`, `blueprint`, `lighting-mood`, `prop`, or another descriptive 2D type.
- `name` is the exact requested asset. `fallback` is a real, actually used fallback; do not invent one.
- `available:false` means this item was not reusable in the library when this video was made.
- `implementedInScene:true` means Codex drew a one-off scene asset; it prevents a missing warning unless combined with `needsReusableAsset:true`, which requests future reusable-library promotion.
- For novel types (e.g. `gesture` or `particle-effect`), use `available:false` or `needsReusableAsset:true` to record a gap. The engine has no complete registry of free-form 2D ideas.
- Do NOT add 3D objects as the solution; adapt existing layers/occlusion, masks, 2D sprites or procedural Canvas shapes.

## Report a fallback from shot code

If Codex must substitute a generic object, explicitly note the gap in scene code:

```js
import { noteMissingVisual } from '/engine/asset-gaps.js';

noteMissingVisual({
  type:'prop',
  name:'school-bag-on-hooks',
  fallback:'simple dark bag silhouette',
  reason:'No reusable hanging-bag drawing component',
  suggestion:'Create a parametric 2D backpack with adjustable size and palette'
});
```

The player sets the active shot ID and current time before drawing, so the note is associated with the shot automatically. Repeated per-frame notes are deduplicated by type/name/fallback in reports.

## Developer feedback loop

1. Ask Codex to render the video with the available library. It may build scene-specific 2D drawings where needed.
2. Inspect the video for actual visual or physical problems (e.g., elbow bending upward while holding a cup). These are **quality problems**, separate from inventory gaps. Log them in the normal QA notes.
3. Read the generated `missing_visual_assets.md` and `.json`.
4. Prioritize components that are missing across multiple shots/videos (locations, props, animation recipes, lighting). Have the user select which additions are worthwhile.
5. Add those to a reusable Canvas 2D/2.5D library, test, and re-render representative frames. Keep existing assets/voice/audio/legacy scenes unchanged.

For offline self-tests run:

```bash
node tools/test_visual_upgrades.mjs
node tools/test_visual_gaps.mjs
node tools/test_visual_dna.mjs
```
