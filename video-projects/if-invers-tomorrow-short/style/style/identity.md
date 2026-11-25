# If Invers — Tomorrow Short visual identity

## Review scope

Eight native portrait stills demonstrate the selected visual identity only. They are generated from the actual approved storyboard times using the native v0.5.1 renderer and the selected `dusk` grade at half-scale. The original 58.4-second narration, all storyboard text, shot IDs and word timings are unchanged. Motion, transition timing, full audio mix and all production batches remain unapproved and unbuilt.

## Recurring cast

The commuter is an adult stick figure with one white circular head, dark minimal facial marks, a black line-limb body, a light-side rim, and exactly one blue scarf (`#3d8dce`). The near and far limbs retain the native rig proportions. All medium and reaction compositions call the same shared head-and-scarf implementation through `scenes/cast.js`. The left hand holds the same charcoal phone; the right hand holds the unused ticket, reaches toward the door, and later approaches the answer control. The narrator never drives the mouth. Sister is an incoming caller identity only.

## Location continuity and lighting

The station uses cool overcast morning light with one bright concourse opening, a fixed two-post barrier, a damaged carriage with a muted ochre stripe, a fixed lamp, rails and floor marks. The hero stands safely on the near side of the barrier. The tilted front cab and buckled lower panel stay visible in the portrait station view. The same carriage geometry is retained whenever the story returns to the accident; it is one event. There is no gore or explosion.

The home threshold uses a warm morning window, one panelled door and its lever, one key hook, one coat peg and a plain floor runner. Window spill provides the key light. The warm shift plus `EARLIER` identifies the earlier event. Worlds cover the declared Camera V2 bounds, with feet/props/contact geometry on depth 1.

## Camera and picture

Portrait 1080×1920 logical stage, 24 fps, full frame without letterbox. These representative samples use deliberate locked Camera V2 compositions. Faces, message text and the phone's controls remain inside the designed central reading region. A face close-up uses raised inner brows, a restrained mouth and the same character's head and scarf recipe; its torso and arms continue below the frame, while the background is softened to maintain the station context. Future production camera motion will follow the approved storyboard and receive separate batch review.

## Fictional phone UI

The same handset has a charcoal frame, one small silver upper-left corner mark, restrained dark glass and cream typography. Message text uses Nunito at readable sizes. Sender identity appears only from its approved cue; the date is revealed only on `tomorrow`; the second warning and SISTER caller identity obey their cues. No real number, new plot information, typing indicator, answered-call state or call timer is introduced. The warning occupies the upper screen, and the caller card/control pair below it remains visible with the approaching finger. Green answer and muted coral decline have consistent placement. The index tip retains a clear gap before the control.

## Narration captions

The approved storyboard disables the native lookahead captions per shot. The shared project overlay instead reveals only words whose actual ASR start has been reached. It uses the approved word indices and phrase punctuation, with at most four already-spoken words per group. Captions are separate below the phone around logical y=1590. Phone-text-only shots retain their quoted words on the phone; mixed shots add only the approved linking words underneath. This is not permission to omit other narration captions. ASR timing remains estimated until later A/V review.

## Sample-only module and later stages

`scenes/style-samples.js` registers only the eight representative approved IDs: s002, s004, s005, s008, s013, s016, s019, s020. It must be removed before batch-001 scene authoring to prevent competing registrations. The reusable cast, sets, phone and caption modules remain. Unregistered unsampled shots are expected at this stage; they are not reported as completed scenes.

## Review traceability

The native manager binds `scenes/cast.js`, this identity document and selected style config. The hashes below additionally identify every shared source used to create this review. Any change to these shared identity assets must update this document and follow the manager's style reapproval process. They are source hashes, not approval tokens.

| Project source | SHA-256 |
|---|---|
| `scenes/cast.js` | `ac03eff10501cf82a188febeade13fca5728f7c8926608c91b1900fe3da44068` |
| `scenes/shared/captions.js` | `01bbf8deba0d3b606733a8d1ae8a75409fd2f328430ddde9cbb9d8c6e37c0d10` |
| `scenes/shared/phone.js` | `c516ecbc52383d54d340ecac5c9ba5ba18829402ab557336f1c8be704b6d6f33` |
| `scenes/shared/style-tokens.js` | `63f332b12c9c17bfd2a26a51000989290666016cc61ab963dd973afa401393e2` |
| `scenes/shared/world.js` | `ed60c1eb381a8b8642de3584ec5ab07b869c1c08577e50bb6e2e57ad13d716ce` |
| `scenes/style-samples.js` | `3923836bc0675a864d552859a62b04e5462a6f36774c672160808b626b947d50` |
