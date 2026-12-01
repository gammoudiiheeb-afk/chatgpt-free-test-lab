# Native Universal Production Planner — development M002

The proposal is a semantic directing contract, not a video generator or an offline language model. The agent authors a proposal using the complete script and timed narration. The native Python compiler loads the authoritative storyboard and timeline, validates the proposal, derives exact times and word references, binds source fingerprints, and emits normalized JSON. No external model, video platform or additional Python dependency is required for compilation.

```bash
python tools/production_plan.py compile --project projects/my-video --proposal /path/to/proposal.json
python tools/production_plan.py validate --project projects/my-video --proposal /path/to/proposal.json
```

Run only after native narration alignment and creation of draft story/shots.json. The CLI is read-only and writes JSON to stdout; it neither starts a stage nor grants approval. M003 will add manager-controlled storage and review binding. Until then, do not install these development sources into a production workspace or use them to replace a reviewed plan. Use the existing manager as before.

- `planning/production-plan.schema.json` is the proposal contract. See `planning/examples/short.json` and `long.json` (synthetic test bundles; not rendered productions). Proposals have ordered shot IDs only, never duplicate editable times; existing storyboard supplies start/end. Caption word indices refer to the unchanged zero-based timeline, assigned by word start. Estimated and unknown provenance, overlaps and cut-crossing words are flagged, not promoted to measured timings.
- Every shot has intent, visual, set/cast, camera composition, action tracks, captions, VFX, sound, continuity, transition and quality criteria. Empty optional cue tracks mean no planned cue. Cast action tracks must cover the shot. Sets and custom action names are not limited to predetermined locations or stories.
- The native-director route supports the current six semantic beat kinds, subject to the current director's geometry and asset compilation in later stages. Custom-native records a deliberate hand-authored implementation requirement. A blocked route or unsupported native beat fails rather than silently substituting something else. The output is always INTENT_VALIDATED_NOT_RENDER_READY: artistic quality, renderability, collisions, reach, camera geometry and audio playback have not been certified.
- Caption intent preserves words and language order, allows directional entrance and emphasis, and defaults to a top normalized safe zone for vertical projects. It is not a renderer; actual kinetic typography is M006. Sound/VFX are shot-local intent, not generated audio/frames.
- Version Guard is checked before CLI compilation; fingerprints bind original voice, optional script, timeline, canonical proposal and ordered storyboard IDs/times/lines. No state, reviews, input, or output files are modified.
- This is staged development on dev-v060; runtime version labels are still 0.5.3 pending explicit migration/release work. The release branch is untouched.
