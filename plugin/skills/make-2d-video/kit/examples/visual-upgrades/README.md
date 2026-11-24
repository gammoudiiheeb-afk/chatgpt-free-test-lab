# Optional visual-upgrades demo (16 seconds, no audio)

A reusable production example. This adds no changes to the original `reaction-time` example or to the default render behavior.

Shot order: `city-street` walking parallax; `house-exterior` door opening; `kitchen` drink cup with natural down-oriented elbow; `living-room` conversation; data-driven blueprint.

From the kit folder, render with the ORIGINAL renderer:

```bash
node render.mjs --project examples/visual-upgrades --sheet --scale 0.35
node render.mjs --project examples/visual-upgrades --from 6 --to 9.5 --scale 0.35 --workers 1
node render.mjs --project examples/visual-upgrades --scale 0.35 --workers 1
```

Supply your own authorized voiceover and timing in a real project. The above is intentionally silent so no voice dependencies, files or behavior are modified.

The `data/blueprint.json` demonstrates blueprint content; shot demo05 supplies the same data inline to keep its import and boot logic uncomplicated. Use `fetch` in your real shot when you want a JSON file to be the sole source.

For a **before/after side-by-side still comparison** powered by the actual Canvas engine, run from the `kit/` directory:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000/examples/visual-upgrades/preview.html` in Chrome. It compares a generic baseline with four reusable detailed environments and a data-driven blueprint. It is not an exact before/after rendering of the original `reaction-time` film; original café and lab scenes are still available separately.

## v0.3.1 — character rollback

The earlier experimental `drawFigureDetailed` decorated elbows and wrists with solid discs that looked like exposed rig markers. It now intentionally delegates to the original renderer, so doctor hands and cup poses use the original clean figure. The scene library and Blueprint examples are unchanged.
