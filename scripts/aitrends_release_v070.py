"""M008: v0.7.0 exact-source package, three upgrade paths and explicit migration."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import sys
import wave
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]).resolve()
WORK = Path(sys.argv[2]).resolve()
PREFIX = 'skills/make-2d-video/kit/'
BASELINES = {
    'published-v053': 'bd5c0d6f2166ad409dc9526c3788904eaf79fab1',
    'accepted-v060': 'edf2b1fdf3dedc9b76a490c5aba3a78addfdbcc9',
    'accepted-v070-m007': 'b8da630cd74f62ef76200ff37e5aa359e0941163',
}
VERSION = '0.7.0'
PACKAGE = OUT / 'aitrends-2d-studio-v0.7.0.plugin'
ENV = dict(os.environ, PYTHONDONTWRITEBYTECODE='1', PYTHONUTF8='1')

def run(*args, cwd=ROOT, ok=True, env=None):
    r = subprocess.run([str(a) for a in args], cwd=cwd, env=env or ENV,
                       capture_output=True, text=True, encoding='utf-8', timeout=300)
    if (r.returncode == 0) != ok:
        raise AssertionError(f'{args}: {r.returncode}\n{r.stdout[-4000:]}\n{r.stderr[-4000:]}')
    return r

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def read(p):
    return json.loads(p.read_text(encoding='utf-8'))

def inventory(p):
    return {x.relative_to(p).as_posix(): sha(x) for x in p.rglob('*') if x.is_file()}

def guard(kit, action, *args, ok=True):
    r = run(sys.executable, kit/'tools/version_guard.py', action, *args, '--json', cwd=kit, ok=ok)
    return json.loads(r.stdout) if r.stdout.strip() else r.stderr

def manager(kit, p, action, *args, ok=True):
    r = run(sys.executable, kit/'tools/production_manager.py', action, '--project', p, *args, cwd=kit, ok=ok)
    return json.loads(r.stdout) if r.stdout.strip() else r.stderr

def check(kit):
    py = guard(kit, 'check')
    node = json.loads(run('node', kit/'tools/version_guard.mjs', '--json', cwd=kit).stdout)
    assert py['status'] == node['status'] == 'PASS'
    assert py['release'] == node['version'] == VERSION
    assert py['files_tracked'] == node['tracked']
    return py['files_tracked']

def archive_plugin(ref, target):
    run('git', 'archive', '--format=zip', '-o', target, f'{ref}:plugin')
    assert target.is_file()

def safe_extract(archive, target):
    target.mkdir(parents=True, exist_ok=False)
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        seen = set()
        for item in z.infolist():
            name = item.filename.rstrip('/')
            path = PurePosixPath(name)
            assert name and not path.is_absolute() and '..' not in path.parts and '\\' not in name
            assert path.as_posix() == name and name not in seen
            seen.add(name)
            assert not stat.S_ISLNK(item.external_attr >> 16)
            if not item.is_dir():
                assert not set(path.parts) & {'.git','node_modules','__pycache__','build','out','projects','.version-guard','.version_guard_backups'}
                assert not name.endswith(('.pyc','.plugin'))
        z.extractall(target)

def package_check(bundle, ref):
    expected = run('git','ls-tree','-r','--name-only',f'{ref}:plugin').stdout.splitlines()
    actual = inventory(bundle)
    assert set(actual) == set(expected), 'Archive content differs from tracked plugin'
    # Verify every archived file against exact source bytes, including all docs.
    for path in expected:
        raw = subprocess.check_output(['git','show',f'{ref}:plugin/{path}'], cwd=ROOT)
        assert hashlib.sha256(raw).hexdigest() == actual[path], path
    kit = bundle / PREFIX
    meta = read(bundle/'.claude-plugin/plugin.json')
    manifest = read(kit/'release-manifest.json')
    lock = read(kit/'package-lock.json')
    assert meta['version'] == manifest['version'] == read(kit/'package.json')['version'] == lock['version'] == lock['packages']['']['version'] == VERSION
    assert set(inventory(kit)) == set(manifest['files']) | {'release-manifest.json'}
    assert check(kit) == len(manifest['files'])
    return kit, len(actual)

def seed_legacy(kit, p, pending, previous_version):
    # Real old manager API calls, not fabricated state. The visual fixture is
    # explicitly synthetic and used only to exercise old approval migration.
    code = """
import sys
from pathlib import Path
from test_mission002 import fixture,advance
from production_manager import submit
p=Path(sys.argv[1]); fixture(p)
if sys.argv[2]=='pending':
    advance(p,'storyboard')
    import test_mission002 as t
    if hasattr(t,'make_test_plan'): t.make_test_plan(p)
    submit(p)
else:
    advance(p,'batch-001')
"""
    run(sys.executable,'-c',code,p,'pending' if pending else 'approved',
        cwd=kit,env=dict(ENV,PYTHONPATH=str(kit/'tools')))
    state = read(p/'production/state.json')
    assert state['release'] == previous_version and state['stages'][0]['status'] == 'APPROVED'
    if pending:
        assert state['stages'][1]['status'] == 'AWAITING_APPROVAL'
    else:
        assert state['stages'][2]['status'] == 'APPROVED'
    return state

def legacy_check(source, name, ref):
    old_zip = WORK/(name+'.plugin')
    archive_plugin(ref, old_zip)
    unpack = WORK/name
    safe_extract(old_zip, unpack)
    kit = unpack/PREFIX
    original_guard = guard(kit,'check')
    previous_version='0.5.3' if name=='published-v053' else '0.6.0'
    assert original_guard['status']=='PASS' and original_guard['release']==previous_version
    old_manifest = read(kit/'release-manifest.json')
    old_history = read(source/'tools/version_guard_history.json')['releases']
    key = {'published-v053':'0.5.3','accepted-v060':'0.6.0','accepted-v070-m007':'0.6.0-dev-v070-m007'}[name]
    assert old_history[key] == {**old_manifest['files'],'release-manifest.json':sha(kit/'release-manifest.json')}
    cases = []
    for pending in (False, True):
        p = kit/'projects'/('pending' if pending else 'approved')
        old = seed_legacy(kit,p,pending,previous_version)
        out = p/'out'; out.mkdir(exist_ok=True)
        # Receipt marker is a test-only stale-output sentinel, not real media certification.
        (out/'delivery_safety.json').write_text(json.dumps({'status':'PASS','release':previous_version,'test_only':True}))
        (out/'retained-user-output.bin').write_bytes(b'user output preserved')
        cases.append((p,old,(p/'production/state.json').read_bytes(),
            inventory(p/'input'), inventory(p/'story'), inventory(p/'timeline'),
            inventory(p/'scenes'), inventory(p/'production/reviews'),sha(out/'retained-user-output.bin')))
    custom = kit/'audio/custom/user-asset.bin';custom.parent.mkdir(parents=True,exist_ok=True);custom.write_bytes(b'untouched user asset')
    plan = guard(source,'plan','--target',kit)
    assert plan['status']=='UPGRADE_AVAILABLE' and not plan['counts']['modified'] and not plan['counts']['unsafe'], plan
    applied = guard(source,'upgrade','--target',kit,'--apply')
    assert applied['status']=='INSTALLED' and applied['release']==VERSION
    assert check(kit)==len(read(source/'release-manifest.json')['files'])
    assert custom.read_bytes()==b'untouched user asset'
    assert guard(source,'plan','--target',kit)['status']=='CURRENT'
    for p,old,raw,inputs,story,timeline,scenes,reviews,output in cases:
        assert 'mismatch' in manager(kit,p,'status',ok=False)
        receipt = manager(kit,p,'migrate')
        assert receipt['status']=='MIGRATED'
        assert (p/receipt['archive']).read_bytes()==raw
        current=read(p/'production/state.json')
        assert current['release']==VERSION and current['project_id']==old['project_id']
        assert current['stages'][0]==old['stages'][0]
        state=manager(kit,p,'status')
        assert state['active']['id']=='storyboard' and state['active']['status']=='INVALIDATED'
        assert all(s['status'] not in ('APPROVED','DELIVERED','AWAITING_APPROVAL') for s in current['stages'][1:])
        if p.name=='pending':
            token=old['stages'][1]['submission']['token']
            assert 'BLOCKED' in manager(kit,p,'approve','--token',token,ok=False)
        assert 'BLOCKED' in manager(kit,p,'check','--operation','final',ok=False)
        assert read(p/'out/delivery_safety.json')['status']=='STALE'
        assert inventory(p/'input')==inputs and inventory(p/'story')==story and inventory(p/'timeline')==timeline
        assert inventory(p/'scenes')==scenes and inventory(p/'production/reviews')==reviews
        assert sha(p/'out/retained-user-output.bin')==output
        assert manager(kit,p,'migrate')['status']=='CURRENT'
        assert len(list((p/'production/migrations').glob('*.json')))==1
    return {'source_commit':ref,'old_files':original_guard['files_tracked'],'plan_counts':plan['counts'],
        'updated_files':applied['updated_files'],'migration_cases':2,'old_tokens_blocked':True,'sources_and_reviews_unchanged':True,'status':'PASS'}

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    WORK.mkdir(parents=True,exist_ok=False)
    ref=run('git','rev-parse','HEAD').stdout.strip()
    archive_plugin(ref, PACKAGE)
    bundle=WORK/'bundle'; safe_extract(PACKAGE,bundle)
    source,files=package_check(bundle,ref)
    clean=WORK/'installed'
    result=guard(source,'upgrade','--target',clean,'--apply')
    assert result['status']=='INSTALLED'
    tracked=check(clean)
    assert guard(source,'upgrade','--target',clean,'--apply')['status']=='CURRENT'
    # A real modified file must block upgrade without being overwritten.
    edited=clean/'engine/styles.js'; original=edited.read_bytes()
    edited.write_bytes(original+b'\n// user modification\n')
    changed=sha(edited)
    conflict=guard(source,'plan','--target',clean,ok=False)
    assert conflict['status']=='CONFLICT' and 'engine/styles.js' in conflict['files']['modified']
    guard(source,'upgrade','--target',clean,'--apply',ok=False)
    assert sha(edited)==changed
    edited.write_bytes(original); check(clean)
    upgrades={name:legacy_check(source,name,ref) for name,ref in BASELINES.items()}
    report={'schema':'aitrends.m008.v070.release-candidate.v1','status':'PASS','source_commit':ref,
        'version':VERSION,'artifact':PACKAGE.name,'package_sha256':sha(PACKAGE),'package_files':files,
        'managed_files':tracked,'clean_install':'PASS','idempotent_install':'PASS','modified_conflict':'PASS',
        'upgrades':upgrades,'publication':'NOT_PUBLISHED','artistic_review_required':True}
    (OUT/'package-acceptance.json').write_text(json.dumps(report,indent=2)+'\n')
    (OUT/'SOURCE_COMMIT.txt').write_text(ref+'\n')
    print(json.dumps(report,indent=2),flush=True)

if __name__=='__main__':
    main()
