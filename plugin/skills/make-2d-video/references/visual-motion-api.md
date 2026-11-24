# Targeted motion and visual helpers

Use these implemented helpers whenever the story requires the behavior; otherwise reuse the existing rig, camera, depth and FX APIs. Preserve the clean character silhouette and existing scene semantics. They do not constitute a general physics or acting system.

## Import

Inside a normal 2D shot:

```js
import { E, layer, key, circle, ease } from '/engine/core.js';
import { drawFigure, POSES, walkPose } from '/engine/rig2d.js';
import { reachArm, fallingObjectAt, drawHeadBadge,
         drawLongGroundShadow } from '/engine/visual-dna.js';
```

### 1. Local target / IK

```js
const reach = reachArm(POSES.stand, [58, -157], { side: 'F', bend: -1 });
const pose = key(t, [[0, POSES.stand], [0.5, reach]], ease.inOut);
const fig = {x: E.W/2, y: E.H*0.76, s:1.2, pose, outfit: CAST.MAIN, facing:1};
layer(g, cam, 1, g => drawFigure(g, fig));
```

`reachArm` uses **rig-local** target coordinates (same space as `POSES.stand.hF`), preserving the original pose and arm segment lengths. It clamps unreachable targets; it never changes character style.

### 2. Moving prop independent of the figure

```js
const prop = fallingObjectAt(t, { from:[980,310], to:[980,690], start:0.4, duration:0.75 });
layer(g, cam, 1, g => circle(g, prop.x, prop.y, 20, '#ecddb6'));
```

This is a gravity-like animation curve authored for an original prop, **not a measurement of the reference video's physics**. Use standard `core.key` instead for cars or general non-falling prop paths.

### 3. Head-following badge with the existing 2D camera

```js
const fig = {x: 850 + t*40, y: 790, s:1.05, pose:walkPose(t*2*Math.PI), outfit:CAST.MAIN};
// Draw the figure in its depth/camera layer first.
layer(g, cam, 1, g => drawFigure(g, fig));
// Then draw the HUD at screen level; the helper projects the head position.
drawHeadBadge(g, fig, cam, {label:'7', color:'#f3c66f', offsetY:85});
```

The badge follows `rigWorldPoint()` and `projectPoint()`; the walk cycle comes from the plugin's existing `walkPose(phase)` helper.

### 4. Elongated 2D ground shadow

```js
layer(g, cam, 1, g => {
  drawLongGroundShadow(g, {x:850,y:790,angle:0.25,length:200,width:42,opacity:0.32});
  drawFigure(g, fig);
});
```

This is a stylized 2D shaded shape; do **not** claim physically simulated shadows. Existing `drawFigure` still draws its normal contact shadow unless opted out on that specific figure.

## Boundaries and tests

- These functions are opt-in: no imports are injected into existing shots and no defaults change.
- Keep existing `mood()`, `S()`, palettes and the user's cast unchanged. Do not substitute a new stickman or render engine.
- Keep character body, facial system, music, SFX, timing, transitions, rendering pipeline, and project file schema as-is.
- A renderer must not confuse independent prop movement with camera movement; the two are authored separately.
- Re-render a few representative frames and inspect actual PNGs before accepting a visually new shot.
- Run `node tools/test_visual_dna.mjs` from the installed studio kit to validate helpers without Chromium.
- Run `python tools/verify_kit.py` to verify all files in the current release manifest.


## Anatomical reach
For cups, drinks and reaching forward, prefer `reachArmNatural` or `armAt` with `{elbow:'down'}` so the elbow bends toward the floor; use `{elbow:'up'}` only for genuine overhead poses. The original `reachArm` and all original snapshots remain intact. The new arm solver preserves segment length, limits reach and uses smooth targets with the same IK branch across frames. This is 2D geometry, not a verified biomechanics simulation.

## Clean-character regression guard

Do not draw experimental circles at hand and elbow joints. `drawFigureDetailed()` is an alias of original `drawFigure()` now. For ordinary characters, use `drawFigure` directly; for old projects using `drawFigureDetailed`, rendering is backward compatible and uses the original silhouette. All markers are technical coordinates only, never rendered in finished video.

For cup pickup/drinking use `cupDrinkPose(t)` or `reachArmNatural(pose, target, { elbow:'down' })`. Set `prop: {type:'cup', hand:'F'}` on the same figure to attach the cup to the matching hand. For doctor shots, choose a named prop such as `pointer` only when that is what the storyboard calls for; otherwise omit `prop`. Do not insert an unexplained dark circle into the doctor's hand.

Verify: `node tools/test_character_clean.mjs`, `node tools/test_visual_upgrades.mjs`, `node tools/test_visual_dna.mjs`, `node tools/test_visual_gaps.mjs`.
