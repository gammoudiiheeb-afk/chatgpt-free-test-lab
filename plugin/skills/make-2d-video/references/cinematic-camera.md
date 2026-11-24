# Cinematic Camera V2

Use V2 for new world-space 2D shots. Define the set, actors and contact points in one world coordinate system, then let the camera frame declared regions of interest. The camera accepts geometry; it does not recognize people from pixels, build a location, infer emotion, or plan a film independently.

## Contents

- [Create a shot](#create-a-shot)
- [Choose a movement](#choose-a-movement)
- [Targets and composition](#targets-and-composition)
- [Constraints and deterministic motion](#constraints-and-deterministic-motion)
- [Layers and screen overlays](#layers-and-screen-overlays)
- [Quality and approvals](#quality-and-approvals)
- [Existing projects and demonstration](#existing-projects-and-demonstration)

## Create a shot

Create the plan once when the scene module loads. Sample with the shot's local time and logical viewport dimensions, never the output pixel dimensions. Keep the actor's position consistent with its declared target trajectory.

Mark every V2 storyboard shot with `"camera":{"version":2}`. This declaration requires camera evidence from the actual drawing path; constructing or sampling a plan without applying its depth-1 transform does not satisfy the requirement.

```js
import { E, registerShot } from '/engine/core.js';
import { drawFigure, walkPose } from '/engine/rig2d.js';
import { createCameraPlan, cameraView } from '/engine/cinematic-stage.js';

const floor = 820;
const world = { x:-500, y:-500, width:3600, height:1800 };
const box = x => ({ x:x-80, y:470, width:170, height:362 });
const plan = createCameraPlan({
  world, duration:4, mode:'follow', height:650,
  targets:[{ id:'lead', keyframes:[
    { t:0, ...box(450) }, { t:4, ...box(1650) }
  ] }],
  safeArea:{ left:.08, right:.08, top:.12, bottom:.12 },
  composition:{ x:.5, y:.52, lookRoom:.10, facing:1 },
  smoothing:.22, lookAhead:.18
});

registerShot('walk', { draw(g,t) {
  const x=450+1200*Math.min(1,Math.max(0,t/4));
  cameraView(g,{plan,t},worldG=>{
    // Replace with your persistent set; cover the declared world bounds.
    worldG.fillStyle='#3d3360';
    worldG.fillRect(world.x,world.y,world.width,world.height);
    worldG.fillStyle='#3d2c38';
    worldG.fillRect(world.x,floor,world.width,world.y+world.height-floor);
    drawFigure(worldG,{x,y:floor,s:1.35,pose:walkPose(t*5.7),
      outfit:{top:'hoodie',color:'#c0533c'}});
  });
} });
```

The same plan adapts to 16:9 and 9:16. A portrait viewport may need a wider visible world height to contain a group. It does not change where the people, doors or props exist. Use `mood()` and `S()` for production artwork; the plain fills above only make the coordinate example runnable.

## Choose a movement

| Mode | Required input | Behavior |
|---|---|---|
| `locked` | Optional `from:{x,y,height}` or targets | Hold the opening composition throughout the shot. Moving targets can leave it; inspection still reports their visibility. |
| `pan` | `from` and `to` poses | Move between authored centers. Use equal endpoint heights for a pure pan. |
| `dolly` | `from` and `to` poses | Interpolate center and visible height. Use equal centers for a push or pull. This is a 2D framing move, with no simulated optical perspective. |
| `follow` | One or more targets | Track the target group with analytic smoothing and optional look-ahead. |
| `two` | At least two targets | Frame the union of declared targets. The same geometry also supports groups larger than two. |
| `reveal` | `from` and `to` poses | Author a deliberate continuous reveal. Use `fit:false` when a declared landmark is intentionally outside the opening frame. |
| `insert` | One or more detail targets | Frame a chosen detail box, such as a hand, switch or face. Supply that region instead of the entire body. |

All plans require positive finite `world.width`, `world.height` and `duration`. `world.x` and `world.y` default to zero and may be negative. Poses use world-space center coordinates, not top-left coordinates. An explicit `height` is the preferred visible world height, subject to target fitting and bounds. Endpoint pose heights override the plan height for a move.

If height is omitted, lens presets choose a fraction of the declared world's height: `wide` 0.9875, `two` 0.70625, `medium` 0.6125, `close` 0.35 and `insert` 0.21. They are framing presets, not physical focal lengths. For an unusually large world, specify a useful height directly. Optional `minHeight` and `maxHeight` constrain framing, with world containment taking priority if the limits conflict.

## Targets and composition

Declare each required visible region with a unique stable `id` and exactly one geometry source:

```js
{ id:'person', box:{x:600,y:380,width:180,height:400} }
{ id:'moving-person', keyframes:[
  {t:0,x:600,y:380,width:180,height:400},
  {t:2,x:920,y:380,width:180,height:400},
  {t:4,x:980,y:380,width:180,height:400}
] }
```

Keyframes start at `t:0`, increase strictly and lie within the shot duration. Geometry interpolates linearly between keys and holds after the last key. The camera has a separate smoothing function. Match the actor animation to the box path; include the silhouette, clothing and any hand/prop that must remain visible. This implementation does not automatically measure the rig. A tight face box is appropriate for an intentional face close-up; a full-body box is appropriate when the feet must remain visible.

`safeArea` is a set of normalized margins, each measured from that edge. A bottom margin can reserve space for captions, but caption sizes and letterbox bars are not read automatically. Configure enough room for the actual overlays and inspect the result. The margins must leave a positive area.

`composition.x` and `.y` choose the desired group-center anchor as normalized viewport coordinates. Defaults are 0.5 and 0.5. `headroom` adds to the top reserved margin. `lookRoom` moves the anchor away from the looking direction: `facing:1` reserves space to the right, `facing:-1` to the left, and `facing:0` disables that offset. The resulting anchor must remain inside the safe area. Headroom is a geometric allowance, not face detection.

## Constraints and deterministic motion

The solver prioritizes a finite valid transform and keeping the depth-1 viewport inside the declared world. With the default `fit:true`, it then seeks full target visibility and safe margins before preserving the exact requested composition. A subject near a world edge can therefore push the camera away from thirds. A group too wide for the world or `maxHeight` may remain clipped; the solver reports that conflict explicitly.

Use `fit:false` only for an intentional crop or reveal. It retains authored framing while still reporting visible/cropped regions. It does not fix inaccurate world bounds or make missing artwork acceptable. Enlarge the drawn world, choose a different composition, or use an intentional cut when the desired shot cannot physically fit.

Pan, dolly and reveal use a quintic easing curve with smooth starts and stops. Visible height interpolates logarithmically. Follow smoothing uses a first-order analytic filter over the authored target knots, measured in seconds; `smoothing:0` disables it. `lookAhead` samples ahead along the authored trajectory for follow only. Camera samples depend on the plan, viewport and requested time, so seeking backward, parallel rendering and rendering every second frame produce the same pose at the same timestamp.

Containment and target visibility constraints can override a smooth aim near an edge. Discontinuous or sharply turning actor paths can still cause an abrupt framing change. Smooth the authored path, provide more world space or plan a cut; do not claim the camera guarantees a speed/acceleration limit or obstacle avoidance. Sampling before zero or after duration holds the endpoint. Nonfinite values, invalid dimensions, unknown modes/lenses, inconsistent target geometry and impossible safe-area definitions throw an error.

## Layers and screen overlays

Sample once, then apply the same state to every world layer:

```js
import { sampleCamera, cameraLayer, worldToScreen } from '/engine/camera-v2.js';
const state=sampleCamera(plan,t,{width:E.W,height:E.H});
cameraLayer(g,state,.35,drawDistantDecoration);
cameraLayer(g,state,1,worldG=>{
  drawSetBack(worldG);
  drawActorsAndContactProps(worldG);
  drawSetFront(worldG);
});
const badge=worldToScreen(state,{x:actorX,y:actorHeadY});
drawBadge(g,badge.x,badge.y); // Screen-space drawing, after restoring the camera.
```

Depth changes translation only; every layer uses the same zoom. Depth 1 is the shared geometry plane. Keep feet, floors, grabbed handles, windows with their clipped scenery, and any occluder that must stay aligned on this plane. Depth below 1 is suitable for distant decoration; depth above 1 for loose foreground decoration. Parallax is not a collision, perspective or occlusion solver.

The default parallax origin is the fixed world center. Supply a persistent `{origin:{x,y}}` as the fifth `cameraLayer` argument, or fourth `worldToScreen` argument, when another reference point fits the artwork. Keep that origin constant during a continuous shot. Extend decorative layers for overscan: world-edge containment applies to depth 1, not to each decorative parallax plane. `screenToWorld` is the matching inverse transform with the same depth and origin.

`cameraView(g,{plan,t},draw)` is shorthand for sampling with `E.W/E.H` and applying one depth-1 layer. It returns the sampled state and passes `(g,state)` to the callback. Use either this wrapper or the explicit layered approach. Do not nest a second camera, `core.layer`, `drawWorldActors`, or a translated `drawConnectedSpace` around the same geometry. Draw screen titles, captions and diagnostic labels after the camera transform is restored. Canvas state restoration occurs even if a draw callback throws.

## Quality and approvals

Each sample includes `visible`, `world`, `viewport`, `targets` with both world and screen rectangles, and `issues` with code, severity and message. Target fitting uses only declared rectangles. It cannot detect an undeclared character, an occluding prop, missing floor artwork, an unsuitable story decision or an inaccurate target box. Review the complete motion in each production batch and the full preview before approving final rendering.

Depth-1 drawing records camera evidence for the renderer's quality checks without painting debug marks. `sampleCamera()` alone does not record it. Inspect `build/camera_quality.json` / `.md` and `out/camera_quality.json` / `.md`; the camera report is also included in `visual_quality.json`, so it is attached to the saved production review. The renderer checks error-level camera issues on every rendered frame, including frames between the sampled pixel-quality checks. A required V2 shot with missing camera evidence, incomplete required coverage, or a camera error blocks managed preview/final publication.

Inspect any world-fit limit, safe-area overflow or constrained composition. Target clipping under `fit:true` and required targets outside the world are errors; intentional clipping with `fit:false` is reported separately. A camera with no declared targets provides containment evidence, not evidence of character visibility. Legacy or uninstrumented custom camera code is `NOT_TESTED` for V2 geometry, not a camera-quality pass. Warning-free geometry still requires visual review.

Camera plans are scene source. Changing a reviewed shot's plan, world or target path is a source change and follows the existing Production Manager invalidation and reapproval process. Do not approve a batch merely because the camera math reports no errors.

## Existing projects and demonstration

Old calls such as `cameraView(g,{lens:'medium',x:600,y:490,t},draw)` retain the legacy fixed-stage path and its framing. The legacy `SET`, `LENSES`, `scenery()` and connected-space helpers remain available. Opt in with an explicit V2 `plan`; do not pass old fixed-stage location drawing into an unrelated arbitrary world and assume it scales automatically. Adapt the set drawing deliberately, with one shared world coordinate system.

For an existing reusable location template, `scenery(g,id,pass,{world:plan.world,...options})` draws that template at the declared world size and origin. Put this call inside the one V2 world transform. Its returned `ground` and `anchor` coordinates include the world origin. Use the same world for back and front passes, with actors between them. Do not supply a second `camera` option to this adapter. The template still has its existing procedural layout; custom multi-zone worlds require their own persistent geometry. Omitting `world` retains the old fixed `SET` adapter.

After upgrading the kit, migrate a project that already has v0.4.0 or v0.4.1 Production Manager state:

```sh
python tools/production_manager.py migrate --project projects/<slug>
python tools/production_manager.py status --project projects/<slug>
```

Migration archives the previous state and requires fresh visual and downstream reviews for the new engine. Intact approved intake/storyboard stages may survive; changed sources can still invalidate them. Existing sources and saved reviews remain available. A migrated project is not automatically a V2 project: replace the chosen shot's camera calls, add its V2 declaration, then regenerate and approve the required stages. Follow the manager's reported active stage.

`kit/examples/camera-v2/` is an 18-second silent diagnostic: pan, moving-subject follow, two-subject framing, a fixed-landmark reveal and a dolly into its detail. It uses a negative world origin and the original stick-figure rig. The same scene code and world work in both output orientations. The separate project README gives diagnostic commands and explains adaptation for a new portrait project. This demo has no production approval or narration and must not be delivered as an approved final video.
