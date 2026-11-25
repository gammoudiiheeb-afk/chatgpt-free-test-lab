# If Invers — Message From Tomorrow: storyboard bible

## Authority and scope

This is an original, natively composed 9:16 Short inspired by the completed horizontal film. The owner-supplied English recording is the narrative authority. Its complete 58.400 seconds, including silence, are preserved. No new dialogue, spoken CTA or resolution is added. The narration contains 122 ASR words. This written storyboard is submitted for story approval; it does not grant visual-style, scene, sound or final approval.

The intake review was explicitly approved by the owner in chat: «موافق على الإعداد، ابدأ الستوريبورد». The official Production Manager recorded that approval before this work. The selected engine remains the supplied aiTrends v0.5.1 package.

## Logline and emotional route

A warning text apparently saves an ordinary commuter from a train accident. Its sender is the commuter's own number and its sent date is tomorrow. When a second warning says not to answer a call, the commuter's sister calls. The Short ends before the choice is made.

The audience is the protagonist addressed as “you.” Emotional route: shock → relief → skepticism → proof → impossibility → mistrust → unresolved personal choice. The opening shows the concrete consequence immediately. The mystery advances through separate discoveries rather than showing every phone detail at once.

## Cast and identity continuity

| ID | Narrative role | Identity rule | Expressions / motion |
|---|---|---|---|
| hero | The same adult commuter throughout; the narrator's “you” | One consistent original character, one blue signature item. Final geometry and outfit are selected in the style review and stored in scenes/cast.js plus style/identity.md. | Shock, cautious relief, skeptical half-smile, recognition, dread and held hesitation; gaze drives the action. |
| sister_contact | The caller, visible only as SISTER on the phone | Same neutral avatar and label in every call insert. No full-body sister scene or additional dialogue is needed. | Incoming-call interface only. |

Earlier channel/film materials describe a white head and blue scarf, while the supplied engine's demonstration uses a black head with a cap. The demonstration character is not an approved identity for this Short. The style stage must show a consistent proposed hero and obtain approval. Any white-head/scarf adaptation belongs in a shared project-level drawing wrapper, not an engine patch. The existing native rig does not expose an independent white-head-and-dark-face recipe as an outfit preset.

Outfit schema at this stage: `{top, color, head, headColor, face, legs, gloves, kid}` is deliberately delegated to `scenes/cast.js` after the style sample is selected; `kid` is false. Blue is the sole saturated signature item; neutral clothes and a charcoal phone maintain contrast. No arbitrary hat from a test fixture is introduced. All later full-body, hand and face close-ups must share the same selected proportions, accessory and handedness.

The narrator is off-screen. The hero never lip-syncs to the narration. All spoken words come from the original recording.

## Persistent sets

### station_concourse — present-day accident and aftermath

An overcast morning station, with the hero on a safe concourse separated from the track. Cool daylight supplies the main key; the phone adds a local cool fill on close-ups. Signature geometry: a fixed barrier with two recognizable posts, a tall station lamp, receding rails, one carriage with a distinctive stripe, ground markings and a small foreground ledge. Layers: sky → far station canopy → track/carriage → concourse floor/hero → barrier/phone. The train is a project-defined 2D/2.5D asset with controlled keyframes, not a built-in train simulator or a renamed café.

Only one accident occurs. The opening establishes the impact; the return at s010 shows the same settled wreck, orientation and landmarks. No second crash, reboarding, fresh explosion or newly damaged carriage is introduced. Dust and sparks communicate the accident without showing injuries. The hero remains on the safe side of the same barrier.

### home_threshold — earlier that same day

Warm interior morning light from a side window distinguishes the brief memory. Signature props: front door and handle, key hook, coat peg and simple floor runner. Layers: wall/window light → door/coat hook → floor/hero → phone/doorframe. A small EARLIER story label establishes the flashback at s004 and does not carry into the return to the station. The script does not call for a café or travel sequence.

### phone_at_home / phone_at_station — inserts of one persistent phone

These are framing variants, not new physical locations. A charcoal case, one small silver corner mark, the same left-hand grip and the right index finger establish continuity. Phone UI is custom project vector drawing. Typography remains flat and stable while being read. The message conversation, sender field, message-details view and incoming-call card are states of one fictional messaging interface. Every state change has a visible user action or a motivated incoming notification.

## Message and caller rules

1. Original message: `DON'T GET ON THE TRAIN.` Show only one unexplained warning initially.
2. Sender reveal: `FROM: YOUR NUMBER`. No real number is displayed. This is a simplified fictional UI, not a claim about a specific phone operating system.
3. Message information: `RECEIVED: TODAY` and `SENT: TOMORROW`. The date is fixed; it never changes from YESTERDAY to TOMORROW. TOMORROW first becomes readable at the narrated reveal near 37.03 seconds.
4. New message: `YOU SURVIVED.`
5. Next warning: `BUT NOW… DON'T ANSWER HER CALL.` No additional crime, threat source or explanation is invented.
6. Incoming call: `SISTER`. A lower call card overlays the conversation while the warning remains visible above. Green answer and red decline controls retain identical positions. The right index finger stops before the green answer control; there is no answered-state screen or call timer.

Sender identity, tomorrow's date and sister caller identity must not be accidentally legible in earlier shots. Avoid typing indicators, digital corruption and distorted text that could make the premise look like a phone glitch or introduce a live future connection.

## Native vertical composition

The target is 1080×1920 at 24 fps with no letterboxing. These are our composition reserves, not a platform UI specification: important text/eyes stay roughly within x=110–900 and y=200–1450, while narration captions occupy a separate lower band near y=1520–1640. Leave outer-right and bottom-edge space uncluttered. Final phone-scale readability must be verified during style and batch reviews.

Phone inserts use a large central screen. Warning text is in its upper-middle region; the incoming-call card and answer controls sit below it. Keep the warning, SISTER label and untouched green button legible together in the final dilemma. Never run captions across a message/date field or over the approaching finger. Global English captions remain enabled in the approved config. All shot records suppress the built-in automatic caption overlay with captions:false because it displays whole four-word groups, including future words. At style/batch implementation, a shared project-local progressive caption layer must render narration on shots marked direction.caption_mode=project_progressive; it may display only words whose ASR start has been reached, never future words or text from a later phrase. Exact-message inserts marked phone_text_only rely on the readable phone text. Mixed inserts marked mixed_phone_and_progressive render only their listed context_caption_word_indices in the lower caption band: No explanation in s005, The message came from in s008, and But now in s015. All other quoted words stay inside the phone UI. This is not permission to omit narration captions from the other shots. Implement the shared overlay inside the project after restoring the world camera transform; do not patch the engine. At 39.71 seconds the native group would prematurely contain YOU SURVIVED, so specifically verify that those words cannot appear anywhere before their 41.07-second cue. Caption layout and typography remain subject to the next style sample.

All planned world-space shots declare Camera V2. Use a locked camera for reading, a motivated push for recognition, and a single restrained impact jolt at the opening. Movement is a tool for directing attention, not a requirement in every shot. Shared phone assets must preserve scale, corner mark, grip and UI layout between inserts. No unrelated title cards, charts, blueprint sequences or debug overlays enter the production picture.

## Timing, cues and production grouping

Cuts were authored after examining the original recording's word timeline. They follow phrasing with a small visual lead; key disclosures use their explicit word cue rather than the start of a shot. All 21 shot intervals are contiguous from 0.000 to 58.400. Every ASR word appears in exactly one shot's line; audio remains continuous across cuts. No fixed shot count was imposed before the recording was supplied.

Key ASR cues: first warning 12.85; own-number recognition 24.01; return to the same present wreck 27.27; TOMORROW 37.03; second buzz 39.71; YOU SURVIVED 41.07; call warning 43.85; sister call 48.21; finger movement 52.25; final direct question 54.33 seconds. These are ASR estimates. Critical action/text synchronization must still be watched against the audio in the later A/V preview; the written plan does not certify sample-accurate perceptual sync.

The already-selected manager batch ceiling of eight produces three prospective visual groups after storyboard approval: s001–s008 (accident, warning, own number); s009–s016 (proof, tomorrow, second warning); s017–s021 (sister call and choice). The actual manager-generated plan remains authoritative. Do not implement or approve the next group before the current review is accepted.

## Sound direction for the later sound stage

Keep the original narrator foregrounded. Open with one brief metal-impact texture under the first line, then reduce the station rumble as attention moves to the phone. Give the home flashback a quieter, warmer room tone. Use a sparse low tension bed for the sender discovery, thin it before TOMORROW and let the narrated pause carry the reveal. A restrained buzz introduces the new messages; a simple ringtone accompanies the sister call and never becomes sister dialogue. The final picture holds the dilemma through the original quiet tail; no promotional outro, extra spoken line or artificial answer is added.

These are intentions, not yet synthesized assets or a loudness certificate. Train textures and specific phone cues may require project-level procedural sound design. Audio implementation and listening review belong to their own later stage.

## Storyboard approval boundary

This review approves story order, screen information, shot intentions and recorded-audio coverage. It does not approve a final character sample, rendered motion, sound mix, thumbnail, publication or full MP4. The next stage is visual style. The full original voice, prior approved intake and exact saved storyboard review must be preserved for continuation.
