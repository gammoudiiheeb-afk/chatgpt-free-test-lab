#!/usr/bin/env python3
"""Render Camera V2 portrait evidence through the real, gated native player.

Only the disposable CI fixture receives synthetic inputs and test approvals.
This is a silent batch preview, never an approval of a user's production.
"""
import argparse
from fractions import Fraction
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import traceback
import wave


REPO = Path(__file__).resolve().parents[1]
KIT = REPO / 'plugin/skills/make-2d-video/kit'
EXAMPLE = KIT / 'examples/camera-v2'
SCOPE = 'isolated CI fixture; not a user-approved production delivery'


def sha256(file):
    return hashlib.sha256(Path(file).read_bytes()).hexdigest()


def write_json(file, value):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True)
    output = Path(parser.parse_args().output).resolve()
    if output == KIT or KIT in output.parents:
        raise ValueError('Portrait evidence must be outside the managed plugin')
    output.mkdir(parents=True, exist_ok=True)
    summary = {
        'schema': 'aitrends.ci-portrait.v1', 'status': 'RUNNING',
        'commit': os.environ.get('GITHUB_SHA'),
        'run_id': os.environ.get('GITHUB_RUN_ID'),
        'run_attempt': os.environ.get('GITHUB_RUN_ATTEMPT', '1'),
        'scope': SCOPE, 'test_only': True, 'mission_approved': False,
        'synthetic_input': '18-second silent PCM voice fixture for intake validation',
        'output_kind': 'silent managed batch preview', 'commands': [],
    }

    def command(label, args, timeout=180):
        log = output / (label + '.log')
        record = {'name': label, 'command': [str(a) for a in args], 'log': log.name}
        summary['commands'].append(record)
        print('PORTRAIT:', label, flush=True)
        with log.open('w', encoding='utf-8') as stream:
            try:
                result = subprocess.run(args, cwd=KIT, stdout=stream, stderr=subprocess.STDOUT,
                                        text=True, timeout=timeout, check=False)
                record['exit_code'] = result.returncode
            except subprocess.TimeoutExpired:
                record['error'] = 'timeout'
                raise RuntimeError(f'{label} timed out; see {log}')
        if result.returncode:
            print(log.read_text(encoding='utf-8', errors='replace')[-6000:], flush=True)
            raise RuntimeError(f'{label} failed with exit {result.returncode}; see {log}')

    def retain(project):
        # Copy both success and failure evidence before the fixture is cleaned up.
        files = {
            'build/batch_preview.mp4': 'portrait.mp4',
            'build/camera_quality.json': 'camera_quality.json',
            'build/camera_quality.md': 'camera_quality.md',
            'build/visual_quality.json': 'visual_quality.json',
            'build/visual_quality.md': 'visual_quality.md',
            'out/version_guard.json': 'version_guard.json',
            'out/version_guard.md': 'version_guard.md',
            'production/state.json': 'production-state.json',
        }
        for source, name in files.items():
            if (project / source).is_file():
                shutil.copyfile(project / source, output / name)
        for source, name in [('build/visual_qc', 'visual_qc'), ('build/stills', 'style-stills')]:
            if (project / source).is_dir():
                shutil.copytree(project / source, output / name, dirs_exist_ok=True)

    try:
        if not summary['commit'] or not summary['run_id']:
            raise RuntimeError('GitHub commit and run identity are required')
        sys.path.insert(0, str(KIT / 'tools'))
        from production_manager import initialize, begin, submit, approve, status, active

        with tempfile.TemporaryDirectory(prefix='aitrends-ci-portrait-') as temp:
            project = Path(temp) / 'test-project'
            project.mkdir()
            try:
                original_config = json.loads((EXAMPLE / 'config.json').read_text(encoding='utf-8'))
                story = json.loads((EXAMPLE / 'story/shots.json').read_text(encoding='utf-8'))
                assert original_config['fps'] == 24 and story['duration'] == 18
                assert len(story['shots']) == 5
                assert all(shot.get('camera', {}).get('version') == 2 for shot in story['shots'])
                (project / 'story').mkdir()
                shutil.copyfile(EXAMPLE / 'story/shots.json', project / 'story/shots.json')
                shutil.copytree(EXAMPLE / 'scenes', project / 'scenes')
                copied = [EXAMPLE / 'story/shots.json', *sorted((EXAMPLE / 'scenes').rglob('*.js'))]
                sources = {f.relative_to(EXAMPLE).as_posix(): sha256(f) for f in copied}
                assert all(sha256(project / name) == digest for name, digest in sources.items())
                write_json(output / 'fixture-source-provenance.json', {
                    'scope': SCOPE, 'test_only': True, 'source': 'plugin/skills/make-2d-video/kit/examples/camera-v2',
                    'copied_source_sha256': sources, 'managed_config_sha256': sha256(EXAMPLE / 'config.json'),
                })
                # Managed batch previews use half resolution. A 1440p fixture
                # therefore yields native 720x1280 review frames, not upscaling.
                config = {**original_config, 'aspect': '9:16', 'resolution': '1440p',
                          'title': 'Mission 003 portrait CI fixture',
                          'voiceover': 'input/ci-synthetic-silence.wav'}
                write_json(project / 'config.json', config)
                write_json(output / 'fixture-config.json', config)
                (project / 'story/bible.md').write_text(
                    '# Isolated CI fixture\nCamera V2 portrait validation only.\n'
                    'Synthetic silent narration is a test input. No user production is approved.\n', encoding='utf-8')
                write_json(project / 'timeline/words.json', {'words': [], 'test_only': True})
                voice = project / config['voiceover']
                voice.parent.mkdir()
                with wave.open(str(voice), 'wb') as wav:
                    wav.setnchannels(1)
                    wav.setsampwidth(2)
                    wav.setframerate(48000)
                    wav.writeframes(b'\x00\x00' * (18 * 48000))
                voice_digest = sha256(voice)

                initialize(project, batch_size=50)
                approvals = []

                def approve_fixture_stage(expected):
                    stage = begin(project)
                    assert stage['id'] == expected, stage
                    review = submit(project)
                    approve(project, review['submission']['token'])
                    approvals.append({'stage': expected, 'test_only': True,
                                      'basis': 'CI-owned disposable fixture; no user source or approval'})

                approve_fixture_stage('intake')
                approve_fixture_stage('storyboard')
                assert begin(project)['id'] == 'style'
                command('style-render', ['node', str(KIT / 'render.mjs'), '--project', str(project),
                                         '--stills', '0.2', '--scale', '0.5'])
                approve_fixture_stage('style')
                stage = begin(project)
                assert stage['id'] == 'batch-001' and len(stage['shots']) == 5
                assert stage['start'] == 0 and stage['end'] == 18
                write_json(output / 'fixture-approvals.json', {'scope': SCOPE, 'approvals': approvals})
                command('native-render', ['node', str(KIT / 'render.mjs'), '--project', str(project),
                                          '--batch-preview', '--workers', '1', '--preset', 'ultrafast'], timeout=600)
                state = status(project)
                assert active(state)['id'] == 'batch-001'
                assert active(state)['status'] == 'IN_PROGRESS' and active(state).get('review')
                assert not (project / 'build/render_receipt.json').exists()
                assert sha256(voice) == voice_digest
            finally:
                retain(project)

        camera = json.loads((output / 'camera_quality.json').read_text(encoding='utf-8'))
        quality = json.loads((output / 'visual_quality.json').read_text(encoding='utf-8'))
        assert camera['schema'] == 'aitrends.camera-quality.v1' and camera['scope'] == 'motion'
        assert camera['status'] in ('PASS', 'REVIEW')
        assert camera['observed_frames'] == camera['checked_frames'] == 432
        assert camera['required_shots'] == 5 and camera['untested_shots'] == 0
        assert not any(issue.get('severity') == 'error' for issue in camera['issues'])
        rows = camera['shots']
        assert len(rows) == len({row['shot_id'] for row in rows}) == 5
        by_id = {row['shot_id']: row for row in rows}
        for shot in story['shots']:
            row = by_id[shot['id']]
            expected = round((shot['end'] - shot['start']) * 24)
            assert row['required'] is True and row['status'] in ('PASS', 'REVIEW')
            assert row['planned_frames'] == row['checked_frames'] == row['observed_frames'] == expected
        assert quality['status'] in ('REVIEW', 'PARTIALLY_TESTED') and not quality.get('error')
        assert quality['planned_samples'] > 0 and quality['reviewed_samples'] == quality['planned_samples']
        assert quality['camera'] == camera

        video = output / 'portrait.mp4'
        metadata = subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-show_streams',
                                   '-show_format', '-of', 'json', str(video)],
                                  cwd=KIT, capture_output=True, text=True, timeout=90, check=True)
        data = json.loads(metadata.stdout)
        write_json(output / 'ffprobe.json', data)
        videos = [s for s in data['streams'] if s['codec_type'] == 'video']
        assert len(videos) == len(data['streams']) == 1
        stream = videos[0]
        assert stream['codec_name'] == 'h264' and stream['pix_fmt'] == 'yuv420p'
        assert (stream['width'], stream['height']) == (720, 1280)
        assert int(stream['nb_read_frames']) == int(stream['nb_frames']) == 432
        assert Fraction(stream['avg_frame_rate']) == Fraction(24)
        assert abs(float(stream['duration']) - 18) < .001
        assert abs(float(data['format']['duration']) - 18) < .05
        command('decode', ['ffmpeg', '-nostdin', '-v', 'error', '-xerror', '-i', str(video), '-f', 'null', '-'], timeout=90)
        summary.update(status='PASS', frames=432, fps=24, duration=18,
                       width=stream['width'], height=stream['height'],
                       camera_status=camera['status'], video='portrait.mp4', video_sha256=sha256(video),
                       visual_quality_status=quality['status'], voice_source_unchanged=True)
    except Exception as exc:
        summary.update(status='FAIL', error=f'{type(exc).__name__}: {exc}')
        (output / 'failure.log').write_text(traceback.format_exc(), encoding='utf-8')
        print(traceback.format_exc(), file=sys.stderr, flush=True)
    finally:
        write_json(output / 'summary.json', summary)
    print(json.dumps({k: v for k, v in summary.items() if k != 'commands'}, ensure_ascii=False), flush=True)
    return 0 if summary['status'] == 'PASS' else 1


if __name__ == '__main__':
    raise SystemExit(main())
