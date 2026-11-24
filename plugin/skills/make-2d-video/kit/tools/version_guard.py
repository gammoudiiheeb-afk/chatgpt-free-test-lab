"""aiTrends Studio v0.4.2 Version Guard: offline integrity and safe kit updates.

Use from the *bundled plugin* copy to upgrade a workspace installation:
  python <plugin>/kit/tools/version_guard.py plan --target <workspace>/aitrends-2d-studio
  python <plugin>/kit/tools/version_guard.py upgrade --target <workspace>/aitrends-2d-studio --apply

Use inside an installed kit to verify release-owned files:
  python tools/version_guard.py check

This tool never deletes projects, user audio, extra files, or modified managed files.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import sys
import tempfile
import uuid

MANIFEST_NAME = 'release-manifest.json'
HISTORY_NAME = 'tools/version_guard_history.json'
VERSION = '0.4.2'


def _digest(path):
    hasher = hashlib.sha256()
    with open(path, 'rb') as source:
        for part in iter(lambda: source.read(1024 * 1024), b''):
            hasher.update(part)
    return hasher.hexdigest()


def _load(path):
    with open(path, 'r', encoding='utf-8') as handle:
        return json.load(handle)


def _valid_rel(value):
    if not isinstance(value, str) or not value or '\\' in value or '\x00' in value:
        raise ValueError('Unsafe release file path')
    name = PurePosixPath(value)
    if name.is_absolute() or name.as_posix() != value or any(p in ('', '.', '..') for p in value.split('/')):
        raise ValueError('Unsafe release path: ' + repr(value))
    return name


def _safe_destination(root, rel):
    name = _valid_rel(rel)
    path = root
    for part in name.parts:
        path = path / part
        if path.is_symlink():
            raise ValueError('Symlink in managed path: ' + str(path))
    return path


def _source_root():
    return Path(__file__).resolve().parents[1]


def _read_manifest(source):
    manifest_path = source / MANIFEST_NAME
    if not manifest_path.is_file():
        raise ValueError('Missing bundled release-manifest.json: install cannot be trusted')
    m = _load(manifest_path)
    if m.get('schema') != 1 or m.get('name') != 'aitrends-2d-studio' or m.get('version') != VERSION:
        raise ValueError('Unexpected plugin release identity/version: ' + repr(m.get('version')))
    files = m.get('files')
    if not isinstance(files, dict) or len(files) < 70:
        raise ValueError('Invalid or incomplete release manifest')
    for rel, digest in files.items():
        _valid_rel(rel)
        if not isinstance(digest, str) or len(digest) != 64 or any(c not in '0123456789abcdef' for c in digest):
            raise ValueError('Invalid SHA-256 manifest entry: ' + rel)
    if MANIFEST_NAME in files:
        raise ValueError('Release manifest cannot hash itself')
    return m


def _history(source):
    data = _load(source / HISTORY_NAME)
    releases = data.get('releases')
    if not isinstance(releases, dict) or '0.3.4' not in releases:
        raise ValueError('Missing trusted v0.3.4 upgrade hashes')
    for entries in releases.values():
        if not isinstance(entries, dict):
            raise ValueError('Invalid upgrade history')
    return releases


def plan_upgrade(source, target):
    source, target = Path(source).resolve(), Path(target).absolute()
    manifest = _read_manifest(source)
    known = _history(source)
    categories = {'current': [], 'outdated': [], 'missing': [], 'modified': [], 'unsafe': []}
    for rel, expected in manifest['files'].items():
        source_file = _safe_destination(source, rel)
        if not source_file.is_file() or _digest(source_file) != expected:
            raise ValueError('Bundled plugin source is incomplete or changed: ' + rel)
        try:
            dest = _safe_destination(target, rel)
            if not dest.exists():
                category = 'missing'
            elif not dest.is_file():
                category = 'unsafe'
            else:
                found = _digest(dest)
                if found == expected:
                    category = 'current'
                elif any(old.get(rel) == found for old in known.values()):
                    category = 'outdated'
                else:
                    category = 'modified'
        except (ValueError, OSError):
            category = 'unsafe'
        categories[category].append(rel)
    # Existing release-manifest.json is managed too, but it cannot hash itself.
    existing_manifest = target / MANIFEST_NAME
    if existing_manifest.is_symlink():
        categories['unsafe'].append(MANIFEST_NAME)
    elif existing_manifest.exists() and not existing_manifest.is_file():
        categories['unsafe'].append(MANIFEST_NAME)
    elif existing_manifest.is_file() and _digest(existing_manifest) != _digest(source / MANIFEST_NAME):
        # Recognized earlier manifests are upgradeable; preserve unknown edits.
        if not any(entry.get(MANIFEST_NAME) == _digest(existing_manifest) for entry in known.values()):
            categories['modified'].append(MANIFEST_NAME)
    if target.is_symlink():
        categories['unsafe'].append('<target-root>')
    blocked = bool(categories['modified'] or categories['unsafe'])
    status = 'CONFLICT' if blocked else 'CURRENT' if not(categories['outdated'] or categories['missing']) and existing_manifest.is_file() and _digest(existing_manifest) == _digest(source / MANIFEST_NAME) else 'UPGRADE_AVAILABLE'
    return {'schema':1, 'release': manifest['version'], 'status': status,
            'target': str(target), 'source':str(source), 'files_tracked':len(manifest['files']),
            'counts':{k:len(v) for k,v in categories.items()}, 'files':categories}


def verify_installed(target):
    target = Path(target).absolute()
    try:
        manifest = _read_manifest(target)
    except Exception as exc:
        return {'schema':1,'release':VERSION,'status':'FAIL','target':str(target),
                'files_tracked':0,'issues':[{'path':MANIFEST_NAME,'reason':str(exc)}]}
    issues=[]
    for rel, want in manifest['files'].items():
        try:
            path = _safe_destination(target, rel)
            if not path.is_file():
                issues.append({'path':rel,'reason':'missing'})
            elif (got := _digest(path)) != want:
                issues.append({'path':rel,'reason':'modified/stale','actual':got[:16]})
        except (ValueError, OSError) as exc:
            issues.append({'path':rel,'reason':'unsafe:'+str(exc)})
    return {'schema':1,'release':manifest['version'], 'status':'PASS' if not issues else 'FAIL',
            'target':str(target),'files_tracked':len(manifest['files']),'issues':issues}


def _atomic_copy(source, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(prefix='.version-guard-', dir=destination.parent, delete=False) as tmp:
        staged=Path(tmp.name)
    try:
        shutil.copy2(source, staged)
        os.replace(staged, destination)
    finally:
        staged.unlink(missing_ok=True)


def apply_upgrade(source, target):
    source, target=Path(source).resolve(), Path(target).absolute()
    if source == target:
        return {'status':'NOOP','detail':'Bundled source and workspace are the same folder'}
    initial=plan_upgrade(source,target)
    if initial['status']=='CONFLICT':
        raise RuntimeError('UPGRADE BLOCKED: user-modified or unsafe managed files: '+', '.join((initial['files']['modified']+initial['files']['unsafe'])[:12]))
    target.mkdir(parents=True, exist_ok=True)
    # Re-check before mutation. Acquire an exclusive lock to avoid overlapping installs.
    lock_dir=target/'.version-guard'
    if lock_dir.is_symlink():
        raise RuntimeError('Unsafe .version-guard symlink')
    lock_dir.mkdir(exist_ok=True)
    lock=lock_dir/'.upgrade.lock'
    try:
        lock_fd=os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise RuntimeError('An upgrade is already in progress (.version-guard/.upgrade.lock)')
    try:
        os.close(lock_fd)
        current=plan_upgrade(source,target)
        if current['status']=='CONFLICT':
            raise RuntimeError('Files changed during preflight; upgrade was aborted')
        if current['status']=='CURRENT':
            return {'status':'CURRENT','files_tracked':current['files_tracked'],'target':str(target)}
        stamp=dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        backup=lock_dir/'backups'/(stamp+'-'+uuid.uuid4().hex[:8])
        changed=current['files']['outdated'] + current['files']['missing']
        manifest_dest=target/MANIFEST_NAME
        manifest_needs=not manifest_dest.exists() or _digest(manifest_dest)!=_digest(source/MANIFEST_NAME)
        if manifest_needs:changed.append(MANIFEST_NAME)
        backups=[]
        staged=[]
        originals={}
        replaced=[]
        try:
            for rel in changed:
                dst=_safe_destination(target, rel)
                originals[rel] = _digest(dst) if dst.exists() else None
                if dst.exists():
                    original=backup/rel
                    original.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copy2(dst,original)
                    backups.append(rel)
                src=source/rel
                staging=lock_dir/'staging'/uuid.uuid4().hex
                staging.parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(src,staging)
                staged.append((rel,staging))
            for rel,staging in staged:
                dst=_safe_destination(target,rel)
                dst.parent.mkdir(parents=True,exist_ok=True)
                # Any concurrent change invalidates the plan, even if it looks like another official release.
                found=_digest(dst) if dst.exists() else None
                if found != originals[rel]:
                    raise RuntimeError('Concurrent modification detected: '+rel)
                os.replace(staging,dst)
                replaced.append(rel)
            verified=verify_installed(target)
            if verified['status']!='PASS':
                raise RuntimeError('Post-install integrity failed: '+str(verified['issues'][:3]))
        except Exception:
            for rel in reversed(replaced):
                dst=_safe_destination(target,rel)
                if rel in backups:
                    _atomic_copy(backup/rel,dst)
                else:
                    dst.unlink(missing_ok=True)
            raise
        finally:
            for _,staging in staged:staging.unlink(missing_ok=True)
            staging_dir = lock_dir / 'staging'
            if staging_dir.exists() and not any(staging_dir.iterdir()):
                staging_dir.rmdir()
        receipt={'release':VERSION,'source':str(source),'files_verified':verified['files_tracked'],
                 'updated_files':len(changed),'backup':str(backup) if backups else None,
                 'installed_utc':dt.datetime.now(dt.timezone.utc).isoformat()}
        (lock_dir/'install.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf-8')
        return {'status':'INSTALLED',**receipt,'target':str(target)}
    finally:
        lock.unlink(missing_ok=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command',choices=('check','plan','upgrade'))
    parser.add_argument('--target',type=Path,default=None,help='Workspace studio directory, not a project subfolder')
    parser.add_argument('--apply',action='store_true',help='Required to update the workspace')
    parser.add_argument('--json',action='store_true',help='Print a machine-readable result')
    opts=parser.parse_args()
    source=_source_root()
    target=opts.target or source
    try:
        if opts.command=='check':
            result=verify_installed(target)
        elif opts.command=='plan' or not opts.apply:
            result=plan_upgrade(source,target)
        else:
            result=apply_upgrade(source,target)
        if opts.json:
            print(json.dumps(result,indent=2))
        else:
            print(f"[Version Guard] release {result.get('release',VERSION)}: {result['status']}")
            if 'files_tracked' in result: print('  release files:',result['files_tracked'])
            if 'counts' in result: print('  file counts:',result['counts'])
            issues=result.get('issues',[])
            for issue in issues[:12]:print('  '+str(issue['path'])+': '+str(issue['reason']))
            for category in ('modified','unsafe'):
                for rel in result.get('files',{}).get(category,[])[:8]:print(f'  BLOCKED ({category}): {rel}')
            if opts.command=='upgrade' and not opts.apply:
                print('  Dry run only. Re-run with --apply to upgrade recognized old files.')
            if result['status']=='INSTALLED':print('  Backup:',result.get('backup'))
        return 1 if result['status'] in ('FAIL','CONFLICT') else 0
    except (OSError,ValueError,RuntimeError) as exc:
        print('[Version Guard] ERROR: '+str(exc),file=sys.stderr)
        return 2


if __name__=='__main__':
    sys.exit(main())
