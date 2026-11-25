# If Invers: Message From Tomorrow — original vertical Short

This production starts from the user-selected aiTrends v0.5.1 docs-cleanup release
at `bd9cb5fc57ae9179911c389c3574e020b674f248`. Its managed runtime remains unchanged.

The supplied narration is stored byte-for-byte as `source/voiceover.wav`.
SHA-256: `8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905`.

The current workflow prepares the runner and submits **intake only**. It does not
approve stages, produce storyboard/scene work, render the Short, or publish it.
The native project format is 9:16, 1080×1920, 24 fps, English narration, with
captions provisionally enabled. The full recording, including silence, controls
picture coverage. No total shot count is preassigned. The manager's batch-size
setting of eight is only a maximum grouping of later approved storyboard shots.

## Evidence and continuation

The workflow uploads environment/browser evidence, the exact intake review and a
ZIP containing the complete project with original narration, `production/state.json`
and all `production/reviews/` files. Download and preserve that checkpoint before
artifact expiration. A later production workflow must restore the entire project
at the same stable studio path and call `production_manager.py status` first.
It must not rerun project initialization or hand-edit approval state.

After the owner approves the displayed exact review, use its current token with
the official manager to advance one stage. Repeat saved-review/approval boundaries
through storyboard, style, visual batches, sound, full A/V preview and final.
Keep final render and mux in one runner job because final receipts bind absolute
paths and media hashes. Retain source/checkpoint state durably on this dedicated
branch; checkpoint-only commits are outside this intake workflow's path trigger.

This branch's push trigger is deliberately limited to the intake workflow,
driver and original source input paths. A later change to scene/stage checkpoints
does not automatically launch another intake.
