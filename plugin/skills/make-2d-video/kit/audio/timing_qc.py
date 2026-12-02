"""Event-based audio audit: actual planned placements, not claimed perceptual sync.
Writes separate documents; cannot analyze human speech or action pixels.
"""
import json
from pathlib import Path
from math import isfinite


def write_timing_qc(project, *, duration, placed, skipped, enabled, mix_file=None, video_file=None, audio_sync_master=None):
    root = Path(project) / 'out'
    root.mkdir(parents=True, exist_ok=True)
    invalid = [x for x in placed if not isfinite(float(x['t'])) or float(x['t']) < 0 or float(x['t']) >= duration]
    status = 'NOT_TESTED' if not enabled or not placed else ('REVIEW' if skipped or invalid else 'PARTIALLY_TESTED')
    payload = {
        'schema': 'aitrends.audio-timing-qc.v1',
        'status': status,
        'sfx_enabled': bool(enabled),
        'duration_seconds': round(float(duration), 4),
        'placed_count': len(placed),
        'skipped_count': len(skipped),
        'placed_cues': placed,
        'skipped_cues': skipped,
        'checks': [
            {'id': 'cue_placement', 'status': 'NOT_TESTED' if not enabled or not placed else 'REVIEW' if skipped else 'PASS',
             'method': 'mix.py successfully loaded and placed authored cues'},
            {'id': 'event_time_bounds', 'status': 'NOT_TESTED' if not placed else 'FAIL' if invalid else 'PASS',
             'method': 'event timestamps within storyboard duration'},
            {'id': 'perceptual_visual_sync', 'status': 'NOT_TESTED',
             'method': 'not inferred from text timing or file presence; requires viewing the actual video'},
            {'id': 'audible_mix_quality', 'status': 'NOT_TESTED',
             'method': 'no subjective listening test performed'},
        ],
        'audio_mix_exists': bool(mix_file and Path(mix_file).is_file()),
        'final_video_exists': bool(video_file and Path(video_file).is_file()),
        'caveat': 'A cue placed at the declared time is NOT proof that a visible action occurred at that time.',
    }
    if audio_sync_master is not None:
        payload['audio_sync_master']=audio_sync_master
    (root/'audio_timing_qc.json').write_text(json.dumps(payload, indent=2, ensure_ascii=False)+'\n',encoding='utf-8')
    lines = ['# Audio Timing QC - separate from video','',
             f"Status: **{status}** | Placed cues: **{len(placed)}** | Skipped: **{len(skipped)}**",'',
             '| Check | Status |','|---|---|']
    lines += [f"| {c['id']} | {c['status']} |" for c in payload['checks']]
    lines += ['', 'A declared time is not proof of perceptual audio/visual synchronization.',
              'No QC text is drawn onto the video.', '']
    if placed:
        lines += ['| Shot | Time (s) | Effect | Source |','|---|---:|---|---|']
        for c in placed[:200]:
            lines += [f"| {str(c.get('shot','?')).replace('|','/')} | {c['t']} | {str(c.get('name','?')).replace('|','/')} | {str(c.get('source','?')).replace('|','/')} |"]
    (root/'audio_timing_qc.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
    return payload
