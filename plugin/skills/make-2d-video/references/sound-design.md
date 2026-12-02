# Sound design

`audio/mix.py` builds the soundtrack from `story/shots.json`. It ducks the music −9 dB and ambience −5 dB under the voice and normalises the master to −14 LUFS (YouTube), or `config.loudness`.

**Music plan** (`"music"` in shots.json): contiguous sections with a mood and intensity (0–1; higher adds pulse, arps and drums). Moods: `mystery, tension, action, wonder, hopeful, sad, triumph, playful, calm, dark, epic`. Change sections at story turns (the title card, a discovery, danger, the climax, the resolution, the science segment), typically every 30–90 s. Audition with `python audio/music.py --mood tension --dur 20 --out test.wav`. To use the user's own track, set `config.music.file = "audio/music.mp3"` (it loops or trims and fades the end). Set `config.music.gainDb` (default −17 relative to the voice) for a louder or quieter bed. The generated music is a serviceable ambient/cinematic bed. For premium results, suggest the user's own licensed track.

**SFX cues** (per shot `"sfx": [{"at": 0.3, "name": "whoosh", "gain": -8}]`, where `at` is seconds from the shot start; optional `dur`, `seed`, `pitch`; `name` can also be a path to the user's own WAV/MP3). Library (`python audio/sfx.py --list`, audition all with `--demo build/sfx_demo`):
`whoosh, swish, impact, hit, riser, slowmo, freeze, tick, clock, heartbeat, pop, blip, counter, ding, shimmer, stinger, footstep, kick, whistle, carpass, phonebuzz, phonering, cheer, applause, murmur, rain, thunder, wind, roomtone, city, hum, powerup, glitch, flash, buzz`.
Conventions: `whoosh`/`swish` on camera whips and fast moves. `pop`/`blip` when graphics appear, `counter` under ticking numbers. `riser` 1–2 s before a big reveal, then `impact`/`stinger` on it. `slowmo` going into slow motion, `freeze` on time-stop. `ding`/`shimmer` for realisations and powers. `hit`/`kick`/`footstep` on contact. Gains: subtle UI −12 to −16, normal −6 to −10, big moments −3 to −6. Don't stack more than ~2 cues at the same instant, and leave dialogue clear.

**Ambience beds** (per shot `"amb": {"name": "rain", "gain": -20}`; looped with 0.4 s fades): `rain, wind, city, roomtone, murmur, hum`. Use them on most shots for a continuous world, at −18 to −28.



## Built-in recorded-to-file SFX bank and action-to-audio synchronization

The plugin bundles **23 small compressed Ogg files** in `kit/audio/soundbank/` (original generated/baked effects; not imported field recordings). The default hybrid resolver `audio/soundbank.py` uses those files if a matching name exists and otherwise calls the original procedural generator. No network or API calls. No effects or music are changed in existing projects unless you declare new cues. For the available list run `python audio/soundbank.py --list`.

**Direct cue (per shot):**

```json
"sfx": [{"at": 0.3, "name": "door_open", "gain": -9, "pan": -0.2},
        {"at": 1.2, "name": "cup_pickup", "gain": -12}]
```

**Preferred action-linked cues:** Declare the animation event in the same shot, with the same shot-relative timestamp. Codex is responsible for accurately aligning timestamps to the actual visual motion. The mixer does NOT infer events from narration or video pixels.

```json
"actions": [
  {"type": "door.open", "at": 0.45},
  {"type": "walk", "start": 0.8, "end": 2.55, "surface": "wood", "stepInterval": 0.44},
  {"type": "cup.pickup", "at": 2.70}
]
```

Built-in action types: `door.open`, `door.close`, `door.knock`, `cup.pickup`, `cup.place`, `glass.break`, `glass.tink`, `keys.jingle`, `chair.sit`, `chair.scrape`, `cloth.rustle`, `paper.flip`, `light.switch`, `phone.tap`, `keyboard.tap`, `water.pour`, `water.splash`, `person.fall`, `arm.swish`, `walk`, `run`. Supported walking surfaces: `wood`, `tile`, `stone`, `grass`. Footsteps use their explicit start/end/stepInterval, not frame guesswork.

**Compatibility and options:**
- Original `sfx` and `amb` fields work as before, including custom `.wav`, `.mp3`, `.ogg` etc paths relative to the project.
- `sfx.mode` can be `hybrid` (default), `sample`, or `procedural`; `sample:door_open` and `procedural:footstep` explicitly select one source. Existing `pop`, `whoosh`, `rain`, etc use the original generator unless new packaged clips share that name.
- `sfx.autoActions` defaults to `true`; set false to disable action-derived sounds. Prevent duplicates: do not put the same event in both `actions` and `sfx`.
- Optional cue `pan` goes from −1 (left) to +1 (right), `gain` is in dB. Voice-over remains dominant through existing gain staging, music and ambience ducking, and LUFS normalization.
- If a surface or action sound is unavailable, `out/missing_sound_assets.json` and `.md` contain the event, time and fallback. They are independent files, never video overlays. Unmapped actions are left silent, not replaced with inappropriate sound guesses.
- Sound bank files are algorithmically modeled, original 32 kHz mono Ogg samples, decoded/resampled to 48 kHz stereo by ffmpeg. **They are not actual recordings** and may still sound stylized. Real-world recordings from Kenney CC0 or similar can be selected and licensed for a future pack update when asset retrieval and review are available.

**Audio QA:** Confirm the sound falls at the object contact frame, avoid excessive events, retain the submitted narration unchanged, and listen to the final video on headphones before publishing. Do not edit the plugin while making user videos; update the project storyboard and media only.


## Native frame-synchronized audio (M007)

See [Audio-Visual Synchronization](audio-visual-sync.md) for the strict opt-in plan, applied-frame contact events, adaptive ducking and measured mastering. Do not combine the legacy cue fields above with strict audio_sync.
