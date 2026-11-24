"""Produce deterministic, precisely timed SFX cues from storyboard action metadata.

Audio event declarations are grounded in the authored shot timeline, not guessed
from the rendered video. The same shot can then drive both 2D animation and sound.

Per shot example:
  "actions": [
    {"type":"door.open", "at":1.2},
    {"type":"walk", "start":1.5,"end":3.1,"surface":"wood","stepInterval":0.43},
    {"type":"cup.pickup", "at":3.2}
  ]
"""

ACTIONS = {
    'door.open': 'door_open',
    'door.close': 'door_close',
    'door.knock': 'door_knock',
    'cup.pickup': 'cup_pickup',
    'cup.place': 'cup_place',
    'glass.break': 'glass_break',
    'glass.tink': 'glass_tink',
    'keys.jingle': 'keys_jingle',
    'chair.sit': 'chair_sit',
    'chair.scrape': 'chair_scrape',
    'cloth.rustle': 'cloth_rustle',
    'paper.flip': 'paper_flip',
    'light.switch': 'light_switch',
    'phone.tap': 'phone_tap',
    'keyboard.tap': 'keyboard_tap',
    'water.pour': 'water_pour',
    'water.splash': 'water_splash',
    'person.fall': 'body_fall',
    'arm.swish': 'arm_swish',
}
SURFACES = {'wood', 'tile', 'stone', 'grass'}


def action_cues(shots, *, event_cap=3000):
    """Return (cues, gaps) where cues contain absolute timestamp `t`."""
    cues, gaps = [], []
    for shot in shots:
        shot_id = shot.get('id', '?')
        shot_start, shot_end = float(shot['start']), float(shot['end'])
        shot_len = shot_end - shot_start
        if shot_len <= 0: continue
        for index, action in enumerate(shot.get('actions', []) or []):
            kind = str(action.get('type', '')).strip().lower().replace('_', '.')
            if kind in {'walk', 'run'}:
                surface = str(action.get('surface', 'wood')).lower()
                if surface not in SURFACES:
                    gaps.append({'shot': shot_id, 'action': kind, 'missing': 'footstep_' + surface,
                                 'fallback': 'footstep_wood', 'reason': 'surface unavailable in packaged bank'})
                    surface = 'wood'
                start = float(action.get('start', action.get('at', 0)))
                end = float(action.get('end', shot_len))
                interval = float(action.get('stepInterval', 0.30 if kind == 'run' else 0.46))
                if interval <= 0.15 or interval > 1.5:
                    gaps.append({'shot': shot_id, 'action': kind, 'missing': 'valid stepInterval',
                                 'fallback': '0.46s' , 'reason': 'step interval out of bounds'})
                    interval = 0.30 if kind == 'run' else 0.46
                if start < 0 or end <= start or end > shot_len + 1e-5:
                    gaps.append({'shot': shot_id, 'action': kind, 'missing': 'valid timing',
                                 'fallback': 'no automatic steps', 'reason': 'walking time outside shot'})
                    continue
                i = 0
                while start + i * interval < end - .045 and len(cues) < event_cap:
                    at = shot_start + start + i * interval
                    cues.append({'name': 'footstep_' + surface, 't': round(at, 4),
                                 'gain': float(action.get('gain', -11)), 'pitch': 0.975 if i % 2 else 1.025,
                                 'pan': float(action.get('pan', 0)), 'source': 'action', 'shot': shot_id})
                    i += 1
                continue
            sound = ACTIONS.get(kind)
            if not sound:
                gaps.append({'shot': shot_id, 'action': kind or '(missing type)',
                             'missing': kind or '(missing type)', 'fallback': 'no automatic sound',
                             'reason': 'no action-to-sound mapping exists'})
                continue
            at = float(action.get('at', 0))
            if at < 0 or at >= shot_len:
                gaps.append({'shot': shot_id, 'action': kind, 'missing': 'valid timing',
                             'fallback': 'no automatic sound', 'reason': 'action timestamp outside shot'})
                continue
            cues.append({'name': sound, 't': round(shot_start + at, 4),
                         'gain': float(action.get('gain', -9)), 'pan': float(action.get('pan', 0)),
                         'source': 'action', 'shot': shot_id})
    if len(cues) >= event_cap:
        gaps.append({'shot': '(all)', 'action': 'events', 'missing': 'additional sound events',
                     'fallback': 'capped at 3000', 'reason': 'excessive event count'})
    return sorted(cues, key=lambda x:x['t']), gaps
