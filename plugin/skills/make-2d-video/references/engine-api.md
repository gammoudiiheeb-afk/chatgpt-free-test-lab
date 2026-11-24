# Engine reference

## Folder layout
```
aitrends-2d-studio/
  render.mjs  player.html  package.json
  engine/   core.js styles.js rig2d.js fx2d.js ui2d.js three-kit.js player.js
  tools/    doctor.py verify_kit.py new_project.py transcribe.py parse_script.py beats.py common.py
  audio/    dsp.py sfx.py music.py mix.py
  examples/reaction-time/   (reference project: scenes + story)
  projects/<slug>/
     config.json   input/ (voiceover, script, music)   timeline/ (words, sentences, beats)
     story/shots.json  story/bible.md   scenes/cast.js  scenes/sets/*.js  scenes/shots/*.js
     build/ (sheets, stills, styles, parts, music.wav, mix.wav, video_silent.mp4)   out/<title>.mp4
```
Every `.js` under `scenes/` is loaded automatically (files starting with `_` are skipped). Import the engine with absolute paths (`'/engine/core.js'`) and project files relatively (`'../cast.js'`).

## config.json
`{ title, aspect: "16:9"|"9:16", resolution: "720p"|"1080p"|"1440p"|"2160p", fps: 24, style: "dusk", voiceover, script, duration, captions: bool, captionStyle?: {y,size,max}, bars: null|"wide"|"scope"|"none"|number, fadeIn: 0.5, fadeOut: 0.8, music: {enabled, gainDb, file?, seed?, key?}, sfx: {enabled, gainDb}, loudness: -14 }`

## story/shots.json
```json
{ "title": "…", "duration": 312.4,
  "shots": [ { "id": "s001", "start": 0, "end": 3.4, "line": "spoken words", "scene": "what we see", "set": "cafe",
               "bars": null, "in": {"type": "cut|fade|dip|dipWhite|flash|whip|zoom", "dur": 0.4, "dir": 1},
               "sfx": [{"at": 0.4, "name": "buzz", "gain": -10}], "amb": {"name": "murmur", "gain": -26},
               "params": {}, "vignette": true, "captions": true, "notes": "" } ],
  "music": [ {"start": 0, "end": 42, "mood": "mystery", "intensity": 0.4} ],
  "sfx": [ {"t": 120.5, "name": "impact", "gain": -6} ] }
```

## Shot modules

For new world-space shots, use the complete [Camera V2 example](cinematic-camera.md#create-a-shot). The examples below document existing core/Three.js APIs for compatibility.
```js
import { E, V, registerShot, mood, layer, blurLayer, veil, ease, prog, key, wordTime, talkAmount } from '/engine/core.js';
import { drawFigure, POSES, posesAt, breathe, walkPose, bigFace, headPos } from '/engine/rig2d.js';
import * as FX from '/engine/fx2d.js';  import * as UI from '/engine/ui2d.js';
import { lab } from '../sets/lab.js';  import { MAX, DOC } from '../cast.js';

registerShot('s013', { draw(g, t, info) {            // 2D: g = canvas ctx in logical units, t = seconds into the shot
  const cam = { z: 1 + 0.06 * ease.inOut(t / info.dur), x: -30 };
  const { GY, M } = lab(g, t, cam);
  layer(g, cam, 1, g => drawFigure(g, { x: E.W/2 - 40, y: GY, s: 1.4, facing: -1, outfit: DOC,
        pose: breathe(posesAt(t, [[0, 'stand'], [0.4, 'point']]), t), expr: 'smile', rim: { color: M.rim, dir: [0, -1] } }));
  FX.dust(g, t);
}});
registerShot('s008', { kind: '3d',                   // 3D: init once (T = three-kit), draw per frame, optional 2D overlay
  init(T, info) { const st = T.stage({ mood: 'golden' }); /* build */ return { stage: st }; },
  draw(s, t, info, T) { T.orbit(s.stage.camera, t, { target: [0, 1, 0], radius: 6, height: 2.5, from: -0.8, to: 0.3, dur: info.dur }); },
  overlay(g, t, info, s) { /* 2D graphics on top, logical units */ } });
```
`info = { dur, globalT, p, line, shot, ...shot.params }`. A shot exception is recorded separately and blocks a full render under the delivery contract in `render-qc.md`.

## Core, rig, FX and UI API (logical units: 16:9 → 1920×1080, 9:16 → 1080×1920)
- **core.js:** `E` (W, H, PX, fps, vertical, cfg, words, shots), `V(h, v)`, `clamp lerp prog ease{linear,in,out,inOut,sine,outBack,outElastic} key(t, [[t,v],…], ease) mixVal rng(seed) noise(x, seed) shake(t, amp, freq, seed) talkAmount(globalT, from, to) wordTime(word, afterGlobalT)`, colour `rgb css mix alpha shade`, `mood(name) S() setStyle`, draw `rr seg poly circle ring linGrad radGrad glow fillRect backdrop veil text measure FONTS`, camera `layer(g, cam, depth, fn) blurLayer(g, amount, fn, cam?, depth?)`, `registerShot getShot`.
- **rig2d.js:** `drawFigure(g, {x, y, s, facing, pose, rot, outfit, expr, talk, blink, look:[x,y], rim:{color, dir, w}, dim, alpha, prop, shadow, trail})`. Poses: `POSES.{stand, relaxed, talk, explain, point, pointUp, wave, cheer, handsOnHead, crossArms, think, shrug, holdFront, phone, reach, sad, facepalm, ready, crouch, sit, sitBack, kneel, lie(+rot), dive(+rot), kick, jump, fall}`, plus `posesAt, blendPose, breathe, walkPose(phase, {run})`, `face(g, x, y, r, {expr, talk, blink, look, front})`, `bigFace(g, cx, cy, r, {outfit, expr, talk, blink, look, rimColor, rimSide, tilt})`, `headPos(o) → [x, y, r]`, `soccerBall(g, x, y, r, rot)`. Props: `phone, ball, paper, cup, paddle, pointer, tablet, flashlight`. Outfit: `top: hoodie|labcoat|trench|jersey|tshirt|suit|dress|tracksuit|none, color, color2, legs, head: cap|capBack|beanie|fedora|headband|visor|hood|ponytail|bun|curly|spiky|none, headColor, face: glasses|sunglasses, gloves, number, kid`. Custom poses are plain objects with the 11 points; edit a copy (`{...POSES.sit, hF:[34,-188]}`).
- **fx2d.js:** `rain drops dust snow stars fog sun moon godRays lightCone pool lensStreak sparkle lightning speedLines rings skyline hills clouds tree pine lampPost windowFrame facade door chair stool counter screen bed clock floorLines crowd`.
- **ui2d.js:** `titleCard bigLine badge readout callout dimension dataCard compareBars meter blueprint bpStroke lineFigure bubble endScreen captions`.

## three-kit.js (passed as `T` to `init`/`draw`)
`T.stage({mood, fov, fog:[near, far], sky, keyPos, keyIntensity, ambient, bloom})` → `{scene, camera, composer, sun, add(...objs), render(), dispose()}`. Builders: `box cyl cone sphere plane ground(w, d, color, tex) planks tiles windowPane(w, h, {glowColor, cols, rows, power, interior}) shaft(w, len, color, opacity) building(w, h, d, {color, win, lit}) tree3D pine3D crowd3D({rows, perRow, width, step, rise, colors}) figure3D(outfit, {rim, pose, s}) → .setPose(pose)`, `mat basic canvasTex`, and cameras `orbit(camera, t, {target, radius, height, from, to, dur})` and `dolly(camera, t, [[t, {pos, look, fov}], …])`. Units are metres, a figure is ~1.7 m and faces +x. 3D shots get the same grade, bars and grain automatically. Keep exposure moody: let windows and lamps be the brightest things, and keep the floor dark.


## Targeted motion helpers
See `visual-motion-api.md` for `engine/visual-dna.js`: `reachArm`, `rigWorldPoint`, `projectPoint`, `drawHeadBadge`, `fallingObjectAt`, and `drawLongGroundShadow`. They are imported only by shots that explicitly need them. The original API and all defaults remain unchanged.


## Reusable production library

**Locations are NOT colour styles.** `engine/location-library.js` exposes `LOCATION_IDS`, `resolveLocation(description,fallback)` and `drawLocation(g, locationId, {pass:'back'|'front'|'all', camera, moodName, time, seed, doorOpen, foregroundFurniture})`. Supported locations: city-street, city-crossing, house-exterior, front-door, hallway, kitchen, dining-room, living-room, bedroom, cafe, classroom, office, lab, park, grocery, rooftop. When placing a person **between** background and foreground props, draw `pass:'back'`, then `layer(g,cam,1,g=>drawFigure(...))`, then `pass:'front'`. The original 3D capability is retained for backward compatibility but is not extended; use these Canvas layers for new 2D/2.5D scenes.

For precise cup pickup and drinking, use `reachArmNatural(pose,target,{side:'F',upper:61,lower:58,elbow:'down'})` or `armAt(pose,t,[[0,[x0,y0]],[1,[x1,y1]],...],{elbow:'down',upper,lower})` in `engine/visual-dna.js`. Rig-local positive y is down; this selects the lower IK elbow branch by design, even for a figure mirrored by `facing:-1`. `elbow:'up'` is deliberate overhead action; `elbow:'near'` chooses whichever branch is closest to an authored elbow; original `reachArm` is unmodified. A grip must use the `drawFigure` or `drawFigureDetailed` prop attachment (e.g. `{type:'cup'}`); never float the cup separately while held. Do not assume every possible arm shape is anatomically feasible with the authored L1/L2 lengths.

`engine/character-plus.js` keeps `drawFigureDetailed(g,figure)` as a compatibility wrapper around original `drawFigure`, **without** added elbow, hand, ankle or other joint markers; the original clean design is preserved. `engine/atmosphere-plus.js` exports `addAtmosphere(g,t,{type:'dust'|'rain'|'snow',moodName,density,haze,light,radius})`.

`engine/blueprint-kit.js` exports `drawBlueprint(g, {kind:'flow'|'steps'|'bars'|'line',title,subtitle,nodes:[{label,value}],items:[{label,value}],unit,footer})`. It layouts 2D graphics automatically from **provided structured data**. An agent may derive data from the supplied narration or prompt, but the engine itself does not verify numerical correctness or semantically understand raw speech. This is not an AI image generator.

See `../kit/examples/visual-upgrades/README.md` for a working five-shot production demo, silent renderer commands, and a browser preview gallery. All assets are code-rendered; original `reaction-time` remains unchanged.

## Visual library gap feedback after each render (2D/2.5D only)
Use the `engine/asset-gaps.js` collector in new shots and the `requiredVisuals` storyboard field. The existing `render.mjs` writes two reports beside the rendered video: `build/missing_visual_assets.json` and `build/missing_visual_assets.md`. Missing named locations, styles, blueprint formats and shot implementations are recorded; additional custom props and gestures must be declared explicitly. See `visual-library-gaps.md` for examples and how to avoid claiming complete automatic recognition. No generated 3D sets were added.

## Reusable 2D windows, depth and connected rooms

Read `spatial-2d-continuity.md` for examples, required room-map structure, window clipping and storyboard preflight.

`engine/location-library.js`: `drawClippedWindow(g,x,y,w,h,mood,{city:true,seed})`.
`engine/scene-depth.js`: `drawRoomDepth`, `furnitureContactShadow`, `furnitureEdge`.
`engine/spatial-continuity.js`: `createSpaceMap`, `drawConnectedSpace`, `drawWorldActors`, `followWorldCamera`, `auditSpatialContinuity`, `roomAtX`, `connected`.
`tools/continuity_report.mjs`: validates declarations from `story/space-map.json` and writes separate continuity reports. **Only** projects with the map opt into strict continuity validation; legacy scene code is untouched.
`examples/connected-home/`: three connected 2D rooms demonstrated with a fixed world map and continuous camera-follow. No new 3D work.

## Cinematic Camera V2

Use [cinematic-camera.md](cinematic-camera.md) as the single camera API and authoring reference. `engine/camera-v2.js` exports `createCameraPlan`, `sampleCamera`, `cameraLayer`, `worldToScreen`, `screenToWorld`, `CAMERA_MODES` and `CAMERA_LENSES`. `engine/cinematic-stage.js` re-exports the functions and provides `cameraView(g,{plan,t},draw)` plus `scenery(...,{world})` for reusable templates.

Declare `"camera":{"version":2}` on V2 storyboard shots. The renderer requires applied main-camera evidence and rejects geometric errors or incomplete required motion coverage. Use the original fixed-stage `cameraView(g,{lens,x,y,t},draw)` only for existing scenes that depend on it; its transform remains compatible. `examples/camera-v2/` demonstrates the new world-space API; `examples/strength-native/` remains a legacy example.
