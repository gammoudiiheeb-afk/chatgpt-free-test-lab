# aiTrends v0.5.3 private production bridge

Branch-only infrastructure. The release branch and plugin are not edited. The workflow downloads Actions artifact 15058679475, verifies its run, SHA-256, source commit, inner plugin SHA-256 and both Version Guards. It fails closed if the 30-day release artifact expires; replace only with a separately verified equivalent release artifact under an explicit change.

## Trigger

Push a metadata-only `production-v053/request.json` on `aitrends/production-v053`. This triggers a single operation. Do not put media, secrets, signed URLs, scripts or project archives in Git. No workflow is installed on main. GitHub workflow_dispatch normally requires the workflow on the default branch, so the supported branch-only trigger is push. No direct ChatGPT connector dispatch or binary upload is assumed.

## Private input

- GitHub browser-only upload: open Releases > Draft a new release in this private repository. Create a distinct intake tag targeting the release branch, attach the original ZIP, and click **Save draft**, never Publish release. Use `{"kind":"draft","release_id":123,"asset_id":456,"sha256":"<ZIP SHA-256>"}` as intake input or source overlay. The staging job checks repository privacy, draft status, membership, size and hash; it reads the asset with a job-scoped token having contents:write (for draft visibility), never publishes or modifies a release, and stages a one-day private Actions artifact. Native rendering remains read-only. The user may delete their draft after the successful checkpoint is verified. This new draft path requires runtime acceptance on a real draft before it can be called verified. No external storage or PAT is required.

- Preferred: an already-uploaded private GitHub Actions artifact from this same repository, containing `voiceover.wav` and optional `script.txt` at ZIP root (or a single `input.zip` containing them). Specify its ID and GitHub's SHA-256 digest (without prefix).
- Alternative: upload the ZIP to an access-controlled storage provider, generate a short-lived HTTPS download URL, and set repository Actions secret `AITRENDS_INPUT_URL` to that URL. Supply the ZIP SHA-256 only in the request. Never place the URL in the request or chat. An optional source overlay can be transferred through `AITRENDS_OVERLAY_URL` or another artifact. Remove or rotate secrets after transfer. No public file hosting.
- The connected GitHub tools do not provide a binary upload operation. The user or an authorized private uploader must perform the initial upload; this bridge does not magically transfer a ChatGPT attachment. Do not use base64 commits or issues.

## Example requests

Smoke (default): `{"action":"smoke"}`. It creates a synthetic WAV, uploads it to a one-day artifact, retrieves and hashes it, creates a native 1080x1920/30fps project, and stops at intake approval. It also renders and decodes the bundled 720x1280/24fps example. This is a technical test, NOT a full final production or artistic review.

Intake: `{"action":"intake","slug":"infinite-stamina","title":"What If You Had Infinite Stamina?","input":{"kind":"artifact","id":123,"sha256":"<64 hex digits>"}}`. For the secret option use `{"kind":"secret","sha256":"<64 hex digits>"}`. Input WAV remains byte-identical. English portrait 1080p/30fps captions and If Invers cast are fixed for new projects.

Each subsequent operation requires `slug`, `project` (artifact source with ID and hash of the last successful output), `voice_sha256` (from status.json), and except for status, `expected_stage`. Requests are JSON data, not shell commands. `status`, `transcribe` (storyboard only), `review`, `approve`, `reject`, `final` are supported. For storyboard/style/batch/sound author source files externally and upload a ZIP overlay with only project-relative story/, timeline/, scenes/, audio/, style/, config.json. Never include input/, build/, out/, or production/ in overlays. Use `overlay` with the same source shape. Style still times optional e.g. `"stills":"1,4"`. Review calls native begin, generation where applicable, submit. Review saved files from project.zip before approving. `approve` requires `review_id` and `decision:"explicit-user-approval"`; `reject` requires the exact review ID, `decision:"explicit-user-rejection"` and a reason. The driver retrieves the exact token from the unchanged native state, never approves automatically. Approving a stage does not run the next one. Final is a separate operation with expected_stage=final and native manager controls.

Outputs: private artifact `aitrends-production-<run>-<attempt>` includes status, provenance, native logs, full project checkpoint with saved reviews, and final.mp4 only after current native delivery and decode checks. Preserve the exact checkpoint and original WAV hash. Artifacts expire in 7 days: download them to private storage if long-lived. Only successful runs can be used as checkpoints. Rendered evidence must be independently watched/listened to; a technical pass is not creative approval. Source overlay code is trusted project authoring, not a sandbox for arbitrary third-party code. Never include secrets in scenes or overlays. This bridge is not cryptographic human authentication; the operator must record actual explicit approvals.

## Scope of first acceptance

Smoke proves release retrieval, locked installation, private artifact round trip, intake approval gate, native example rendering and decoding. Real private URL transfer, authored storyboard/batch/sound/preview/final, and full 1080p production must be tested separately; do not mark these accepted from smoke alone.
