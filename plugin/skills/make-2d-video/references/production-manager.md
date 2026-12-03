# Production Manager

The supported project commands enforce the approval state in `production/state.json`. Do not write it manually. Review copies live at `production/reviews/<review-id>/` and have SHA-256 hashes. Keep both directories when moving a project. `build/` and `out/` are generated scratch/delivery directories; `production/` is reserved workflow metadata, not a scene or audio asset source. Never import assets from these directories.

## Commands (run inside verified studio)

Use `P=projects/<slug>` below as a path placeholder, not a required shell variable. Commands work on Windows/Linux/macOS with the appropriate Python executable.

| Command (`python tools/production_manager.py … --project P`) | Purpose |
|---|---|
| `init --batch-size 8` | Explicitly enroll an existing project that has no state; no imported approvals. New-project creation initializes it automatically. |
| `migrate` | Upgrade supported existing project state after kit upgrade; archive old state, revalidate intake, restart storyboard and downstream reviews. Also required for legacy same-release states missing the planning contract. Idempotent for current state. |
| `status` | Revalidate approvals and show current stage, state, exact batch range and pending review/token. |
| `begin` | Start or resume current stage; blocked while approval is pending. |
| `plan --proposal <file>` | During begun storyboard only: compile and save semantic proposal and normalized production plan; no approval. |
| `submit` | Capture the current intake/storyboard or use current tool-generated review; returns exact review files and one-time approval token. |
| `approve --token <token>` | Record explicit user approval of that submitted review and unlock the next stage. |
| `reject --reason "requested change"` | Request changes to the pending review; old token is invalid. |
| `reopen --stage batch-002 --reason "requested change"` | Reopen reviewed work and invalidate its dependent later stages. |

Call `approve` only after the user explicitly approves that exact review. A user may give approval in chat with the named stage/review; then pass its current token. A token correlates the approval with a specific snapshot, **not authentication of a human**. Never run `approve` as an automated continuation or approve a whole chain from one response. Internal `check`, `verify`, `record-review`, and `fail` commands are invoked by studio tools; do not invoke them to fabricate evidence or grant approvals.

## State flow

`intake → storyboard → style → batch-001 → … → batch-NNN → sound → preview → final`

- `NOT_STARTED`: locked until earlier stage is approved; run `begin` only for active stage.
- `IN_PROGRESS`: work or resume; stage-specific studio tools can run.
- `AWAITING_APPROVAL`: show the review; all production tools stop until approve/reject.
- `APPROVED`: reviewed snapshot accepted.
- `CHANGES_REQUESTED`: user rejected a review; begin and revise.
- `QC_FAILED`: an official operation failed; inspect error, begin the same stage and repair.
- `INVALIDATED`: a reviewed dependency changed; begin again and request fresh approval.
- `DELIVERED`: final technical publication is current; not subjective quality certification.

The storyboard is validated against complete narration and split into contiguous groups at approval. The batch size is selected at initialization (1–50, default 8); do not hand-edit the saved plan. Review the exact current batch, not a guessed range. Existing project scenes need not be moved on enrollment; they are treated as shared until explicitly organized. For a new video, author each group under `scenes/batches/batch-NNN/`; isolate its assets there too. Use earlier groups only for shared continuity, never duplicate shot IDs.

## Review generation

| Active stage | Official work/evidence |
|---|---|
| intake | config and original input hashes; config review |
| storyboard | narration preflight, `timeline/words.json`, `story/bible.md`, `story/shots.json`, `story/production-proposal.json`, `story/production-plan.json`; approval creates batch plan |
| style | renderer `--styles … --at … --scale 0.5` or `--stills … --scale 0.5`; selected config style must be among comparison styles |
| batch-NNN | renderer `--batch-preview`, silent current-batch motion at 0.5 scale, per-frame V2 camera evidence and sampled pixel QC |
| sound | mixer `--audio-only`; lossless voice stem, mastered WAV, timing and missing-asset reports |
| preview | renderer `--review-preview`; full motion at 0.5 scale plus exact approved master, per-frame V2 camera evidence and sampled pixel QC |
| final | full renderer then final mixer; current render/delivery receipts, exact approved master, frame/audio validation |

Review output must be newly generated, decodable, and have required sample/frame coverage; incomplete preview QC is rejected. A stage submission preserves copies rather than pointing at mutable scratch outputs. Display the copy paths returned by `submit` (not an older `build/preview.mp4`). Any source change while a review is pending invalidates that pending token. While a command runs, the manager checks the stage attempt and source hashes again before recording its output. The manager uses atomic state writes and an OS file lock for updates. Do not run multiple production commands against the same project simultaneously. If a process is interrupted while `IN_PROGRESS`, use `status`, `begin`, and rerun the incomplete operation. This is stage-level recovery, not frame-level render checkpointing.

## Dependency scopes and revisions

- Intake binds input files and core config (including voice path, FPS, aspect and resolution); changing them invalidates all later approvals. Style/sound settings are reviewed separately. Keep new music/SFX source assets under `audio/`, not `input/`.
- Storyboard binds the timeline, story documents, shot IDs, order, time bounds and narrative/visual plan. Editing them regenerates the batch plan after a new storyboard approval. Shot `actions` and `qc` may be authored with the respective visual batch; `sfx` and `amb`, and top-level music/SFX plans may be authored with sound.
- Style binds style config, shared cast and optional `style/identity.md`, plus the saved review. Later shot implementation is reviewed per batch.
- A batch binds its isolated directory, visual metadata for its shots, and shared visual source files. Later batch-only changes preserve earlier batch approvals. Shared assets invalidate the earliest affected batch and all dependent later stages. Earlier-batch changes invalidate its downstream sequence conservatively. Arbitrary JS can have cross-batch dependencies; this grouping is not a complete dependency analyzer. Keep batch code independent of future batch code and use the final full preview to review continuity.
- Sound binds the complete sources and actual mastered audio review. Full preview binds complete sources again and combines the approved master with the current picture. Final mux cannot substitute a different audio master or source, and cannot accept a preview or stale render receipt.
- Generated files are not project sources, but saved review bytes and the current final MP4 are checked separately. Changing, deleting or corrupting a review copy invalidates its approval. A previous MP4 is preserved but marked STALE on invalidation; only `DELIVERED` plus matching `out/delivery_safety.json` PASS and media hash is current.

## Release migration

For supported v0.5.3 or v0.6.0 projects upgrading to v0.7.0, use the v0.7.0 bundled Version Guard first, then run `python tools/production_manager.py migrate --project <project>`. Never change the stored release or approval token by hand. The archived previous-release state is retained for audit; the existing delivered MP4, if any, is not deleted, but its delivery receipt becomes stale for current production.

Use `migrate` only for supported existing project state, after Version Guard upgrade. The command preserves sources and saved review files and archives the original state under `production/migrations/`. Only intact approved intake survives revalidation. Pending old tokens/in-flight attempts are revoked; storyboard and downstream reviews restart on a supported runtime-version or planning-contract migration. Same-version legacy states missing the planning contract must migrate explicitly. Existing delivery is marked STALE. The command does not add V2 camera declarations or rewrite scene code. A documentation-only refresh at the same runtime version does not require `migrate`. Unknown state versions are rejected; never edit a release field manually.

## Boundaries

This is a local workflow guard, not sandboxing, human authentication, cryptographic signing, or protection against a process with arbitrary write access to the project/engine. It cannot stop direct file edits or external FFmpeg commands outside the supported studio, and it cannot prove an artistically approved sample matches every future shot. Treat user consent and visual/audio playback review as separate from automated technical checks. Do not claim a rendered image, ASR accuracy or artistic quality was verified without actual evidence.
