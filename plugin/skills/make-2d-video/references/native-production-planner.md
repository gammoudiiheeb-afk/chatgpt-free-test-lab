# Native Production Planner (M002/M003)

The agent authors creative intent using the complete original script and timed narration. Use `kit/planning/production-plan.schema.json` and the short/long synthetic examples to structure it. No offline language-model inference is implied.

Run from the verified studio after intake approval and storyboard begin:

```bash
python tools/production_manager.py plan --project projects/my-video --proposal /path/to/proposal.json
python tools/production_manager.py submit --project projects/my-video
```

The manager writes `story/production-proposal.json` and `story/production-plan.json` using atomic file replacement. The pair must exactly match a fresh native compilation at submission and approval. Keep the source proposal outside the project when possible. Show the official saved review files for both, along with storyboard, bible and words. Do not auto-approve. A missing, corrupt or stale plan blocks submission; a changed approved plan invalidates storyboard and all dependent stages. The original narration and past review copies remain intact. If interrupted between writes, status/begin then rerun plan; do not hand-edit state.

Plan intent includes cast/set references, camera framing, action tracks, captions, VFX, sound and quality checks. Native-director shots require Camera V2 in the storyboard. Explicit storyboard set IDs must match the proposal. Custom-native is an intentional implementation route, not proof of render readiness. Real geometry, rendering and audio are subsequent missions/stages.

Legacy state migration (including same-release states lacking the planning contract) requires explicit `migrate`; archives old state, retains valid intake approval, and restarts storyboard/downstream review. No legacy storyboard approval substitutes for the new plan. Unknown contract versions block. The read-only M002 compiler remains available for diagnostics, never to advance the workflow. Development version labels remain 0.5.3 pending the final release migration; do not publish this as a release.


For new proposals, use the structured `camera.adaptive` directive as described in [Adaptive Cinematic Camera](adaptive-camera.md). Bind named targets to actual authored geometry during batch implementation; do not invent an automatic camera angle from prose.


For new native acting use the optional structured Acting V2 contract described in [Advanced Character Acting](advanced-character-acting.md). Bind ordered beat types, timings, targets and hand selection to the approved intent. Do not claim unsupported motions are native.


For new captioned productions use [Kinetic Typography](kinetic-typography.md) with the per-shot structured typography directive and approved word cues. Preserve old approved plans; never silently substitute invented words or timings.


For new synchronized audio author the structured audio_sync per-shot directive in [Audio-Visual Synchronization](audio-visual-sync.md). It binds effects to actual native visual frame observations rather than manually estimated step intervals.
