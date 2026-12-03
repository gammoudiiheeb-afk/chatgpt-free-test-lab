"""Mission 002: durable, fail-closed workflow for the supported studio commands.
Local approval records are not signatures or an OS-level access-control boundary.
"""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import re
import secrets
import shutil
import sys
import uuid

from production_safety import (VERSION, atomic_json, digest, preflight, project_snapshot,
                               read_json, report, timeline, voice_path, verify_media, verify_camera_quality, audio_samples, run)

SCHEMA = 'aitrends.production.v1'
PLANNING_CONTRACT = 1
PROPOSAL_PATH = 'story/production-proposal.json'
PLAN_PATH = 'story/production-plan.json'
STORYBOARD_REVIEW = ('story/shots.json','story/bible.md','timeline/words.json',PROPOSAL_PATH,PLAN_PATH)
ROOT = Path(__file__).resolve().parents[1]
STYLE_FIELDS = {'style', 'bars', 'fadeIn', 'fadeOut', 'palette', 'artDirection'}
SOUND_FIELDS = {'music', 'sfx', 'loudness'}
VISUAL_SHOT_FIELDS = {'actions', 'qc'}
SOUND_SHOT_FIELDS = {'sfx', 'amb'}
WAITING = 'AWAITING_APPROVAL'
WORKING = {'IN_PROGRESS', 'CHANGES_REQUESTED', 'QC_FAILED'}
BATCH = re.compile(r'^scenes/batches/(batch-\d{3,})/')
REVIEW_REQUIRED = {'style':{'build/styles/style_grid.png','build/stills/sheet_01.png'},
                   'batch':{'build/batch_preview.mp4','build/visual_quality.json'},
                   'sound':{'build/mix.wav','build/voice_full.wav','out/audio_timing_qc.json','out/audio_timing_qc.md'},
                   'preview':{'build/review_preview.mp4','build/visual_quality.json'}}
REVIEW_OPTIONAL = {'sound':{'out/missing_sound_assets.md','out/missing_sound_assets.json'}}



def now():
    return datetime.now(timezone.utc).isoformat()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def safe_file(root, rel):
    root = Path(root).resolve()
    p = root / rel
    require(not Path(rel).is_absolute() and '..' not in Path(rel).parts, 'Unsafe relative file path')
    require(p.resolve().is_relative_to(root), 'File outside project')
    require(p.is_file() and not any(x.is_symlink() for x in (p, *p.parents) if x != root and x.is_relative_to(root)), 'Missing or unsafe artifact: ' + str(rel))
    return p


@contextmanager
def locked(project):
    p = Path(project).resolve()
    require((p/'config.json').is_file(), 'Project config missing')
    require(not any((p/name).is_symlink() for name in ('build','out','production')),'Reserved project directories cannot be symlinks')
    control = p/'production'
    require(not control.is_symlink(), 'Production directory cannot be a symlink')
    control.mkdir(exist_ok=True)
    fpath = control/'.lock'
    require(not fpath.is_symlink(), 'Unsafe production lock')
    with fpath.open('a+b') as f:
        if os.name == 'nt':
            import msvcrt
            if f.seek(0,2) == 0:
                f.write(b'0'); f.flush()
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(f, fcntl.LOCK_EX)
        try:
            yield p
        finally:
            if os.name == 'nt':
                f.seek(0); msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(f, fcntl.LOCK_UN)


def state_file(p):
    return p/'production/state.json'


def new_stage(id, **kw):
    return {'id':id, 'status':'NOT_STARTED', **kw}


def event(s, action, stage=None, **kw):
    s['history'].append({'at':now(),'action':action,'stage':stage, **kw})


def save(p,s):
    atomic_json(state_file(p),s)


def load(p, *, previous_release=False):
    require(state_file(p).is_file() and not state_file(p).is_symlink(), 'Production state missing: run production_manager.py init; no implicit approval for legacy projects')
    s = read_json(state_file(p))
    allowed = {VERSION, '0.4.0', '0.4.1', '0.4.2', '0.4.3', '0.4.4', '0.4.5', '0.5.0', '0.5.1', '0.5.2', '0.5.3', '0.6.0'} if previous_release else {VERSION}
    require(s.get('schema') == SCHEMA and s.get('release') in allowed, 'Production state schema/release mismatch: run migrate for supported existing projects')
    require(isinstance(s.get('stages'),list) and len(s['stages'])>=2 and [x['id'] for x in s['stages'][:2]]==['intake','storyboard'], 'Invalid production stage structure')
    require(len({x['id'] for x in s['stages']})==len(s['stages']) and isinstance(s.get('history'),list), 'Invalid production state')
    require(1 <= s['batch_size'] <= 50, 'Invalid batch size')
    marker = s.get('planning_contract')
    current = type(marker) is int and marker == PLANNING_CONTRACT
    require(current or (previous_release and 'planning_contract' not in s),
            'Production planning contract mismatch: run migrate for legacy projects')
    return s


def cfg_and_sources(p):
    return read_json(p/'config.json'), project_snapshot(p)


def snapshot(p, stage):
    """Stage dependencies. Full-preview approval additionally binds every source.
    Batch scope assumes project authors isolate shot code and assets in batch folders.
    Arbitrary dynamic JS imports/side effects cannot be proven independent.
    """
    cfg, files = cfg_and_sources(p)
    kind = stage['id']
    if kind == 'intake':
        voice = voice_path(p,cfg)
        require(voice.relative_to(p).as_posix().startswith('input/'), 'Narration must be in input/')
        require(cfg.get('script') is None or str(cfg['script']).startswith('input/'), 'Script must be in input/')
        return {'config':{k:v for k,v in cfg.items() if k not in STYLE_FIELDS|SOUND_FIELDS},
                'files':{k:v for k,v in files.items() if k.startswith('input/')}}
    story = read_json(p/'story/shots.json')
    if kind == 'storyboard':
        projected = {k:v for k,v in story.items() if k not in ('shots','music','sfx')}
        projected['shots'] = [{k:v for k,v in x.items() if k not in VISUAL_SHOT_FIELDS|SOUND_SHOT_FIELDS} for x in story['shots']]
        return {'story':projected, 'files':{k:v for k,v in files.items() if (k.startswith(('story/','timeline/')) and k!='story/shots.json')}}
    if kind == 'style':
        out = {'config':{k:v for k,v in cfg.items() if k in STYLE_FIELDS},
               'cast':files.get('scenes/cast.js'), 'style_document':files.get('style/identity.md')}
        if cfg.get('castProfile') == 'if-invers':
            template = Path(__file__).resolve().parent/'templates/if-invers/cast.js'
            # Bind both the fixed entry and its editable roster to style approval.
            out['cast_roster'] = files.get('scenes/cast-roster.js')
            out['cast_entry_matches_release'] = out['cast'] == digest(template)
        return out
    if kind.startswith('batch-'):
        ids = set(stage['shots'])
        data = {k:v for k,v in files.items() if not k.startswith(('input/','timeline/','story/','audio/')) and k!='config.json' and (not BATCH.match(k) or BATCH.match(k).group(1)==kind)}
        return {'files':data,'visual':[{k:v for k,v in x.items() if k not in SOUND_SHOT_FIELDS} for x in story['shots'] if x['id'] in ids]}
    return {'files':files}


def artifact_ok(p, review):
    try:
        return bool(review and review['files']) and all(digest(safe_file(p, x['path']))==x['sha256'] for x in review['files'])
    except (ValueError, OSError, KeyError, TypeError):
        return False


def stale_delivery(p, reason):
    f = p/'out/delivery_safety.json'
    if f.exists():
        report(p,'delivery_safety','STALE',reason=reason,note='Previous video retained, not current delivery')


def reset_from(p,s,index,reason):
    targets=s['stages'][index:]
    # Preserve history and old review files; invalidate the chain, not source files.
    for st in targets:
        if st['status'] != 'NOT_STARTED':
            event(s,'INVALIDATED',st['id'],reason=reason,previous=st['status'],approval=st.get('approval'))
        for k in ('approval','review','submission','delivery','error','attempt'):
            st.pop(k,None)
        st['status']='NOT_STARTED'
    targets[0]['status']='INVALIDATED'
    if index<=1:
        s['stages']=s['stages'][:2]  # regenerate batch plan only after storyboard approval
    stale_delivery(p,reason)


def synchronize(p,s):
    """Revalidate in dependency order, even on resume/approval/render."""
    for i,st in enumerate(s['stages']):
        if st['status'] not in ('APPROVED',WAITING,'DELIVERED'):
            break
        try:
            if st['status']=='DELIVERED':
                d=st['delivery']
                valid=snapshot(p,st)==d['snapshot'] and digest(safe_file(p,d['path']))==d['sha256']
                gate=read_json(p/'out/delivery_safety.json')
                valid=valid and gate.get('status')=='PASS' and gate.get('release')==VERSION and gate.get('media',{}).get('sha256')==d['sha256']
            else:
                mark=st['submission'] if st['status']==WAITING else st['approval']
                valid=snapshot(p,st)==mark['snapshot']
                if st['status']==WAITING:
                    valid=valid and project_snapshot(p)==mark['full_sources']
                if st.get('review'):
                    valid=valid and artifact_ok(p,st['review']) and mark.get('review_id')==st['review']['id']
                elif st['id'] != 'intake':
                    valid=False
                if st['id']=='storyboard':
                    valid=valid and {x['original'] for x in st.get('review',{}).get('files',[])}==set(STORYBOARD_REVIEW)
                    valid=valid and all(rel in mark['snapshot']['files'] for rel in (PROPOSAL_PATH,PLAN_PATH))
        except (ValueError, OSError, KeyError, TypeError):
            valid=False
        if not valid:
            reset_from(p,s,i,'Source, review artifact or delivery changed: '+st['id'])
            save(p,s)
            break
    return s


def active(s):
    return next((st for st in s['stages'] if st['status'] not in ('APPROVED','DELIVERED')),None)


def initialize(project,batch_size=8):
    require(type(batch_size)==int and 1<=batch_size<=50,'Batch size must be 1..50')
    with locked(project) as p:
        require(not state_file(p).exists(),'State already exists; use status/resume, never overwrite approvals')
        cfg=read_json(p/'config.json'); voice_path(p,cfg)
        s={'schema':SCHEMA,'release':VERSION,'project_id':uuid.uuid4().hex,'batch_size':batch_size,
           'stages':[new_stage('intake'),new_stage('storyboard')],'history':[],
           'planning_contract':PLANNING_CONTRACT}
        event(s,'INITIALIZED',batch_size=batch_size)
        save(p,s); return s


def build_plan(p,s):
    cfg=read_json(p/'config.json'); story=read_json(p/'story/shots.json'); timeline(cfg,story)
    shots=story['shots']; size=s['batch_size']; batches=[]
    for i in range(0,len(shots),size):
        group=shots[i:i+size]; id=f'batch-{len(batches)+1:03d}'
        batches.append(new_stage(id,shots=[x['id'] for x in group],start=group[0]['start'],end=group[-1]['end'],source_dir='scenes/batches/'+id))
    s['stages']=s['stages'][:2]+[new_stage('style'),*batches,new_stage('sound'),new_stage('preview'),new_stage('final')]


def review_copy(p, stage, rels, sources):
    require(rels and len(set(rels))==len(rels),'Missing/duplicate review artifacts')
    rid=uuid.uuid4().hex
    dest=p/'production/reviews'/rid
    require(not (p/'production/reviews').is_symlink(),'Unsafe review directory')
    dest.mkdir(parents=True)
    out=[]
    for i,rel in enumerate(rels):
        src=safe_file(p,rel)
        d=dest/f'{i+1:02d}-{src.name}'
        shutil.copyfile(src,d)
        require(digest(src)==digest(d),'Artifact changed during capture')
        out.append({'path':d.relative_to(p).as_posix(),'sha256':digest(d),'original':rel})
    return {'id':rid,'files':out,'snapshot':sources,'full_sources':project_snapshot(p),'at':now()}


def status(project):
    with locked(project) as p:
        return synchronize(p,load(p))


def migrate(project):
    """Explicit migration to the current release. Never carry rendered approvals
    across an engine release or planning-contract upgrade. Only intake may survive.
    """
    with locked(project) as p:
        s = load(p, previous_release=True)
        if s['release'] == VERSION and s.get('planning_contract') == PLANNING_CONTRACT:
            return {'status':'CURRENT', 'release':VERSION, 'active':stage_view(active(synchronize(p,s)))}
        old = s['release']
        archive = p/'production/migrations'
        require(not archive.is_symlink(), 'Unsafe migration archive directory')
        archive.mkdir(exist_ok=True)
        backup = archive/(old+'-'+uuid.uuid4().hex+'.json')
        shutil.copyfile(state_file(p), backup)
        require(digest(backup) == digest(state_file(p)), 'State changed while archiving migration')
        s['release'] = VERSION
        s['planning_contract'] = PLANNING_CONTRACT
        # Legacy storyboard approval cannot authorize the new mandatory planning contract.
        restart = 1 if s['stages'][0]['status']=='APPROVED' else 0
        reset_from(p,s,restart,'Engine release or planning contract changed; approve a current production plan')
        event(s,'MIGRATE',from_release=old,to_release=VERSION,archive=backup.relative_to(p).as_posix())
        save(p,s)
        s = synchronize(p,s)
        return {'status':'MIGRATED','release':VERSION,'active':stage_view(active(s)),
                'archive':backup.relative_to(p).as_posix(),
                'note':'Existing sources and review files retained. Storyboard plan and downstream reviews require regeneration.'}


def begin(project):
    with locked(project) as p:
        s=synchronize(p,load(p)); st=active(s)
        require(st is not None,'Project already delivered; reopen a stage to revise')
        require(st['status']!=WAITING,'Awaiting explicit approval; approve/reject first')
        if st['status']!='IN_PROGRESS':
            st['status']='IN_PROGRESS'; st['attempt']=uuid.uuid4().hex; st.pop('error',None); event(s,'BEGIN',st['id']); save(p,s)
        return st


def validate_saved_plan(p):
    """Recompile the saved proposal from authoritative current inputs; compare exact normalized JSON."""
    from production_plan import compile_project_data, strict_json, canonical
    proposal = strict_json(safe_file(p,PROPOSAL_PATH))
    saved = strict_json(safe_file(p,PLAN_PATH))
    current = compile_project_data(p,proposal)
    require(canonical(saved)==canonical(current),
            'Saved production plan is stale or modified; run plan --proposal during storyboard')
    return current


def write_production_plan(project, proposal_path):
    """The only supported plan-writing command. Never advances or approves a stage."""
    from production_plan import compile_project_data, strict_json
    require(proposal_path,'--proposal is required for plan')
    with locked(project) as p:
        s=synchronize(p,load(p)); st=active(s)
        require(st is not None and st['id']=='storyboard' and st['status']=='IN_PROGRESS',
                'Production blocked: begin storyboard before generating a plan; resolve pending approval first')
        proposal=strict_json(proposal_path)
        current=compile_project_data(p,proposal)
        # Project snapshot rejects symlinked project files and directories before writing.
        # A crash between atomic writes leaves a mismatched pair; submit will fail closed.
        atomic_json(p/PROPOSAL_PATH,proposal)
        atomic_json(p/PLAN_PATH,current)
        validate_saved_plan(p)
        event(s,'PLAN_COMPILED','storyboard',sha256=digest(p/PLAN_PATH),shots=len(current['shots']))
        save(p,s)
        return {'status':current['status'],'proposal':PROPOSAL_PATH,'plan':PLAN_PATH,
                'sha256':digest(p/PLAN_PATH),'shots':len(current['shots']),
                'warnings':current['warnings'],'approval_required':True}


def submit(project):
    with locked(project) as p:
        s=synchronize(p,load(p)); st=active(s)
        require(st is not None and st['status']=='IN_PROGRESS' and st['id']!='final','Begin a reviewable stage first')
        cur=snapshot(p,st)
        if st['id']=='intake':
            st['review']=review_copy(p,st,['config.json'],cur)
        elif st['id']=='storyboard':
            before=project_snapshot(p)
            preflight(p)
            for rel in STORYBOARD_REVIEW:
                require(safe_file(p,rel).stat().st_size>0,'Storyboard evidence empty: '+rel)
            validate_saved_plan(p)
            require(project_snapshot(p)==before,'Storyboard sources changed during plan validation')
            st['review']=review_copy(p,st,list(STORYBOARD_REVIEW),cur)
            require(st['review']['full_sources']==before and all(before[x['original']]==x['sha256'] for x in st['review']['files']),
                    'Storyboard sources changed during review capture')
        else:
            require(artifact_ok(p,st.get('review')) and st['review']['snapshot']==cur and st['review']['full_sources']==project_snapshot(p),'Generate a current stage preview/audition with the studio first')
        require(snapshot(p,st)==cur,'Sources changed during submission')
        st['submission']={'token':secrets.token_hex(6),'snapshot':cur,'full_sources':project_snapshot(p),'review_id':st['review']['id'],'at':now()}
        st['status']=WAITING; event(s,'SUBMIT',st['id'],review_id=st['review']['id']); save(p,s)
        return st


def approve(project,token):
    with locked(project) as p:
        s=synchronize(p,load(p)); st=active(s)
        require(st is not None and st['status']==WAITING,'No current submission awaiting approval')
        require(secrets.compare_digest(st['submission']['token'],token),'Approval token does not match current review')
        if st['id']=='storyboard':
            validate_saved_plan(p)
            require(snapshot(p,st)==st['submission']['snapshot'] and project_snapshot(p)==st['submission']['full_sources'],
                    'Storyboard changed during approval; submit a fresh review')
        st['approval']={**st.pop('submission'),'approved_at':now()}
        st['approval'].pop('full_sources',None)
        st['status']='APPROVED'; event(s,'APPROVE',st['id'],review_id=st['review']['id'])
        if st['id']=='storyboard': build_plan(p,s)
        st['review'].pop('full_sources',None)
        save(p,s); return active(s)


def reject(project,reason):
    require(reason.strip(),'Revision reason required')
    with locked(project) as p:
        s=synchronize(p,load(p)); st=active(s)
        require(st is not None and st['status']==WAITING,'No current review to reject')
        event(s,'REJECT',st['id'],reason=reason,review_id=st['review']['id'])
        st.pop('submission',None); st.pop('review',None); st['status']='CHANGES_REQUESTED'; save(p,s); return st


def reopen(project,stage,reason):
    require(reason.strip(),'Revision reason required')
    with locked(project) as p:
        s=synchronize(p,load(p)); ids=[x['id'] for x in s['stages']]
        require(stage in ids,'Unknown stage')
        i=ids.index(stage); require(s['stages'][i]['status'] in ('APPROVED','DELIVERED',WAITING),'Only reviewed stages can be reopened; resume the active stage instead')
        reset_from(p,s,i,reason); event(s,'REOPEN',stage,reason=reason); save(p,s); return active(s)


def file_generation(p, rel):
    path=p/rel
    if not path.exists(): return None
    path=safe_file(p,rel); st=path.stat()
    return [st.st_mtime_ns,st.st_ctime_ns,st.st_size,st.st_ino,digest(path)]


def authorize(project, operation):
    """Return a run context used to recheck stage and full sources at completion."""
    from version_guard import verify_installed
    require(verify_installed(ROOT)['status']=='PASS','Version Guard failed')
    p=Path(project).resolve()
    # The bundled self-test stays preview-only. No full render or mixer exception.
    if operation=='diagnostic' and p.parent==ROOT/'examples' and p.name in ('connected-home','reaction-time','strength-native','visual-upgrades','camera-v2','acting-v1','acting-v1-portrait','builder-v1','builder-v1-portrait','director-v1','director-v1-portrait','face-v1','face-v1-portrait','recurring-cast','recurring-cast-portrait','transport-assets-preview','composition-preview','composition-preview-portrait','interaction-preview','interaction-preview-portrait','selection-preview','selection-preview-portrait','expansion-preview','expansion-preview-portrait','stress-preview','stress-preview-portrait'):
        return {'example':True}
    with locked(p) as p:
        s=synchronize(p,load(p)); st=active(s)
        require(st is not None and st['status']=='IN_PROGRESS','Production blocked: begin current stage or resolve pending approval')
        expected={'storyboard':'storyboard','style':'style','batch':'batch','sound':'sound','preview':'preview','diagnostic':'preview','final':'final'}[operation]
        require(st['id']==expected or (expected=='batch' and st['id'].startswith('batch-')),f'Production blocked: current stage is {st["id"]}; {operation} is not authorized')
        ctx={'project_id':s['project_id'],'stage':st['id'],'operation':operation,'sources':project_snapshot(p),
             'snapshot':snapshot(p,st),'attempt':st['attempt'],'run_id':uuid.uuid4().hex}
        if operation in REVIEW_REQUIRED:
            ctx['previous_outputs']={rel:file_generation(p,rel) for rel in sorted(REVIEW_REQUIRED[operation]|REVIEW_OPTIONAL.get(operation,set()))}
        if expected=='batch': ctx.update({k:st[k] for k in ('shots','start','end')})
        if operation in ('sound','preview','final'):
            ctx['approved_batch_qc']=[str(safe_file(p,next(f['path'] for f in b['review']['files'] if f['original']=='build/visual_quality.json')))
                                      for b in s['stages'] if b['id'].startswith('batch-')]
        if operation in ('preview','final'):
            sound=next(x for x in s['stages'] if x['id']=='sound')
            wav=next(x for x in sound['review']['files'] if x['original']=='build/mix.wav')
            ctx['approved_audio']=str(safe_file(p,wav['path']))
            ctx['approved_sound_files']={x['original']:str(safe_file(p,x['path'])) for x in sound['review']['files']}
        return ctx


def check_context(p,s,ctx):
    st=active(s)
    require(st is not None and st['status']=='IN_PROGRESS' and st['id']==ctx['stage'] and s['project_id']==ctx['project_id'] and st.get('attempt')==ctx.get('attempt'), 'Production stage changed during operation')
    require(project_snapshot(p)==ctx['sources'] and snapshot(p,st)==ctx['snapshot'], 'Project sources changed during operation')
    return st


def verify_context(project,ctx):
    with locked(project) as p:
        s=synchronize(p,load(p)); check_context(p,s,ctx)


def validate_review(p,ctx,rels):
    """Reject missing, old, undecodable or incomplete official review output."""
    files={rel:safe_file(p,rel) for rel in rels}
    # Compare the previous on-disk generation, not wall-clock timestamps: filesystem clocks can be coarse.
    require(all(file_generation(p,rel)!=ctx['previous_outputs'][rel] for rel in files),'Stale review output; regenerate this stage')
    hashes={rel:digest(f) for rel,f in files.items()}
    kind=ctx['operation']
    if kind=='style':
        identity = snapshot(p, {'id':'style'})
        if 'cast_entry_matches_release' in identity:
            require(identity['cast_entry_matches_release'] and identity['cast_roster'],
                    'If Invers cast entry or roster is missing/modified; restore cast.js and edit cast-roster.js only')
        for rel,f in files.items():
            if rel.endswith('.png'):
                require(f.read_bytes()[:8]==b'\x89PNG\r\n\x1a\n','Style review is not a PNG')
                run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(f),'-frames:v','1','-f','null','-'])
    elif kind in ('batch','preview'):
        qc=read_json(files['build/visual_quality.json'])
        require(qc.get('status') in ('REVIEW','PARTIALLY_TESTED') and type(qc.get('planned_samples')) is int and qc['planned_samples']>0 and qc['reviewed_samples']==qc['planned_samples'],'Required preview sampling did not complete')
        cfg=read_json(p/'config.json'); story=read_json(p/'story/shots.json')
        verify_camera_quality(qc,story,cfg.get('fps',24),set(ctx['shots']) if kind=='batch' else None)
        from audio_sync_contract import strict_plan, report_events, load_reports
        plan=read_json(p/PLAN_PATH)
        from quality_contract import verify_motion_quality, verify_approved_batches, verify_mux
        unified=verify_motion_quality(p,qc,plan,story,cfg.get('fps',24),set(ctx['shots']) if kind=='batch' else None,ctx['run_id'])
        if kind=='preview':
            verify_approved_batches(p,plan,story,cfg.get('fps',24),ctx['approved_batch_qc'],unified)
        if strict_plan(plan):
            observed=report_events(plan,[qc.get('audio_sync')],set(ctx['shots']) if kind=='batch' else None)
            if kind=='preview': require(observed==report_events(plan,load_reports(ctx['approved_batch_qc'])),'A/V preview events differ from approved batches')
        state=preflight(p) if kind=='preview' else timeline(cfg,story)
        for dim in ('width','height'):
            state[dim]=math.floor(state[dim]*.25+.5)*2
        if kind=='batch':
            state['frames']=math.ceil(ctx['end']*state['fps'])-math.ceil(ctx['start']*state['fps'])
            state['encoded_duration']=state['frames']/state['fps'];state['voice']=None
            verify_media(files['build/batch_preview.mp4'],state)
        else:
            verify_media(files['build/review_preview.mp4'],state,audio=True)
            if strict_plan(plan):
                actual=verify_mux(files['build/review_preview.mp4'],ctx['approved_audio'],cfg.get('loudness',-14))
                require(actual==qc.get('mux_quality'),'Missing or mismatched measured mux evidence')
    elif kind=='sound':
        state=preflight(p)
        require(audio_samples(files['build/mix.wav'])==state['mix_samples'] and audio_samples(files['build/voice_full.wav'])==state['voice']['samples'],'Audio review sample coverage mismatch')
        audit=read_json(files['out/audio_timing_qc.json'])
        require(audit.get('schema')=='aitrends.audio-timing-qc.v1','Missing current audio timing audit')
        from audio_sync_contract import validate_master
        plan=read_json(p/PLAN_PATH);cfg=read_json(p/'config.json')
        from quality_contract import verify_approved_batches,verify_sound_files
        verify_approved_batches(p,plan,read_json(p/'story/shots.json'),state['fps'],ctx['approved_batch_qc'])
        validate_master(plan,ctx,audit,state,files,digest,target=cfg.get('loudness',-14))
        verify_sound_files(plan,state,files,audit,cfg.get('loudness',-14))
    return hashes


def record_review(project,ctx,rels):
    operation=ctx['operation']; require(operation in REVIEW_REQUIRED,'Operation cannot produce an approval review')
    got=set(rels); expected=REVIEW_REQUIRED[operation]
    require((bool(got & expected) if operation=='style' else expected<=got), 'Required generated review evidence missing')
    require(got<=expected|REVIEW_OPTIONAL.get(operation,set()),'Unexpected review output path')
    with locked(project) as p:
        s=synchronize(p,load(p)); st=check_context(p,s,ctx)
        hashes=validate_review(p,ctx,rels)
        st['review']=review_copy(p,st,rels,ctx['snapshot'])
        require(all(hashes[x['original']]==x['sha256'] for x in st['review']['files']),'Review output changed during validation')
        check_context(p,s,ctx)
        event(s,'REVIEW_GENERATED',st['id'],review_id=st['review']['id']); save(p,s); return st['review']


def fail(project,ctx,reason):
    if not ctx or ctx.get('example'): return
    with locked(project) as p:
        s=synchronize(p,load(p)); st=active(s)
        if st and st['id']==ctx['stage'] and st['status']=='IN_PROGRESS' and st.get('attempt')==ctx.get('attempt'):
            st['status']='QC_FAILED'; st['error']=reason; st.pop('review',None)
            event(s,'QC_FAILED',st['id'],reason=reason); save(p,s)


def delivered(project,ctx,path,sha256):
    with locked(project) as p:
        s=synchronize(p,load(p)); st=check_context(p,s,ctx)
        require(st['id']=='final','Final delivery is not authorized')
        rel=Path(path).resolve().relative_to(p).as_posix()
        require(rel.startswith('out/') and digest(safe_file(p,rel))==sha256,'Invalid final delivery file')
        gate=read_json(p/'out/delivery_safety.json')
        require(gate.get('status')=='PASS' and gate.get('media',{}).get('sha256')==sha256,'Final safety receipt missing or mismatched')
        st['delivery']={'path':rel,'sha256':sha256,'snapshot':ctx['snapshot'],'at':now()}
        st['status']='DELIVERED'; event(s,'DELIVERED','final',sha256=sha256,path=rel); save(p,s)


def stage_view(st):
    if not st: return None
    r={k:v for k,v in st.items() if k in ('id','status','shots','start','end','source_dir','error','delivery')}
    if st.get('review'):
        r['review']={k:v for k,v in st['review'].items() if k in ('id','files','at')}
    if st.get('submission'):
        r['submission']={k:v for k,v in st['submission'].items() if k in ('token','at','review_id')}
    return r


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('action',choices=['init','migrate','status','begin','plan','submit','approve','reject','reopen','check','verify','record-review','fail'])
    ap.add_argument('--project',required=True); ap.add_argument('--batch-size',type=int,default=8)
    ap.add_argument('--token'); ap.add_argument('--reason'); ap.add_argument('--stage'); ap.add_argument('--proposal')
    ap.add_argument('--operation',choices=['storyboard','style','batch','sound','preview','diagnostic','final'])
    ap.add_argument('--context'); ap.add_argument('--artifact',action='append',default=[])
    a=ap.parse_args()
    try:
        from version_guard import verify_installed
        require(verify_installed(ROOT)['status']=='PASS','Version Guard failed')
        if a.action=='init': r=initialize(a.project,a.batch_size)
        elif a.action=='migrate': r=migrate(a.project)
        elif a.action=='status':
            s=status(a.project); r={'release':s['release'],'planning_contract':s['planning_contract'],'active':stage_view(active(s)),'stages':[{k:v for k,v in x.items() if k in ('id','status','shots','start','end','delivery','error','source_dir')} for x in s['stages']]}
        elif a.action=='begin': r=stage_view(begin(a.project))
        elif a.action=='plan': r=write_production_plan(a.project,a.proposal)
        elif a.action=='submit': r=stage_view(submit(a.project))
        elif a.action=='approve': r=stage_view(approve(a.project,a.token or ''))
        elif a.action=='reject': r=stage_view(reject(a.project,a.reason or ''))
        elif a.action=='reopen': r=stage_view(reopen(a.project,a.stage,a.reason or ''))
        elif a.action=='check':
            r=authorize(a.project,a.operation)
            if a.context: atomic_json(a.context,r)
        elif a.action=='verify': verify_context(a.project,read_json(a.context)); r={'status':'PASS'}
        elif a.action=='record-review':
            rv=record_review(a.project,read_json(a.context),a.artifact); r={k:v for k,v in rv.items() if k in ('id','files','at')}
        elif a.action=='fail': fail(a.project,read_json(a.context),a.reason or 'Operation failed'); r={'status':'QC_FAILED'}
        print(json.dumps(r,ensure_ascii=True,indent=2))
    except (ValueError, OSError, KeyError, TypeError, RuntimeError) as e:
        print('PRODUCTION BLOCKED: '+str(e),file=sys.stderr); return 2
    return 0

if __name__=='__main__': sys.exit(main())
