# aiTrends v0.6.0 — Mission 001: architectural audit

Status: source and immutable baseline acceptance evidence reviewed. No runtime implementation in M001.
Development branch: `aitrends/dev-v060`.
Baseline: `bd5c0d6f2166ad409dc9526c3788904eaf79fab1` (v0.5.3).
Target: integrated native v0.6.0, not an external prompt/template wrapper. The old release is a rollback point, not a restriction on redesign.

## Evidence

- [Pinned source tree](https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/tree/bd5c0d6f2166ad409dc9526c3788904eaf79fab1/plugin/skills/make-2d-video)
- [Baseline acceptance run 45692786871](https://github.com/gammoudiiheeb-afk/chatgpt-free-test-lab/actions/runs/45692786871): completed/success, exact baseline SHA. Job 139482332816: runtime/scaffold tests, render/decode both aspect ratios, packaging, artifact upload all success. Artifact 15058679475 (aitrends-v053-tested) was reported unexpired by API during audit.
- The baseline result is historical execution evidence for the exact unchanged runtime, not a new test of v0.6.0. M001 introduces no runtime changes. No new visual playback or ASR accuracy claim is made.

## Findings and decisions

| ID | Evidence in pinned kit | Gap / risk | Decision |
| --- | --- | --- | --- |
| A01 | tools/beats.py builds contiguous draft shots with scene TODO and set null from timed words | Timing heuristic is not semantic directing; no executable plan contract | Extend, do not duplicate, beats. Generate semantic proposals from script/timing via the calling agent; deterministic native planner validates/normalizes/compiles them. No claim of autonomous model inference offline. |
| A02 | tools/production_manager.py snapshot/submit/approve; storyboard hashes story/ and timeline/; submit copies shots, bible, words | New plan must be reviewed explicitly, not merely hashed; a global plan edit may invalidate entire storyboard | Require a storyboard-bound master plan and copy it in official review. Preserve exact tokens and stage authority. Place stage-owned implementation in proper isolated directories, not in immutable storyboard. |
| A03 | tools/production_safety.py timeline/preflight | Strong time/frame/voice constraints already exist; semantics, asset/geometry feasibility and plan completeness are not certified by timeline validation | Reuse existing timeline/voice validation, add separate plan contract/feasibility checks. Never trim or replace recording to satisfy a plan. |
| A04 | engine/unified-director.js compileDirector/checkDirectorStoryboard/installDirector; schema 1 supports hold, walk, sit, stand, handle-prop, open-door | Existing compiler is not raw-script parser and does not implement arbitrary body motion or pathfinding | Extend capability registry and compilation route. Explicit supported action vs custom authored native shot vs blocked; never silently substitute a different action. |
| A05 | engine/camera-v2.js; tools/camera_quality.mjs; production_safety.verify_camera_quality | Existing world-space framing/QC; need script-specific shot intent and subject/prop target planning | Reuse Camera V2 and expose its constraints in planner; author purpose-driven framing, safe composition, optional motion and continuity. No fixed locations/camera recipes. |
| A06 | engine/acting-v1.js, rig2d.js, procedural-set.js, facial-acting.js, spatial-continuity.js | Basic pose/contact building blocks exist. Complex sequences need explicit contact state, locomotion transitions, continuity and geometry checks | Add action phase/contact contracts and tested adapters. Hand-authored native fallback for unsupported sequences; block if not implemented. |
| A07 | engine/player.js calls ui2d.captions; ui2d.js captions groups words, highlights active token; default Y near bottom, RTL phrase shaping | No semantic kinetic typography track, explicit top-safe-zone profile, or directional entrance/replacement plan | Extend renderer to support validated caption cues; If Invers vertical top default; configurable landscape placement; preserve linguistic order even when animation travels right-to-left; preserve Arabic shaping. |
| A08 | audio/ modules; sound review and preview binding in Production Manager | Avoid claiming designed cues equal actual rendered audio | Separate storyboard sound intent from sound-stage implementation, compile cue timings and reuse exact approved master. |
| A09 | tools/version_guard.py VERSION=0.5.3 and release-manifest/history; plugin manifest; scripts/aitrends_refresh_release.py | Changing managed files without synchronized release metadata blocks install/render; old production states cannot be silently rewritten | During implementation keep version/manifest history coherent; design explicit migration, test clean install and upgrade. Never bypass Version Guard or re-use stale approval tokens. |
| A10 | existing release workflow triggers pushes only on aitrends/release-v053 | Development branch needs fresh acceptance for implementation | Add dedicated v060 development CI in a separate change before first runtime implementation; use pinned actions and regression suites; preserve release workflow. |

## Proposed contract (design, not implemented)

Single source of truth: existing project config, original input and timeline/words.json. A versioned story/production-plan.json is authored during storyboard and maps one-to-one to story/shots.json IDs/time bounds. The native planner validates inputs, compiles a normalized plan, and checks that generated storyboard and plan agree before review. User approves actual plan, not hidden defaults. Fields: schema version, input fingerprints, project format, narrative beats, cast/set IDs, per-shot purpose/visual description, framing/camera target, blocking/action phases/contact targets, continuity links, text/VFX/sound intent, supported implementation route and unresolved blockers. No duplicate timing authority. Derived runtime/implementation files are not a second editable master plan.

Use native Python/JS (existing runtime); semantic interpretation is supplied by the agent in the project workflow. A future inference service is not required or assumed. Optional proposals may be generated from timing; missing creative decisions remain explicit. The planner will distinguish deterministic checks from human artistic review. A plan must not be presented as executable when required assets/actions are unsupported.

Approval chain remains intake -> storyboard (including plan) -> style -> ordered batches -> sound -> preview -> final. Existing approved projects migrate explicitly. Migration policy must be decided and tested in M003/M010; existing review snapshots are never edited. Planning metadata is authoritative only for storyboard intent; batch/sound implementation remains stage-scoped to avoid unnecessary invalidation. Changes to approved intent require a new storyboard review.

## Mission gates

| Mission | Acceptance evidence required |
| --- | --- |
| M002 planner | Versioned schema and deterministic CLI, sample long/short plans, malformed/unsupported/missing fields rejected, same input yields same output, exact shot/timing match, multilingual/estimated timing provenance. No mock PASS or external video generators. |
| M003 manager | Plan copied into review; stale token rejected; changes invalidate dependent approvals; batch isolation; migration tests; no auto-approval. |
| M004 camera | Per-shot intent/target and safe framing; both aspects; arbitrary sets, no location whitelist; deterministic frame samples and manual composition review. |
| M005 acting | Sequences with transitions, plant/ground contact, stable IK, reach errors, occlusion, hand/prop attach/release; custom action route; walking/running/standing/contact tests, not only preset demos. |
| M006 typography | Timed phrase/word cues, semantic emphasis, color, motion direction, safe area, no overlay collision with important subjects, RTL/mixed text; visual samples in both aspects. |
| M007 sound | Cue alignment, original voice full coverage, sound assets/ambience, approved master preserved; audio checks plus listening. |
| M008 QC | Structured report of blocked/warning/pass checks; no silent fallback; source hashes; distinguish measured checks from subjective review. |
| M009 integration | Full native end-to-end short and landscape fixture, arbitrary novel setting and action, reject/revise/resume, artifact decoding and A/V validation; actual visual inspection. |
| M010 release | Fresh regression/render acceptance for exact release SHA; clean package, install/upgrade/migration and Version Guard PASS; verified artifact; no release before user approval. |

## Scope and limitations

M001 is a source-level architecture audit, not an exhaustive line-by-line security audit or quality certification. Inspected manifest, release workflow, storyboard beat generation, project scaffold, production manager snapshot/submit/approve, safety timeline/preflight, director validation/installation, caption implementation and related authoritative references. Additional camera, rig, audio and release internals require targeted inspection when their missions begin. No engine version bump, source change, new model installation or release in this mission.
