# Connected Home — persistent 2D/2.5D geography (v0.3.2)

Three rooms in one immutable space-map: bedroom -> hallway -> kitchen.
The actor moves through world coordinates and the camera follows. The doorway
has existed in the world since the first frame; it only enters the camera view
through motion. Interior details/window views are clipped to the correct bounds.

```bash
node tools/continuity_report.mjs --project examples/connected-home
node render.mjs --project examples/connected-home --stills 1,3.5,5.7,7.5,10.5 --scale 0.5
node render.mjs --project examples/connected-home --from 0 --to 12 --scale 0.5 --workers 1
```

- `story/space-map.json`: immutable room IDs, layouts, fixed props, connections.
- `story/shots.json`: continuity declarations + transitions; validated BEFORE render.
- `scenes/demo.js`: actual camera-follow movement through the same world.

This demonstrates a reproducible technique, not a finished polished movie.
A cut between rooms is allowed when intentional. No debug warnings appear on video.
