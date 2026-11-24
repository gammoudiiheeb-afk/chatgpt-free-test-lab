# Procedural Visual Builder

Use `/engine/procedural-set.js` to compose an original world from a declarative layout, instead of asking for a named preset or redrawing the set for each shot. `compileSet({world:{x,y,w,h},floor,light,materials,objects})` rejects duplicate identities, out-of-world objects, bad bounds and unknown assets; `assetRegistry()` enumerates reusable kinds. The current registry includes panels, windows, surfaces, seats, vessels and doors. Set a palette using six-digit hex values and define each object's rectangle, material and optional shadow. A window clips its sky and scenery to the glass.

- Author consistent world coordinates and keep the same compiled set across shots. Wrap `drawSet` with Camera V2 `cameraLayer`; camera movement must not respawn objects.
- **Occlusion is a shared engine rule.** In the same layer, items with lower depth draw first. Higher depth draws in front; the opaque silhouette covers only overlapping pixels. Background layers are separate. For a resting prop on furniture, assign the furniture's world depth; it is not the prop's screen height. Actors provide their own position/depth; wrist-attached props use the same identity with a new position and depth. Do not use manual hide/show toggles to fake overlap.
- `setAnchor(set,id,name,state)` gives world interaction points such as seat support, prop grip and the moving door handle. Use these points with the acting engine. `blockedPath(set,from,to,y,state)` reports simple traversable-line obstacles; it is not a physics or route solver.
- `drawSet(g,set,{state,actors,moved})` accepts author-supplied frame state, moving instances and actor painters. Use an ordering depth consistent with your scene. One pass does not infer depth from images or automatically rewrite old custom shots. Split mutually interleaved scenery into independently ordered parts.
- Scene and camera notes belong in the separate report; do not paint technical labels into the footage.

Example: `examples/builder-v1` composes a seed archive. The portrait variant uses the exact same world and poses. This is a configurable 2D/2.5D kit, not a prompt-to-scene model.
