# Rendering and quality standard

## Contents

- Mandatory delivery contract and scope of hard failures
- Render commands, contact-sheet review and troubleshooting
- Fast visual preflight, QC labels, region annotations, continuity and sound timing

## Mandatory delivery contract

1. Keep `input/voiceover.*` unchanged. Use the complete decoded narration length, including silence. `beats.py` accounts for decoded duration. If the storyboard is too short, extend the picture; never trim, change tempo, or replace narration. `new_project.py` refuses to overwrite an existing project.
2. Use only the active manager stage: `--batch-preview` for a batch; `--review-preview` for the full A/V review. These never create a full-render receipt. When the preview stage is active and begun, `--sheet` or `--qc-only` are diagnostic only. For final output run `node render.mjs --project projects/<slug>` with no preview overrides or `--skip-qc`.
3. The full render validates contiguous shot IDs/timings and dimensions, imports/registration, each rendered frame's runtime and Camera V2 error state, required camera-frame coverage, encoder/concat success, completed sampled visual QC, and decoded MP4 metadata. It produces `build/render_receipt.json` only after checks and source hashes match. `out/render_safety.json` is the status. A failed full render invalidates the old receipt and preserves previous output files as unapproved.
4. `python audio/mix.py --project projects/<slug>` at the authorized final stage verifies the current silent video and sources against the receipt and muxes the exact saved, approved master (no regeneration). The original is not altered; The saved sound review contains its complete lossless float PCM decoded stem (resampled to 48 kHz stereo). Only zero-padding may extend the voice track. Mastering filters, normalization and AAC change the *mixed* waveform, not the source. No `-shortest` truncation. The mixed sample count must match frame-aligned duration. Output is first temporary, then checked and atomically moved to the final path. `out/delivery_safety.json` must be PASS and its media SHA-256 must match the actual final file. Use `--audio-only` only at the active sound stage for audition, even if an old video exists. Audio-only runs report AUDIO_ONLY, not PASS. A previous MP4 may remain after a BLOCKED run; do not deliver it as current.
5. A local hash receipt guards against accidental stale/mixed artifacts; it is not a signature, security boundary against malicious code, or proof of artistic approval. Do not manually fabricate receipts or bypass the renderer. Re-render after changes to any project source file (excluding build/out/production control data and caches). Do not run concurrent production commands on the same project. Legacy silent videos must be rendered anew. Project inputs must be local regular files; symlinks are not supported. Use Python 3.9+; optional `AITRENDS_PYTHON` and `AITRENDS_CHROMIUM` environment variables select installed executables.


Runtime errors, missing registered shots, encoder failure, missing/incomplete mandatory QC, source drift, media duration/stream/frame mismatches and insufficient narration coverage are hard failures. Dark, static or low-contrast shots can be intentional, so pixel heuristics remain REVIEW warnings. Arbitrary scene semantics, artistic quality, motion and perceptual A/V synchronization remain manual review; do not claim these are certified.

## Camera evidence

New world-space shots declare `"camera":{"version":2}` and use the [camera reference](cinematic-camera.md). Required main-camera application and geometric errors are checked for every rendered frame, including frames between pixel-QC samples. Inspect `out/camera_quality.md` and its JSON; camera evidence is also embedded in the saved `visual_quality.json` review. Missing/incomplete required coverage or error-level camera diagnostics block batch/full-preview publication and full-render receipts. Safe-area warnings and intentional crops require visual review. Legacy/custom camera geometry remains `NOT_TESTED`; a camera PASS concerns the observed V2 geometry, not all scene content.

## Review outputs

See the [stage review commands](production-manager.md#review-generation). The batch produces silent `build/batch_preview.mp4`; full review produces `build/review_preview.mp4` with the approved master. Use the saved copy returned by the manager when presenting either for approval.

## Final delivery

**Final render:**
```bash
node render.mjs --project projects/my-video [--workers N] [--format jpeg]
python audio/mix.py --project projects/my-video        # muxes the approved master -> out/<title>.mp4
```
- Workers default to half the CPU threads (max 8). Each worker is a separate Chromium. Lower the count if RAM is short (about 0.6–1.5 GB per worker at 1080p, more at 4K).
- On machines without a GPU (most Linux servers), Chromium uses SwiftShader (`--gl swiftshader`, the default on Linux). On Windows and macOS desktops the GPU is used (`--gl auto`).
- **Speed guide** (frames = seconds × configured fps): measured at 720p on a 2-thread cloud CPU, about 2 frames/s, so a 47 s video took about 10 min. 1080p costs ~2× that, 1440p ~3.5×, 4K ~8×. A modern 8-core desktop is ~3–5× faster, and a GPU helps the 3D shots most. Budget accordingly, and for 10-minute videos at 4K plan for a long or overnight render. Long renders should run in the background (`nohup … &` or a separate terminal) while you poll the log.
- `--format jpeg` speeds up capture (~1.5×) with negligible quality loss.
- **Partial re-render after a fix:** reopen the affected batch, use `--batch-preview`, submit and obtain fresh approval. Full delivery requires a fresh full render receipt; do not manually splice or bypass the gate.
- **Final QC:** Check the current delivery receipt and media hash as defined above; use `ffprobe` for duration and audio presence, then make a contact sheet of the final file with ffmpeg (`-vf fps=1/10,scale=320:-1,tile=6x5`) and look at it.


Current delivery additionally requires Production Manager `DELIVERED`; see [production-manager.md](production-manager.md).

## QC checklist (run on every contact sheet)
- [ ] No `MISSING SHOT` or red `ERROR` frames, and the console printed no shot errors.
- [ ] Each picture matches its `line`, and the key action lands on the key word.
- [ ] Characters are readable: rim light present, staged against brighter areas, not cut off at the edges, not overlapping text.
- [ ] Outfits and screen direction are consistent within a scene, and every character has a contact shadow or is grounded.
- [ ] Moody value structure (mostly dark, 1–3 bright accents), not flat or washed out, and colours come from the mood/style. Walls, furniture, floor and pictures must remain distinguishable.
- [ ] All external skyline/cloud geometry stays strictly inside declared window glass, including during camera movement.
- [ ] Doors, windows, beds and other major fixed props do not appear/disappear without an intentional cut or a physically consistent camera reveal. For connected worlds, verify `out/spatial_continuity.md` has zero issues.
- [ ] Camera movement or intentional locked framing serves the story; atmosphere is used where appropriate.
- [ ] Text is short, inside the safe area, and legible at phone size. Numbers match the narration.
- [ ] Framing variety supports the story; longer holds or repeated framing may be intentional.
- [ ] 9:16: subjects in the middle, nothing important under the captions.
- [ ] Audio: voice clear, music ducked, no SFX pile-ups, final loudness about −14 LUFS.

## Troubleshooting
- **Fonts look like serif defaults** → the `@fontsource` packages are missing. Run `npm ci` in aitrends-2d-studio.
- **`Player failed to boot`** → read the message. Usually it's a JSON syntax error in shots.json/config.json or an import path in a scene. Scene import errors are listed at the end of a render.
- **WebGL or 3D shot black** → add `--gl swiftshader`, and check the console for Three.js errors (a misspelt builder or a missing `return {stage}` in init).
- **Out of memory or crashes at 4K** → use `--workers 1` or `2`, and avoid huge blur amounts on 4K (blur cost scales with resolution).
- **Whisper slow** → use `--model base`. **Script match < 90%** → the wrong script or audio. Ask the user.
- **The video is longer or shorter than the audio** → `story.duration` must equal the last shot's `end`. Correct the shot timing so the picture covers the complete decoded narration; preserve manually authored or approved shot lists before regenerating.
- **PyAV/`av` errors from faster-whisper** → the tools decode audio with ffmpeg themselves, so just ensure ffmpeg is on PATH.
- **Windows paths** → quote paths with spaces. Use `python` (or `py -3`) instead of `python3`.

## Diagnostic visual preflight (no MP4 required)

For a managed project, begin the authorized preview stage first. This does not replace the required A/V review.

```bash
node render.mjs --project projects/<slug> --qc-only
```

Produces `out/visual_quality.json`, `out/visual_quality.md`, and `build/visual_qc/review_contact_sheet.png` if Chromium can render. Full renders run these checks automatically; `--sheet` also generates a QC report. `--skip-qc` cannot be used on a managed production review or full deliverable render. Incomplete sampling blocks the full render; aesthetic REVIEW flags are not automatically fatal.

### What the labels mean

- `PASS`: specified automated check actually ran and found no issue in its **limited scope**.
- `REVIEW`: possible problem or inconsistent metadata; review frames manually.
- `FAIL`: a violated strict constraint, e.g. a declared impossible room transition.
- `NOT_TESTED`: no relevant evidence (no annotated regions, no window helper call, no space map, no action-visual verification, etc.).
- `PARTIALLY_TESTED`: automated checks ran but cannot certify full visual correctness.
- `INCOMPLETE`: visual extraction failed or stopped early. Do not turn it into PASS.

### Accurate wall-furniture contrast checks

If a shot contains both wall and furniture that must be visually separated, annotate their **on-screen** rectangles at shot midpoint:

```json
{
  "id":"s007", "start":24, "end":27,
  "qc":{
    "windowsExpected":true,
    "regions":[
      {"id":"back-wall", "role":"wall", "box":[0.08,0.16,0.30,0.38]},
      {"id":"sofa-seat", "role":"furniture", "box":[0.52,0.48,0.25,0.21]}
    ]
  }
}
```

`box` is `[x,y,width,height]`, normalized to `[0,1]`. Rectangles should cover mostly the **visible surface** rather than the shadow, labels, or silhouette. For moving cameras, use stable regions or omit them (don't invent a PASS).

If `qc.windowsExpected` is true, QC will flag scenes that did not call the shared `drawClippedWindow` helper. A helper call certifies only that **the helper** used a clipping mask. Custom window drawing is **NOT verified** by this evidence.

Built-in indoor locations have a small deterministic separation guard on the wall and floor palettes. Disable per scene by passing `autoSeparateColors:false` to `drawLocation` if intentional monochrome art is required. It does not alter character palettes, grade LUT, or audio.

### Spatial continuity

`story/space-map.json` declares rooms, fixed set pieces and adjacent connections; each storyboard shot declares `shot.space`. If multiple rooms have `connections:[]`, the report marks traversal as **NOT TESTED**. A room whose name implies another setting (e.g. `bathroom` with `location:bedroom`) is **REVIEW**, not PASS. Unmappable room templates are reported; never fake a bathroom being provided by the built-in library.

`out/spatial_continuity.json` and `.md` are external reports. An explicit cut is valid, but is not proof of physical movement. A static graph check cannot reliably verify arbitrary direct Canvas 2D drawing; review the contact sheet and final MP4.

### Sound timing audit

`python audio/mix.py --project projects/<slug> --audio-only` at the sound stage outputs separate `out/audio_timing_qc.json` and `.md`. It records sound cues actually loaded and placed, rejected/missing cues, and event timestamps. `perceptual_visual_sync` remains **NOT TESTED** until a reviewer watches/listens to the rendered video. A valid timestamp alone is not evidence of perfect lip/action sync.


Review the actual contact sheets and motion clips. Do not present a sampled or technical check as complete artistic approval.
