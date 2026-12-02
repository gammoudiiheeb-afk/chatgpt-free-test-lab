# Experimental transport and architecture library (v0.7.0 preview)

This development branch extends the accepted v0.6.0 Canvas 2D/2.5D engine, not the released package. Original procedural vector drawings based on the previously reviewed concept sheet; no external sprites, licenses or 3D runtime dependencies.

- Aircraft: airliner, business-jet, prop-plane.
- Road vehicles: sedan, van, city-bus.
- Architecture: apartment, office, terminal, control-tower.

Use import {assetCatalog, createAsset, drawAsset, assetAnchor} from '/engine/transport-assets.js' in a scene. Example:
```js
const car=createAsset('sedan',{x:400+t*150,y:820,scale:1.2,travel:t*150,color:'#518b9f'});
drawAsset(g,car);
const frontWheel=assetAnchor(car,'frontWheel');
```
Coordinates are world-space logical units; road vehicles and buildings use ground origin, aircraft use fuselage origin. Aircraft gear=1 extends the wheels, gear=0 retracts them. Travel is physical signed world displacement along the authored driving direction and controls wheel rotation; facing mirrors the vector geometry. Rotation is radians; propeller phase is analytic time * RPM. These are authored visual approximations, not aeronautical or vehicle physics. The artist composes depth via cameraLayer. Do not claim general collision simulation, arbitrary viewpoints, an imported asset database, or automatic prompt-to-scene generation. Storyboard requiredVisuals can declare {type:'asset',name:'airliner'}; unknown IDs are reported, not replaced silently.

The 18-second landscape preview is a bundled diagnostic, not an approved production delivery; the production manager still requires all normal approvals for real projects. Keep v0.6.0 metadata in this experimental branch only until a release is explicitly approved. No installation over a production workspace.

For placement of multiple assets, use the [scene layout engine](scene-layout.md). Its rules are generic, not specific to city and airport examples.
