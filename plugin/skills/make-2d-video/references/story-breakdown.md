# Timeline and story breakdown

## Build the timing data

Run from the verified writable studio with `storyboard` begun in Production Manager. Use the actual copied script path in `config.json`.

- Timestamped script: `python tools/parse_script.py --project projects/<slug> --script projects/<slug>/input/script.<ext>` (SRT, VTT, JSON segments/words, or timestamped TXT). If no timestamps are found, use the plain-script route.
- Plain text: `python tools/transcribe.py --project projects/<slug> --script projects/<slug>/input/script.txt --model small`. Require at least 90% script matching; below this, stop and ask about the mismatch. Keep the user's exact words and flag estimated timings.
- No script: `python tools/transcribe.py --project projects/<slug> --model small` (`base` for speed, `large-v3` for difficult audio). First use may download the model.
- Inspect `timeline/transcript.txt` and `timeline/words.json`; check the timing against the complete narration, including silence. Run `python tools/beats.py --project projects/<slug>` to create a beat sheet and draft shot list. Do not overwrite an existing approved shot list using `--force` without review.

## Arabic and multilingual timing

Use `--lang ar` for Arabic speech or omit for auto-detection. Word matching uses Unicode and Arabic normalization only for comparison, never displayed text. `wordTime` uses exact normalized Arabic matching and retains Latin prefix lookup compatibility and returns null when absent; no empty token matches. `words.json` labels ASR, script-matched, user-provided and estimated times. ASR matches are not guaranteed ground truth; review timing especially when script tokens are interpolated. A numeric `wordTime` result does not certify its provenance; check the timing labels in `words.json` and verify critical sync cues against the original recording. Captions containing Arabic are rendered as full RTL phrases with native browser shaping and bidi handling, with no individual-word highlight; mixed text is preserved. Ensure a system Arabic font (Noto Sans Arabic, Noto Naskh Arabic, DejaVu Sans, Arial) is available. No font binaries are bundled. Arabic ASR accuracy and Arabic artistic typography still require actual voice/video review.

## Creative breakdown

Read the whole transcript twice. Then write `story/bible.md` (short, practical):
- **Logline and tone** (wonder / suspense / comedy / drama), plus who "you" is if the script is in second person.
- **Cast table.** For each recurring character: id, role, outfit `{top, color, head, headColor, face, legs, gloves, kid}`, signature colour, personality, and the expressions they use most. Every recurring character gets exactly ONE distinct saturated signature item (style-bible.md, Characters). Put the outfits in `scenes/cast.js`.
- **Locations (sets).** For each: name, mood (`day|golden|dusk|night|storm|interiorWarm|interiorCool|void`), where the key light comes from, the window/view, 3–6 signature props, and the layers (sky → far → mid → floor → foreground).
- **Motifs:** recurring visual devices tied to the story, such as a frozen-droplets look for slowed time, a corner multiplier badge, a heartbeat line, or a colour that marks a power.
- **Act / music plan:** sections with a mood and intensity (sound-design.md).

Then draft `story/shots.json` for the active storyboard review (schema in engine-api.md, story/shots.json). For every shot set:
`id, start, end, line, scene` (one concrete sentence describing the picture, e.g. "OTS: blurred Jake shoulder fg, Max at the window, rain, slow push"), `set`, `bars`, `in` (transition), and `notes`. Record sound intent in notes; follow [stage ownership](production-manager.md#dependency-scopes-and-revisions) for implemented `actions`, `qc`, `sfx` and `amb` metadata.

Pacing rules:
- Shots are **contiguous**: each `end` equals the next `start`. The first starts at 0 and the last ends at `duration`, which must cover the complete decoded voiceover duration (an optional tail of about 1.5 s may be added).
- Cut on phrase boundaries. Start a shot **0.1–0.2 s before** the phrase it illustrates.
- Target a **median of 2–3.5 s**. Fast action: 0.8–2 s cuts (split one phrase into several shots). Emotional or dialogue holds: 4–8 s. Use longer holds only when the story justifies them.
- Orient the viewer when a new location needs it; choose the framing that serves the opening, including close-ups if the geography is already clear.
- Expect roughly **15–25 shots per minute** of narration.

Give the user a 5–10 line summary of cast, locations, shots and visual highlights. Return to the master skill for approval before style development.


## Mandatory semantic production plan (v060 development)

After aligning the original recording and writing the draft storyboard, author a semantic proposal using [Native Production Planner](native-production-planner.md). Run the manager `plan --proposal <file>` in the begun storyboard. Submit the complete storyboard plus proposal and compiled plan; show the exact saved review files and obtain explicit user approval before style or animation. Plan validation checks intent and timeline, not actual geometry or artistic quality.
