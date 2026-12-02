"""Mission 001: fail-closed timeline, narration, render receipt and media validation.
Local integrity checks, not cryptographic authentication or subjective visual approval.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile

SR = 48000
VERSION = '0.5.3'
EXCLUDED = {'build', 'out', '.git', 'node_modules', '__pycache__', '.version_guard_backups'}


def digest(path):
    with open(path, 'rb') as f:
        h = hashlib.sha256()
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
        return h.hexdigest()


def atomic_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.' + path.name, dir=path.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2, allow_nan=False)
            f.write('\n')
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def project_snapshot(project):
    root = Path(project).resolve()
    files = {}
    for directory, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in {'.git','node_modules','__pycache__','.version_guard_backups'} and not (Path(directory) == root and d in {'production','build','out'}))
        for d in dirs:
            if (Path(directory) / d).is_symlink():
                raise ValueError('Project source directory symlink is not supported: ' + d)
        for name in sorted(names):
            p = Path(directory) / name
            if p.is_symlink() or not p.is_file():
                raise ValueError('Project source must be a regular file: ' + str(p))
            files[p.relative_to(root).as_posix()] = digest(p)
    return files


def voice_path(project, cfg):
    root = Path(project).resolve()
    p = (root / cfg['voiceover']).resolve()
    try:
        rel = p.relative_to(root)
    except ValueError:
        raise ValueError('Voiceover must reside in the project input tree')
    if not p.is_file() or any(x in EXCLUDED for x in rel.parts) or rel.parts[0] == 'production':
        raise ValueError('Voiceover missing or inside a generated directory')
    return p


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise ValueError(f'{cmd[0]} failed: {r.stderr[-1200:]}')
    return r.stdout


def audio_samples(path):
    # Decode the complete first audio stream, including quiet tails, at mixer rate.
    cmd = ['ffmpeg', '-nostdin', '-v', 'error', '-xerror', '-i', str(path), '-map', '0:a:0', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-']
    with tempfile.TemporaryFile() as err:
        with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=err) as proc:
            size = sum(len(block) for block in iter(lambda: proc.stdout.read(1024 * 1024), b''))
            code = proc.wait()
        if code or not size or size % 8:
            err.seek(0)
            raise ValueError('Audio decode failed or empty: ' + err.read()[-1000:].decode(errors='replace'))
    return size // 8


def camera_version(shot):
    metadata = shot.get('camera')
    if not isinstance(metadata, dict) or 'version' not in metadata:
        return None
    version = metadata['version']
    if isinstance(version, bool) or not isinstance(version, (int, float)) or version not in (1, 2):
        raise ValueError('shot.camera.version must be numeric 1 (legacy) or 2')
    return version


def timeline(cfg, story):
    def number(x):
        return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)
    fps = cfg.get('fps', 24)
    if not number(fps) or fps <= 0 or fps > 240:
        raise ValueError('Invalid FPS')
    if cfg.get('aspect', '16:9') not in ('16:9', '9:16'):
        raise ValueError('Invalid aspect')
    short = {'720p':720,'1080p':1080,'1440p':1440,'2160p':2160,'4k':2160}.get(cfg.get('resolution','1080p'))
    if short is None:
        raise ValueError('Invalid resolution')
    long = math.floor(short * 16 / 9 / 2 + .5) * 2
    width, height = (short, long) if cfg.get('aspect') == '9:16' else (long, short)
    shots = story.get('shots')
    if not isinstance(shots, list) or not shots:
        raise ValueError('Storyboard contains no shots')
    previous, ids = 0, set()
    for s in shots:
        camera_version(s)
        sid, start, end = s.get('id'), s.get('start'), s.get('end')
        if not isinstance(sid,str) or not sid.strip() or sid in ids:
            raise ValueError('Missing or duplicate shot ID: ' + str(sid))
        if not number(start) or not number(end) or start < 0 or end <= start:
            raise ValueError('Invalid time bounds: ' + sid)
        if abs(start - previous) > 1e-6:
            raise ValueError('Timeline gap or overlap before ' + sid)
        if math.ceil(end * fps) <= math.ceil(start * fps):
            raise ValueError('Shot has no output frame: ' + sid)
        previous = end
        ids.add(sid)
    duration = story.get('duration', previous)
    if not number(duration) or abs(duration - previous) > 1e-6:
        raise ValueError('Storyboard duration does not equal last shot end')
    frames = math.ceil(duration * fps)
    return {'duration':duration,'fps':fps,'frames':frames,'width':width,'height':height,
            'encoded_duration':frames/fps, 'mix_samples':math.ceil(frames/fps*SR)}


def preflight(project):
    root = Path(project).resolve()
    cfg = read_json(root/'config.json')
    story = read_json(root/'story/shots.json')
    state = timeline(cfg, story)
    state['sources'] = project_snapshot(root)
    state['voice'] = None
    if cfg.get('voiceover'):
        path = voice_path(root, cfg)
        count = audio_samples(path)
        if count > state['mix_samples'] or count/SR > state['duration'] + 1/SR:
            raise ValueError(f'NARRATION_TOO_LONG: {count/SR:.6f}s voice > {state["duration"]:.6f}s storyboard. Extend picture; never trim voice.')
        state['voice'] = {'path':str(path),'sha256':digest(path),'samples':count,'seconds':count/SR}
        if state['sources'].get(path.relative_to(root).as_posix()) != state['voice']['sha256']:
            raise ValueError('Voiceover changed during preflight')
    return state


def check_sources(project, state):
    if project_snapshot(project) != state['sources']:
        raise ValueError('Project sources changed during/after render. Re-render current project.')


def verify_media(path, state, *, audio=False):
    path = Path(path)
    data = json.loads(run(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(path)]))
    streams = data['streams']
    videos = [s for s in streams if s['codec_type']=='video']
    audios = [s for s in streams if s['codec_type']=='audio']
    if len(videos)!=1 or len(audios)!=int(audio):
        raise ValueError('Unexpected media stream layout')
    v = videos[0]
    if (v.get('width'),v.get('height')) != (state['width'],state['height']):
        raise ValueError('Unexpected video dimensions')
    from fractions import Fraction
    if abs(float(Fraction(v['avg_frame_rate']))-state['fps']) > 1e-5:
        raise ValueError('Unexpected video FPS')
    if int(v.get('nb_frames',-1)) != state['frames'] or int(v.get('nb_read_frames',-1)) != state['frames']:
        raise ValueError('Unexpected video frame count')
    if abs(float(v['duration']) - state['encoded_duration']) > max(.001, .1/state['fps']):
        raise ValueError('Unexpected video duration')
    if abs(float(v.get('start_time',0))) > .001:
        raise ValueError('Video does not start at zero')
    run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(path),'-map','0:v:0', *(['-map','0:a:0'] if audio else []),'-f','null','-'])
    if audio:
        a = audios[0]
        if abs(float(a.get('start_time',0))) > .002:
            raise ValueError('Audio does not start at zero')
        # Container AAC timing and decoded length both must cover the narration.
        # Allow one AAC encoder frame of end padding/rounding only for mix duration.
        actual = audio_samples(path)
        voice = (state['voice'] or {}).get('samples', 0)
        if actual < voice or float(a['duration']) + 1/SR < voice/SR:
            raise ValueError('Final audio does not cover complete voiceover')
        if abs(float(a['duration']) - state['encoded_duration']) > 1024/SR+.001 or abs(actual-state['mix_samples']) > 1024+2:
            raise ValueError('Final A/V duration mismatch')
    return {'sha256':digest(path),'frames':state['frames'],'duration':state['encoded_duration'],'audio':audio}


def verify_camera_quality(qc, story, fps, shot_ids=None):
    """Require all-frame V2 evidence when the storyboard opts into this camera.
    This verifies structural coverage, not whether the authored boxes are true.
    """
    cam = qc.get('camera')
    if isinstance(cam, dict) and cam.get('status') in ('BLOCKED', 'INCOMPLETE'):
        raise ValueError('Camera V2 audit blocked or incomplete')
    if isinstance(cam, dict) and any(i.get('severity') == 'error' for i in cam.get('issues', [])):
        raise ValueError('Camera V2 report contains a framing error')
    required = [s for s in story['shots'] if (shot_ids is None or s['id'] in shot_ids)
                and camera_version(s) == 2]
    if not required:
        return
    if not isinstance(cam, dict) or cam.get('schema') != 'aitrends.camera-quality.v1' or cam.get('scope') != 'motion' or cam.get('status') not in ('PASS', 'REVIEW'):
        raise ValueError('Required Camera V2 motion evidence missing')
    records = cam.get('shots', [])
    if not isinstance(records, list) or len({s.get('shot_id') for s in records}) != len(records):
        raise ValueError('Invalid Camera V2 shot evidence')
    by_id = {s.get('shot_id'): s for s in records}
    for shot in required:
        expected = math.ceil(shot['end'] * fps) - math.ceil(shot['start'] * fps)
        row = by_id.get(shot['id'], {})
        if row.get('required') is not True or row.get('status') not in ('PASS', 'REVIEW') or row.get('planned_frames') != expected or row.get('observed_frames') != expected or row.get('checked_frames') != expected:
            raise ValueError('Required Camera V2 frame coverage mismatch: ' + shot['id'])


def make_receipt(project, video, state, qc):
    if qc.get('status') not in ('REVIEW','PARTIALLY_TESTED') or not qc.get('planned_samples') or qc.get('reviewed_samples') != qc.get('planned_samples'):
        raise ValueError('Required visual sampling did not complete')
    check_sources(project, state)
    verify_camera_quality(qc, read_json(Path(project)/'story/shots.json'), state['fps'])
    from quality_contract import load_plan,verify_motion_quality,fingerprint
    unified=verify_motion_quality(project,qc,load_plan(project),read_json(Path(project)/'story/shots.json'),state['fps'])
    result = verify_media(video, state)
    return {'schema':'aitrends.render-receipt.v1','release':VERSION,'status':'PASS',
            'video':str(Path(video).resolve()),'media':result,'state':state,'visual_qc':qc['status'],
            'visual_review_required': True, **({'quality_sha256':fingerprint(qc)} if unified else {})}


def verify_receipt(project, video, state):
    receipt = read_json(Path(project)/'build/render_receipt.json')
    gate = read_json(Path(project)/'out/render_safety.json')
    if gate.get('status') != 'PASS' or gate.get('release') != VERSION or gate.get('video') != str(Path(video).resolve()):
        raise ValueError('Full-render safety gate not passed; render again')
    if receipt.get('schema') != 'aitrends.render-receipt.v1' or receipt.get('release') != VERSION or receipt.get('status') != 'PASS':
        raise ValueError('No valid full-render receipt; render again with v'+VERSION)
    if receipt.get('state') != state or receipt.get('video') != str(Path(video).resolve()) or receipt.get('media',{}).get('sha256') != digest(video):
        raise ValueError('Stale or altered render; run full render again')
    from quality_contract import load_plan,quality_enabled,verify_motion_quality,fingerprint
    plan=load_plan(project)
    if quality_enabled(plan):
        qc=read_json(Path(project)/'build/visual_quality.json')
        if receipt.get('quality_sha256')!=fingerprint(qc):raise ValueError('Stale or altered unified QC receipt')
        verify_motion_quality(project,qc,plan,read_json(Path(project)/'story/shots.json'),state['fps'])
    return receipt


def report(project, name, status, **details):
    atomic_json(Path(project)/'out'/f'{name}.json', {'release':VERSION,'status':status,**details})


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('action', choices=['preflight','receipt'])
    ap.add_argument('--project',required=True)
    ap.add_argument('--state')
    ap.add_argument('--video')
    ap.add_argument('--qc')
    ap.add_argument('--publish')
    a=ap.parse_args()
    try:
        if a.action=='preflight':
            state=preflight(a.project)
            atomic_json(a.state,state)
        else:
            state=read_json(a.state)
            receipt=make_receipt(a.project,a.video,state,read_json(a.qc))
            if not a.publish: raise ValueError('Missing publication target')
            os.replace(a.video,a.publish)
            receipt['video']=str(Path(a.publish).resolve())
            atomic_json(Path(a.project)/'build/render_receipt.json',receipt)
        print('Safety '+a.action+' PASS')
    except Exception as e:
        print('Safety BLOCKED: '+str(e),file=sys.stderr)
        return 2
    return 0

if __name__=='__main__':
    sys.exit(main())
