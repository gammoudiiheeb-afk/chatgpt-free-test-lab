"""Write standalone missing-sound reports, never draw technical warnings on video."""
import json
from pathlib import Path


def write_report(project, gaps):
    dst = Path(project) / 'out'
    dst.mkdir(parents=True, exist_ok=True)
    payload = {'missing_count': len(gaps), 'items': gaps, 'note': 'Sound notes are separate from the MP4.'}
    (dst/'missing_sound_assets.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n', encoding='utf-8')
    lines = ['# Missing sound assets', '', f'Items: {len(gaps)}', '']
    if not gaps: lines.append('No unhandled sound events or missing effects were reported.')
    for x in gaps:
        lines += [f"- Shot **{x.get('shot','?')}**, action **{x.get('action','?')}**: "
                  f"{x.get('missing','?')} — {x.get('reason','?')}; fallback: {x.get('fallback','none')}"]
    (dst/'missing_sound_assets.md').write_text('\n'.join(lines)+'\n', encoding='utf-8')
    return payload
