"""Refresh managed hashes after an intentional source change; never run in CI.

The acceptance workflow verifies the committed manifest without modifying it.
"""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

BASELINES = {
    '0.4.0': ('aitrends-2d-studio-native-v0.4.0-mission002.plugin', '811062729c22d94e070dc5ccce7e01f9acb5d451aea1bd19d2e5ced512087897'),
    '0.4.1': ('aitrends-2d-studio-native-v0.4.1-mission003.plugin', 'd1a40c7e8dc87667bc5e32d581801b52aed43ca0122bc42a7cb5026af8f9b45b'),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--plugin-root', type=Path, default=Path('plugin'))
    parser.add_argument('--baselines', type=Path, default=Path('baselines'))
    args = parser.parse_args()
    kit = args.plugin_root / 'skills/make-2d-video/kit'
    prefix = 'skills/make-2d-video/kit/'
    history_path = kit / 'tools/version_guard_history.json'
    history = json.loads(history_path.read_text())
    for version, (name, expected) in BASELINES.items():
        archive = args.baselines / name
        if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
            raise ValueError('Preserved baseline changed: ' + name)
        with zipfile.ZipFile(archive) as old:
            manifest = json.loads(old.read(prefix + 'release-manifest.json'))
            if manifest['version'] != version:
                raise ValueError('Unexpected baseline release: ' + name)
            history['releases'][version] = {
                rel: hashlib.sha256(old.read(prefix + rel)).hexdigest()
                for rel in [*manifest['files'], 'release-manifest.json']
            }
    history_path.write_text(json.dumps(history, indent=2) + '\n')
    ignored = {'.git', 'node_modules', '__pycache__', 'build', 'out', '.version_guard_backups', '.version-guard', 'projects'}
    files = {}
    for path in sorted(kit.rglob('*')):
        rel = path.relative_to(kit)
        if not path.is_file() or any(part in ignored for part in rel.parts) or path.name == 'release-manifest.json' or path.suffix == '.pyc':
            continue
        if path.is_symlink():
            raise ValueError('Managed source must not contain symlinks: ' + str(rel))
        files[rel.as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
    version = json.loads((args.plugin_root / '.claude-plugin/plugin.json').read_text())['version']
    manifest = {'schema': 1, 'name': 'aitrends-2d-studio', 'version': version,
                'base_version': '0.4.1', 'scope': 'Mission 003: Cinematic Camera V2 and GitHub Actions browser/render acceptance',
                'hash': 'sha256', 'files': files}
    (kit / 'release-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Prepared release {version}: {len(files)} managed files; remote acceptance still required')


if __name__ == '__main__':
    main()
