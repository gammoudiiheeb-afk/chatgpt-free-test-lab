#!/usr/bin/env python3
"""Read-only waveform and presentation-timeline audit for If Invers' Short.

This is objective timing evidence. It is not a perceptual playback certificate.
The report is always outside the production project and cannot grant approval.
"""
import argparse
import hashlib
import json
import subprocess
import tempfile
from fractions import Fraction
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 48000
VOICE_SHA = "8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905"
TIMELINE_SHA = "af51e8ec0ec9d95fe4ae0fe43cbece435cff94a287acfe8bc073f6d994791b5a"
VOICE_SAMPLES = 2803200
FRAME_COUNT = 1402
FPS = 24
MASTER_SAMPLES = 2804000


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def invoke(args):
    p = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode:
        raise RuntimeError(f"{args[0]} failed: " + p.stderr.decode(errors="replace")[-1200:])
    return p.stdout


def decoded(path):
    data = invoke(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", str(path),
                   "-map", "0:a:0", "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"])
    if not data or len(data) % 8:
        raise ValueError("Empty or incomplete decoded stereo PCM")
    values = np.frombuffer(data, dtype="<f4").reshape(-1, 2)
    if not np.isfinite(values).all():
        raise ValueError("Decoded PCM contains nonfinite samples")
    return values


def normalized_offset(reference, observed, start, end, search_seconds=.025):
    """Find the best signed sample offset with normalized FFT correlation.

    A positive lag means the observed waveform occurs later than the reference.
    The search stays within 25ms: this detects drift without matching other speech.
    """
    a, b = round(start * RATE), round(end * RATE)
    extent = round(search_seconds * RATE)
    if a < extent or b + extent > min(len(reference), len(observed)):
        raise ValueError("Alignment window extends outside common PCM")
    x = reference[a:b].mean(axis=1, dtype=np.float64)
    y = observed[a - extent:b + extent].mean(axis=1, dtype=np.float64)
    x -= x.mean()
    norm = float(np.dot(x, x))
    if norm / len(x) < 1e-9:
        raise ValueError("Alignment window has insufficient signal")
    n = len(x)
    fft_size = 1 << (len(x) + len(y) - 2).bit_length()
    dots = np.fft.irfft(np.fft.rfft(y, fft_size) * np.fft.rfft(x[::-1], fft_size), fft_size)
    dots = dots[n - 1:n + 2 * extent]
    sy = np.concatenate(([0.], np.cumsum(y)))
    sy2 = np.concatenate(([0.], np.cumsum(y * y)))
    sums = sy[n:] - sy[:-n]
    squares = sy2[n:] - sy2[:-n]
    denom = np.sqrt(norm * np.maximum(squares - sums * sums / n, 1e-30))
    correlations = dots / denom
    index = int(np.argmax(correlations))
    lag = index - extent
    return {"start_seconds": start, "end_seconds": end,
            "lag_samples": lag, "lag_milliseconds": 1000 * lag / RATE,
            "correlation": float(correlations[index])}


def alignments(reference, observed):
    # Opening, before/after each part boundary, central reveal and final question.
    windows = [(0.1, 1.35), (6.0, 9.0), (21.8, 24.8), (25.65, 27.2),
               (33.2, 36.5), (43.8, 45.6), (46.0, 48.0), (48.3, 49.7),
               (51.8, 53.5), (55.8, 58.3)]
    return [normalized_offset(reference, observed, a, b) for a, b in windows]


def probe(path):
    return json.loads(invoke(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)]))


def expected_native_master(original, config, scratch):
    """Independently reproduce the verified v0.5.1 voice-only mastering chain.

    These are analysis files outside the project. The delivered master is never
    replaced. Complete decoded PCM equality tests the actual native output.
    """
    scratch = Path(scratch)
    scratch.mkdir(parents=True, exist_ok=True)
    padded = np.pad(original, ((0, MASTER_SAMPLES - len(original)), (0, 0)))
    sos = signal.butter(2, 25, btype="lowpass", fs=RATE, output="sos")
    low = signal.sosfilt(sos, padded, axis=0).astype(np.float32)
    mixed = padded - low
    peak = float(np.abs(mixed).max())
    softclip = peak > .95
    if softclip:
        mixed = np.tanh(mixed / peak * 1.2) / np.tanh(1.2) * .95
    loudnorm = f"loudnorm=I={config.get('loudness', -14)}:TP=-1.5:LRA=11"
    with tempfile.TemporaryDirectory(prefix="expected-native-master-", dir=scratch) as folder:
        raw, mastered = Path(folder) / "raw.wav", Path(folder) / "master.wav"
        wavfile.write(raw, RATE, (np.clip(mixed, -1, 1) * 32767).astype(np.int16))
        invoke(["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror", "-i", str(raw),
                "-af", loudnorm, "-ar", str(RATE), str(mastered)])
        expected = decoded(mastered)
    description = {"runtime_chain": "aiTrends 0.5.1 original-voice-only mastering",
        "steps": ["Preserve original decoded 48kHz stereo PCM and zero-pad to the frame-aligned sample count.",
                  "Subtract a second-order causal Butterworth lowpass at25Hz using float32 sosfilt output.",
                  "Apply the native tanh soft clip only when the pre-master peak exceeds0.95.",
                  "Quantize to PCM16 with clip(-1,1), multiply32767 and int16 conversion.",
                  "Run native single-pass FFmpeg loudnorm and return to48kHz PCM16."],
        "pre_softclip_peak": peak, "softclip_triggered": softclip,
        "loudnorm_filter": loudnorm, "expected_samples": len(expected),
        "expected_decoded_pcm_sha256": hashlib.sha256(expected.tobytes()).hexdigest()}
    return expected, description


def listening_excerpts(source, report_path, stage):
    excerpt_dir = Path(report_path).resolve().parent / "listening-excerpts"
    excerpt_dir.mkdir(parents=True, exist_ok=True)
    excerpts = []
    for name, start, end in [("beginning", 0., 6.), ("middle", 28., 36.), ("ending", 48., 58.4)]:
        output = excerpt_dir / f"{stage}_{name}_{round(start * 1000):05d}_{round(end * 1000):05d}.mp3"
        invoke(["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror", "-ss", str(start),
                "-i", str(source), "-t", str(end - start), "-map", "0:a:0", "-vn",
                "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "96k", str(output)])
        excerpts.append({"name": name, "source_start_seconds": start, "source_end_seconds": end,
                         "path": str(output), "size_bytes": output.stat().st_size,
                         "source_kind": "saved_audio_master" if stage == "sound" else stage + "_media",
                         "purpose": "Small audio excerpt for optional perceptual listening; not delivery audio."})
    return excerpts


def audit(a, result):
    project = Path(a.project).resolve()
    config = json.loads((project / "config.json").read_text())
    source = project / config["voiceover"]
    timeline = project / "timeline/words.json"
    if digest(source) != VOICE_SHA or digest(timeline) != TIMELINE_SHA:
        raise ValueError("Original narration or approved word timeline changed")
    words = json.loads(timeline.read_text())["words"]
    original = decoded(source)
    if len(original) != VOICE_SAMPLES:
        raise ValueError("Original narration sample coverage changed")
    if config["fps"] != FPS or config["aspect"] != "9:16" or config["resolution"] != "1080p":
        raise ValueError("Unexpected delivery configuration")
    result["source"] = {"sha256": VOICE_SHA, "timeline_sha256": TIMELINE_SHA,
                        "decoded_rate": RATE, "channels": 2, "samples": len(original),
                        "duration_seconds": len(original) / RATE, "word_count": len(words),
                        "last_word": words[-1], "original_tail_seconds": 58.4 - words[-1]["end"]}
    if a.source_only:
        result["status"] = "SOURCE_ONLY"
        return
    if not all([a.voice_stem, a.master]):
        raise ValueError("Audio audit requires --voice-stem and --master")
    if config.get("music", {}).get("enabled", True) or config.get("sfx", {}).get("enabled", True):
        raise ValueError("This revision requests the original voice without new generated music/SFX")
    stem = decoded(a.voice_stem)
    if stem.shape != original.shape or not np.array_equal(stem, original):
        raise ValueError("Saved lossless voice stem differs from the complete decoded original")
    result["voice_stem"] = {"sha256": digest(a.voice_stem), "samples": len(stem),
                            "exact_decoded_original": True}
    master = decoded(a.master)
    if len(master) != MASTER_SAMPLES:
        raise ValueError("Approved master is not the exact frame-aligned duration")
    before_mux = alignments(original, master)
    result["master"] = {"sha256": digest(a.master), "samples": len(master),
                        "duration_seconds": len(master) / RATE,
                        "picture_extension_samples": MASTER_SAMPLES - VOICE_SAMPLES,
                        "source_alignment_windows": before_mux,
                        "raw_waveform_note": "Raw correlation can change with native filtering and dynamic loudness normalization; timing lag remains checked separately."}
    if any(abs(v["lag_samples"]) > 48 for v in before_mux):
        raise ValueError("Master has a temporal offset from original narration")
    expected, chain = expected_native_master(original, config, Path(a.report).resolve().parent)
    if expected.shape != master.shape:
        raise ValueError("Expected native master sample coverage differs from actual master")
    difference = expected - master
    exact = bool(np.array_equal(expected, master))
    expected_windows = alignments(expected, master)
    result["master"]["expected_native_processing"] = {**chain,
        "actual_decoded_pcm_sha256": hashlib.sha256(master.tobytes()).hexdigest(),
        "exact_decoded_pcm": exact,
        "different_sample_values": int(np.count_nonzero(difference)),
        "different_stereo_frames": int(np.count_nonzero(np.any(difference != 0, axis=1))),
        "maximum_absolute_error": float(np.abs(difference).max()),
        "alignment_windows": expected_windows}
    if not exact or any(v["lag_samples"] != 0 for v in expected_windows):
        raise ValueError("Actual master does not exactly match independently reproduced native processing")
    result["stage"] = "sound" if not a.video else ("preview" if a.expected_width == 540 else "final")
    if not a.video:
        result["media_timing_verified"] = False
        result["scope"] = "Complete original narration, exact lossless decoded stem and mastered-audio waveform alignment only."
        if a.write_listening_excerpts:
            result["listening_excerpts"] = listening_excerpts(a.master, a.report, "sound")
        result["status"] = "PASS"
        return
    if (a.expected_width, a.expected_height) not in [(540, 960), (1080, 1920)]:
        raise ValueError("This audit supports the native half-scale preview or full-resolution final only")
    media = probe(a.video)
    video = [s for s in media["streams"] if s["codec_type"] == "video"]
    audio = [s for s in media["streams"] if s["codec_type"] == "audio"]
    if len(video) != 1 or len(audio) != 1:
        raise ValueError("Expected exactly one picture and one audio stream")
    v, s = video[0], audio[0]
    if (v.get("width"), v.get("height")) != (a.expected_width, a.expected_height):
        raise ValueError("Picture dimensions do not match the requested audit stage")
    if float(Fraction(v["avg_frame_rate"])) != FPS or int(v.get("nb_frames", -1)) != FRAME_COUNT:
        raise ValueError("Unexpected frame rate or frame count")
    if abs(float(v.get("start_time", 0))) > .001 or abs(float(s.get("start_time", 0))) > .002:
        raise ValueError("Audio and picture must start at presentation time zero")
    stamps = json.loads(invoke(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_frames",
        "-show_entries", "frame=best_effort_timestamp_time", "-of", "json", str(a.video)]))["frames"]
    if len(stamps) != FRAME_COUNT:
        raise ValueError("Incomplete decoded picture timeline")
    errors = [abs(float(f["best_effort_timestamp_time"]) - i / FPS) for i, f in enumerate(stamps)]
    if max(errors) > .000002:
        raise ValueError("Picture timestamps contain a gap or repeated frame interval")
    final = decoded(a.video)
    if len(final) < VOICE_SAMPLES or abs(len(final) - MASTER_SAMPLES) > 1026:
        raise ValueError("Final AAC coverage truncates the narration or drifts from picture")
    if float(s["duration"]) + 1 / RATE < VOICE_SAMPLES / RATE:
        raise ValueError("Audio container duration truncates original narration")
    if abs(float(v["duration"]) - FRAME_COUNT / FPS) > .001:
        raise ValueError("Picture duration mismatch")
    if abs(float(s["duration"]) - FRAME_COUNT / FPS) > 1024 / RATE + .001:
        raise ValueError("Audio presentation duration mismatch")
    after_mux = alignments(master, final)
    if any(abs(v["lag_samples"]) > 48 or v["correlation"] < .99 for v in after_mux):
        raise ValueError("Final encoded voice differs in timing from approved master")
    result["media_timing_verified"] = True
    result["media"] = {"sha256": digest(a.video), "width": a.expected_width, "height": a.expected_height,
        "frames": FRAME_COUNT, "fps": FPS, "decoded_frames": len(stamps),
        "maximum_frame_pts_error_seconds": max(errors), "video_start_seconds": float(v.get("start_time", 0)),
        "audio_start_seconds": float(s.get("start_time", 0)), "video_duration_seconds": float(v["duration"]),
        "audio_duration_seconds": float(s["duration"]), "decoded_audio_samples": len(final),
        "encoder_tail_samples": len(final) - MASTER_SAMPLES, "master_alignment_windows": after_mux}
    if a.write_listening_excerpts:
        result["listening_excerpts"] = listening_excerpts(a.video, a.report, result["stage"])
    result["status"] = "PASS"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", required=True)
    ap.add_argument("--voice-stem")
    ap.add_argument("--master")
    ap.add_argument("--video")
    ap.add_argument("--expected-width", type=int, default=1080)
    ap.add_argument("--expected-height", type=int, default=1920)
    ap.add_argument("--report", required=True)
    ap.add_argument("--source-only", action="store_true")
    ap.add_argument("--write-listening-excerpts", action="store_true")
    a = ap.parse_args()
    output = Path(a.report).resolve()
    if output.is_relative_to(Path(a.project).resolve()):
        raise ValueError("The audit report must be outside the production project")
    result = {"schema": "if-invers.original-audio-sync.v1", "status": "IN_PROGRESS",
              "scope": "Objective decoded voice fidelity, waveform alignment and presentation timestamps.",
              "perceptual_playback_review": "NOT_TESTED",
              "limitations": ["Word timing is preserved from the existing ASR timeline; this does not re-align or certify ASR accuracy.",
                              "Waveform timing and presentation timestamps do not certify perceived acting or lip synchronization.",
                              "Native mastering changes the raw waveform; exact independently reconstructed native PCM is the mastering-fidelity gate.",
                              "The AAC waveform can differ slightly from its approved PCM master due to encoding."]}
    try:
        audit(a, result)
    except Exception as e:
        result["status"] = "FAIL"
        result["error"] = str(e)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"status": result["status"], "report": str(output), "error": result.get("error")}))
    return 1 if result["status"] == "FAIL" else 0


if __name__ == "__main__":
    raise SystemExit(main())
