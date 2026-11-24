# Cinematic Camera V2 demonstration

An 18-second silent technical demonstration using one persistent world and the original stick-figure rig. Camera and actor motion are independent deterministic functions of local time. All grounded geometry uses depth 1, distant decoration uses depth 0.35, and the labels are drawn in screen space.

| Time | Shot | What to inspect |
|---|---|---|
| 0–3 s | Pan | The declared figure remains fully framed in either aspect; fixed landmarks reveal the camera's movement. |
| 3–7 s | Follow | The figure advances in the world; the camera leaves space ahead. |
| 7–10 s | Two subjects | Both full-body target boxes stay in the safe area when feasible. |
| 10–14 s | Reveal | Begin on the complete pair and reveal the existing beacon; finish at the next dolly's exact starting pose. Intentional target entry uses `fit:false`. |
| 14–18 s | Dolly | A smooth move ends on the beacon's declared core detail. |

## Run from the installed kit

Require Version Guard PASS and the dependencies described in the main installation reference. This known bundled example supports diagnostic rendering without a production state:

```sh
node render.mjs --project examples/camera-v2 --stills 1.5,5,8.5,12,16 --scale 0.35
node render.mjs --project examples/camera-v2 --from 0 --to 18 --scale 0.5 --workers 1
```

These outputs are diagnostic previews, not approval evidence or final deliveries. A real narrated project follows every Production Manager stage.

## Portrait check

Create a new 9:16 project through the standard intake workflow and adapt this scene's world and plans under that project's assigned batch. The camera's aspect adaptation requires no changed world coordinates or target paths. Keep the same declared target regions, reserve enough space for the chosen overlays, and inspect the actual portrait preview before approval. Do not edit the managed bundled example or regenerate the installed release manifest to test another aspect ratio.

## Source

- `config.json`: silent landscape diagnostic settings.
- `story/shots.json`: five contiguous shot intervals, total 18 seconds.
- `scenes/demo.js`: persistent world, target tracks, camera plans and original rig drawing.

The mechanism and complete API are documented once in `references/cinematic-camera.md` relative to the main `make-2d-video` skill directory.
