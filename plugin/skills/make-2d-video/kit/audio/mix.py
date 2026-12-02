"""audio/mix.py — build the soundtrack (voice + music + SFX + ambience), duck, master, and mux.

  python audio/mix.py --project projects/my-video --audio-only  # active sound stage
  python audio/mix.py --project projects/my-video               # active final stage, exact approved master

Reads config.json and story/shots.json:
  shot "sfx":  [{"at": 0.2, "name": "whoosh", "gain": -8, "dur": 0.7, "seed": 3, "pitch": 1.0}]  (at = seconds from shot start;
               name may also be a path to your own .wav/.mp3 relative to the project)
  shot "amb":  {"name": "rain", "gain": -20}   ambience bed looped under that shot (0.4 s fades)
  story "music": plan for audio/music.py  (or config.music.file = your own track, looped/trimmed)
Ducking: music −9 dB and ambience −5 dB while the narrator speaks. Master: loudness-normalised to config.loudness (default −14 LUFS).
Sound stage outputs build/mix.wav and a saved review. Final stage muxes the exact approved master into out/<title>.mp4.
"""
import argparse, json, os, re, subprocess, sys, tempfile, shutil
from pathlib import Path
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
from dsp import SR, secs, db, rms_db, place, write_wav, as_stereo, lp
from common import load_audio
import sfx as SFX
import music as MUSIC
import soundbank as BANK
from action_audio import action_cues
from audio_gaps import write_report
from timing_qc import write_timing_qc
from production_safety import preflight, verify_receipt, verify_media, check_sources, report, audio_samples, digest
from production_manager import authorize, verify_context, record_review, delivered, fail, safe_file


def envelope(x, att=0.03, rel=0.45):
    """smoothed voice level 0..1 used to duck the music."""
    mono = np.abs(x).mean(axis=1) if x.ndim == 2 else np.abs(x)
    hop = secs(0.01); frames = np.sqrt(np.add.reduceat(mono ** 2, np.arange(0, len(mono), hop)) / hop)
    lv = np.clip((20 * np.log10(frames + 1e-9) + 50) / 30, 0, 1)
    out = np.zeros_like(lv); a, r = np.exp(-0.01 / att), np.exp(-0.01 / rel); v = 0.0
    for i, s in enumerate(lv):
        v = a * v + (1 - a) * s if s > v else r * v + (1 - r) * s; out[i] = v
    return np.repeat(out, hop)[: len(mono)]


def load_any(path, sr=SR):
    return load_audio(path, sr, mono=False)


def local_audio(project, rel):
    root=Path(project).resolve()
    if Path(rel).is_absolute() or Path(rel).parts[0] in ('production','build','out','.git','node_modules'):
        raise ValueError('Sound asset must be a project-owned source file: '+str(rel))
    return str(safe_file(root,rel))


def final_mux(project, cfg, state, ctx):
    """Publish only the exact approved audio master, never regenerate it on delivery."""
    P=Path(project).resolve()
    video=P/'build/video_silent.mp4'
    verify_receipt(P,video,state)
    master=ctx['approved_audio']
    stem=ctx['approved_sound_files']['build/voice_full.wav']
    if audio_samples(master)!=state['mix_samples'] or audio_samples(stem)!=state['voice']['samples']:
        raise ValueError('Approved audio sample coverage mismatch')
    safe=re.sub(r"[^\w\- ]+", "", cfg.get('title') or 'video').strip().replace(' ','_') or 'video'
    out=P/'out'/f'{safe}.mp4'
    out.parent.mkdir(parents=True,exist_ok=True)
    fd,temp=tempfile.mkstemp(prefix='.unverified-',suffix='.mp4',dir=out.parent); os.close(fd)
    try:
        subprocess.run(['ffmpeg','-y','-v','error','-xerror','-i',str(video),'-i',master,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',temp],check=True)
        media=verify_media(temp,state,audio=True)
        from quality_contract import load_plan,verify_mux,verify_approved_batches,verify_motion_quality
        from audio_sync_contract import strict_plan
        plan=load_plan(P);story=json.load(open(P/'story/shots.json',encoding='utf-8'))
        qc=json.load(open(P/'build/visual_quality.json',encoding='utf-8')) if (P/'build/visual_quality.json').is_file() else {}
        current=verify_motion_quality(P,qc,plan,story,state['fps'])
        verify_approved_batches(P,plan,story,state['fps'],ctx['approved_batch_qc'],current)
        mux_qc=verify_mux(temp,master,cfg.get('loudness',-14)) if strict_plan(plan) else None
        check_sources(P,state); verify_receipt(P,video,state); verify_context(P,ctx)
        for rel, src in ctx['approved_sound_files'].items():
            if rel.startswith('out/'):
                shutil.copyfile(src,P/rel)
        audit=json.load(open(ctx['approved_sound_files']['out/audio_timing_qc.json'],encoding='utf-8'))
        write_timing_qc(P,duration=state['encoded_duration'],placed=audit['placed_cues'],skipped=audit['skipped_cues'],enabled=audit['sfx_enabled'],mix_file=master,video_file=temp,audio_sync_master=audit.get('audio_sync_master'))
        os.replace(temp,out)
        report(P,'delivery_safety','PASS',file=str(out),media=media,voice=state['voice'],
               mix_samples=state['mix_samples'],voice_stem=stem,voice_stem_sha256=digest(stem),
               approved_audio_sha256=digest(master),visual_review_required=True,mux_quality=mux_qc,
               note='Complete approved audio master muxed with no truncation. Technical PASS; actual playback still requires review.')
        delivered(P,ctx,out,media['sha256'])
        print('FINAL VIDEO (technical checks PASS; playback review required): '+str(out))
    finally:
        if os.path.exists(temp): os.unlink(temp)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--project", required=True); ap.add_argument("--video"); ap.add_argument("--no-music", action="store_true"); ap.add_argument("--no-sfx", action="store_true"); ap.add_argument("--out"); ap.add_argument("--audio-only", action="store_true", help="Audition audio without authorizing video delivery")
    a = ap.parse_args(); P = a.project
    from version_guard import verify_installed
    guard = verify_installed(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
    if guard['status'] != 'PASS':
        print(f"[Version Guard] BLOCKED audio mix: {len(guard['issues'])} stale or missing plugin files", file=sys.stderr)
        for problem in guard['issues'][:12]: print("  " + problem['path'] + ": " + problem['reason'], file=sys.stderr)
        sys.exit(3)
    if a.video or a.out or a.no_music or a.no_sfx:
        raise ValueError('Managed production uses fixed output paths and config music/SFX settings; overrides are not allowed')
    global ACTIVE_CONTEXT
    ACTIVE_CONTEXT=authorize(P,'sound' if a.audio_only else 'final')
    report(P,'delivery_safety','IN_PROGRESS')
    cfg = json.load(open(os.path.join(P, "config.json"), encoding="utf-8")); story = json.load(open(os.path.join(P, "story", "shots.json"), encoding="utf-8"))
    state = preflight(P)
    if not state['voice']:
        raise ValueError('No voiceover configured; audio mix requires narration')
    if not a.audio_only:
        final_mux(P,cfg,state,ACTIVE_CONTEXT); return
    total = state['encoded_duration']; n = state['mix_samples']
    voice = load_any(state['voice']['path'])
    if len(voice) != state['voice']['samples'] or len(voice) > n or not np.isfinite(voice).all():
        raise ValueError('Voiceover decode mismatch, invalid values, or narration too long')
    voice = np.pad(voice, ((0, n - len(voice)), (0, 0)))
    os.makedirs(os.path.join(P, 'build'), exist_ok=True)
    # Preserve the complete narration as a separate lossless decoded stem.
    voice_stem = os.path.join(P, 'build', 'voice_full.wav')
    subprocess.run(['ffmpeg','-y','-v','error','-xerror','-i',state['voice']['path'],'-map','0:a:0','-ac','2','-ar',str(SR),'-c:a','pcm_f32le',voice_stem],check=True)
    if audio_samples(voice_stem) != state['voice']['samples']:
        raise ValueError('Narration stem sample count mismatch')
    from audio_sync_contract import strict_plan
    plan = json.load(open(os.path.join(P,'story','production-plan.json'),encoding='utf-8'))
    if strict_plan(plan):
        from sync_mix import mix_sync
        placed, master = mix_sync(P,cfg,story,state,ACTIVE_CONTEXT,plan,voice,voice_stem,load_any,local_audio)
        write_report(P,[])
        write_timing_qc(P,duration=total,placed=placed,skipped=[],enabled=bool(cfg.get('sfx',{}).get('enabled',True)),
                        mix_file=os.path.join(P,'build','mix.wav'),audio_sync_master=master)
        check_sources(P,state);verify_context(P,ACTIVE_CONTEXT)
        record_review(P,ACTIVE_CONTEXT,['build/mix.wav','build/voice_full.wav','out/audio_timing_qc.json','out/audio_timing_qc.md','out/missing_sound_assets.md','out/missing_sound_assets.json'])
        report(P,'delivery_safety','AUDIO_ONLY',voice=state['voice'],mix_samples=n,voice_stem=voice_stem)
        return
    v_rms = rms_db(voice[np.abs(voice).mean(1) > db(-40)]) if np.any(np.abs(voice).mean(1) > db(-40)) else -20
    env = envelope(voice)
    mix = voice.copy()
    # ---- music
    mcfg = cfg.get("music", {}) or {}
    if mcfg.get("enabled", True) and not a.no_music:
        if mcfg.get("file"):
            mus = load_any(local_audio(P, mcfg["file"]))
            if not len(mus): raise ValueError('External music is empty')
            reps = int(np.ceil(n / len(mus))); mus = np.concatenate([mus] * reps)[:n]
            k = min(n, secs(3)); mus[-k:] *= np.linspace(1, 0, k)[:, None]
        else:
            path = os.path.join(P, "build", "music.wav")
            plan = story.get("music") or MUSIC.default_plan(total)
            print(f"generating music: {len(plan)} section(s) — " + ", ".join(f"{s['mood']}@{s.get('intensity', .5)}" for s in plan))
            mus = MUSIC.render_score(plan, total, mcfg.get("seed", 1), mcfg.get("key")); write_wav(path, mus)
        mus = as_stereo(mus)[:n]; mus = np.concatenate([mus, np.zeros((n - len(mus), 2), np.float32)])
        mus *= db(v_rms + mcfg.get("gainDb", -17) - rms_db(mus))
        mus *= db(-9 * env)[:, None]
        mix += mus
    # ---- sfx + ambience
    scfg = cfg.get("sfx", {}) or {}
    sound_gaps = []
    placed_cues = []
    if scfg.get("enabled", True) and not a.no_sfx:
        bed = np.zeros((n, 2), np.float32); hits = np.zeros((n, 2), np.float32); cache = {}
        cues = []
        for s in story["shots"]:
            for c in s.get("sfx", []) or []: cues.append({**c, "t": s["start"] + float(c.get("at", 0))})
            if s.get("amb"):
                am = s["amb"]; ln = s["end"] - s["start"]
                key = (am["name"], am.get("seed", 1)); base = cache.get(key)
                if base is None: base = cache[key] = SFX.make(am["name"], dur=6.0, seed=am.get("seed", 1))
                loop = np.concatenate([base] * int(np.ceil(ln / (len(base) / SR) + 1)))[: secs(ln)]
                f = min(secs(0.4), len(loop) // 2); loop[:f] *= np.linspace(0, 1, f)[:, None]; loop[-f:] *= np.linspace(1, 0, f)[:, None] if f else 1
                place(bed, loop, secs(s["start"]), db(am.get("gain", -20)))
        for c in story.get("sfx", []) or []: cues.append({**c, "t": float(c["t"])})
        # Shot 'actions' are authored alongside animation key moments; sound
        # is timed to those actions without guessing from the narration.
        if scfg.get("autoActions", True):
            derived, missing = action_cues(story["shots"])
            cues.extend(derived)
            sound_gaps.extend(missing)
        for c in sorted(cues, key=lambda v: float(v.get('t', 0))):
            nm = c.get("name", "")
            try:
                if re.search(r"\.(wav|mp3|ogg|flac|m4a)$", nm, re.I):
                    snd = load_any(local_audio(P, nm))
                else:
                    snd = BANK.make(nm, dur=c.get("dur"), seed=c.get("seed"),
                                    pitch=c.get("pitch"), mode=c.get('mode', scfg.get('mode', 'hybrid')))
                pan = float(c.get('pan', 0))
                if abs(pan) > 0.001:
                    pan = np.clip(pan, -1, 1)
                    snd = snd.copy()
                    snd[:, 0] *= np.cos((pan + 1) * np.pi / 4) * 1.41421356237
                    snd[:, 1] *= np.sin((pan + 1) * np.pi / 4) * 1.41421356237
                stamp=float(c["t"])
                if not (0<=stamp<total):
                    sound_gaps.append({'shot':c.get('shot','?'),'action':c.get('source','manual cue'),
                                       'missing':nm,'fallback':'cue skipped','reason':'cue timestamp outside video duration'})
                    continue
                place(hits, snd, secs(stamp), db(c.get("gain", -8)))
                placed_cues.append({'name':nm,'t':round(stamp,4),'shot':c.get('shot','?'),
                                    'source':c.get('source','manual'),'gain_db':c.get('gain',-8)})
            except (KeyError, ValueError, FileNotFoundError) as e:
                sound_gaps.append({'shot': c.get('shot','?'), 'action': c.get('source','manual cue'),
                                   'missing': nm, 'fallback': 'cue skipped', 'reason': str(e)})
        bed *= db(-5 * env)[:, None]
        g = db(scfg.get("gainDb", -6) + (v_rms + 18))   # SFX levels are relative to the voice level
        mix += (hits + bed) * g
        print(f"sfx: {len(cues)} cue(s), ambience on {sum(1 for s in story['shots'] if s.get('amb'))} shot(s)")
    # The sound-gaps report is a separate document, never a visual overlay.
    gap_report = write_report(P, sound_gaps)
    print(f"audio gaps: {gap_report['missing_count']} — out/missing_sound_assets.md")
    # ---- master: gentle high-pass, soft clip, loudness normalise with ffmpeg
    mix = mix - lp(mix, 25)
    peak = np.abs(mix).max()
    if peak > 0.95: mix = np.tanh(mix / peak * 1.2) / np.tanh(1.2) * 0.95
    raw = os.path.join(P, "build", "mix_raw.wav"); write_wav(raw, mix)
    out_wav = os.path.join(P, "build", "mix.wav"); lufs = cfg.get("loudness", -14)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", raw, "-af", f"loudnorm=I={lufs}:TP=-1.5:LRA=11", "-ar", str(SR), out_wav], check=True)
    print(f"wrote {out_wav}  ({total:.1f}s, target {lufs} LUFS)")
    if audio_samples(out_wav) != n:
        raise ValueError('Mastered audio sample count mismatch; refusing mux')
    check_sources(P, state)
    timing_report=write_timing_qc(P,duration=total,placed=placed_cues,skipped=sound_gaps,
                                  enabled=bool(scfg.get('enabled',True)),mix_file=out_wav,video_file=None)
    verify_context(P,ACTIVE_CONTEXT)
    record_review(P,ACTIVE_CONTEXT,['build/mix.wav','build/voice_full.wav','out/audio_timing_qc.json','out/audio_timing_qc.md','out/missing_sound_assets.md','out/missing_sound_assets.json'])
    report(P,'delivery_safety','AUDIO_ONLY',voice=state['voice'],mix_samples=n,voice_stem=voice_stem)
    print(f"audio timing QC: {timing_report['status']} — out/audio_timing_qc.md")
    print('AUDIO ONLY — submit and obtain explicit approval before proceeding')


ACTIVE_CONTEXT=None

if __name__ == "__main__":
    project = None
    try:
        # Mark an attempted delivery invalid until the new result passes. Existing final files are retained.
        if '--project' in sys.argv:
            project = sys.argv[sys.argv.index('--project')+1]

        main()
    except (Exception, SystemExit) as e:
        if project and Path(project).is_dir() and ACTIVE_CONTEXT and not (isinstance(e,SystemExit) and e.code==0):
            report(project,'delivery_safety','BLOCKED',reason=str(e),note='No new final video approved; previous files may remain.')
            try: fail(project,ACTIVE_CONTEXT,str(e))
            except Exception as state_error: print('State update failed: '+str(state_error),file=sys.stderr)
        if isinstance(e, SystemExit): raise
        print('DELIVERY BLOCKED: '+str(e), file=sys.stderr)
        sys.exit(2)
