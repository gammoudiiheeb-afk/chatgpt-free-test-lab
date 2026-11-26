#!/usr/bin/env python3
"""Two preview renders, full decode, then independent actual-player continuity audit. No benchmark."""
import argparse,json,os,shutil,signal,subprocess,time
from pathlib import Path
from prepare import prepare,digest,write,NAMES
HERE=Path(__file__).resolve().parent
FRAMES=288
SPECS=[('16x9',NAMES[0],1280,720),('9x16',NAMES[1],720,1280)]
def run(cmd,cwd,log,deadline):
    remaining=deadline-time.monotonic()
    if remaining<=0:raise TimeoutError('soft deadline: '+log.name)
    with log.open('wb') as out:
        p=subprocess.Popen(cmd,cwd=cwd,stdout=out,stderr=subprocess.STDOUT,start_new_session=True)
        try:
            if p.wait(timeout=remaining)!=0:raise RuntimeError(f'{log.name}: exit {p.returncode}')
        finally:
            if p.poll() is None:
                try:os.killpg(p.pid,signal.SIGKILL)
                except ProcessLookupError:pass
                p.wait()
def cmd(args,deadline):
    remaining=deadline-time.monotonic()
    if remaining<=0:raise TimeoutError('soft deadline')
    return subprocess.check_output(args,stderr=subprocess.STDOUT,text=True,timeout=min(120,remaining))
def decode(video,w,h,deadline):
    data=json.loads(cmd(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(video)],deadline));assert len(data['streams'])==1,'silent video only';v=data['streams'][0]
    assert (v['width'],v['height'],v['codec_name'],v['pix_fmt'],int(v['nb_frames']))==(w,h,'h264','yuv420p',FRAMES),v
    assert v['avg_frame_rate']=='24/1' and abs(float(data['format']['duration'])-12)<=1/24,v
    text=cmd(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(video),'-map','0:v:0','-fps_mode','passthrough','-c:v','rawvideo','-pix_fmt','yuv420p','-threads','1','-f','framemd5','-'],deadline)
    rows=[[x.strip() for x in line.split(',')] for line in text.splitlines() if line and not line.startswith('#')]
    assert len(rows)==FRAMES and [int(r[2]) for r in rows]==list(range(FRAMES));assert all(int(r[3])==1 and int(r[4])==w*h*3//2 for r in rows)
    return data,text

def main():
    p=argparse.ArgumentParser();p.add_argument('--kit',type=Path,required=True);p.add_argument('--out',type=Path,required=True);p.add_argument('--start',type=Path,required=True);a=p.parse_args()
    kit=a.kit.resolve();out=a.out.resolve();out.mkdir(parents=True,exist_ok=True);deadline=time.monotonic()+max(0,float(a.start.read_text())+38*60-time.time());previews={};audits={};errors=[];cross_aspect=False
    def save():
        decision='PASS_PENDING_HUMAN_REVIEW' if len(previews)==len(audits)==2 and cross_aspect and not errors else 'NOT_APPROVED_INCOMPLETE_OR_FAILED'
        d=dict(base='91f4323beeaa4c0ed4fa78e6ffccc8e8c5998ea4',candidate=os.getenv('CONTINUITY_CANDIDATE_SHA'),workflow_commit=os.getenv('GITHUB_SHA'),run_id=os.getenv('GITHUB_RUN_ID'),audio='NOT_TESTED_SILENT',previews=previews,audits=audits,cross_aspect_world_and_paint_equal=cross_aspect,errors=errors,decision=decision);write(out/'summary.json',d)
        lines=['# Scene continuity - acceptance evidence','Silent diagnostic previews; no original-audio synchronization claim. Human viewing required.', '', '0-3s: approach. 3-6s: reach/open and withdraw. Door fully open at frame 122 (5.083s). 6-9s: move to vessel, exact attachment at frame 204 (8.5s), lift settled at frame 212 (8.833s). 9-12s: hold through reaction cut.', '', '| Aspect | Preview | Full decode | World/pixel seek audit | Cut frames |', '|---|---|---|---|---|']
        for label,_,_,_ in SPECS:
            pv=previews.get(label,{});au=audits.get(label,{});lines.append(f"| {label} | {pv.get('file','pending')} | {pv.get('decode','pending')} | {au.get('status','pending')} | {au.get('cuts','pending')} |")
        for label,au in audits.items():
            lines+=['',f"## {label} - actual paint evidence",f"{au['actualCameraFrames']} camera observations, {au['heldFrames']} attached frames; maximum wrist error {au['maxGripError']:.9g} world units; shuffled full-pixel parity {au['shuffledPixelParity']}.", '| Frame | Time s | Door open | Hero X | Vessel X/Y | Socket |','|---|---:|---:|---:|---|---|']
            for row in au['boundaries']:
                cup=row['cup'];attachment=cup.get('attachment');lines.append(f"| {row['frame']} | {row['time']:.3f} | {row['doorOpen']:.3f} | {row['heroX']:.3f} | {cup['x']:.3f}/{cup['y']:.3f} | {attachment['socket'] if attachment else 'resting'} |")
        lines+=['',f'Cross-aspect identical world and painted state: {cross_aspect}.',f'Decision: **{decision}**. No release or merge.', 'Camera/QC verify declared geometry, not artistic quality or all occlusions. Pixel seek audit is same aspect/renderer, not cross-aspect visual equality. The fixture demonstrates one persistent world with authored actions; no arbitrary script inference.']+['- '+e for e in errors]
        (out/'report.md').write_text('\n'.join(lines)+'\n',encoding='utf-8');return d
    try:
        write(out/'fixture-hashes.json',prepare(kit));run(['node',str(HERE/'fixture-test.mjs'),str(kit)],kit,out/'fixture-test.log',deadline)
        for label,name,w,h in SPECS:
            print('PREVIEW_START',label,flush=True);project=kit/'examples'/name;build=project/'build';folder=out/label;folder.mkdir();video=build/'preview.mp4'
            run(['node','render.mjs','--project',f'examples/{name}','--from','0','--to','12','--workers','2','--format','png','--preset','medium','--crf','18'],kit,folder/'render.log',deadline)
            for name2 in ('visual_quality.json','camera_quality.json'):shutil.copy2(build/name2,folder/name2)
            shutil.copy2(project/'out/version_guard.json',folder/'version_guard.json');assert json.loads((folder/'version_guard.json').read_text())['status']=='PASS'
            q=json.loads((folder/'visual_quality.json').read_text());c=json.loads((folder/'camera_quality.json').read_text());assert q['status'] in ('REVIEW','PARTIALLY_TESTED') and q['planned_samples']==q['reviewed_samples']>0;assert c['status'] in ('PASS','REVIEW') and c['observed_frames']==FRAMES and c['required_shots']==4 and all(x['observed_frames']==72 for x in c['shots'])
            meta,hashes=decode(video,w,h,deadline);write(folder/'ffprobe.json',meta);(folder/'decoded.framemd5').write_text(hashes);dest=out/f'continuity-{label}.mp4';shutil.copy2(video,dest)
            previews[label]=dict(file=dest.name,sha256=digest(dest),frames=FRAMES,width=w,height=h,fps=24,decode='PASS',visual_qc=q['status'],camera_qc=c['status']);save();print('PREVIEW_PASS',label,flush=True)
        for label,name,w,h in SPECS:
            print('AUDIT_START',label,flush=True);folder=out/label;dest=folder/'frame-audit.json';run(['node',str(HERE/'audit.mjs'),str(kit),name,str(dest)],kit,folder/'audit.log',deadline)
            d=json.loads(dest.read_text());assert d['status']=='PASS' and d['frames']==FRAMES and d['shuffledPixelParity'];audits[label]={k:v for k,v in d.items() if k!='records'};save();print('AUDIT_PASS',label,flush=True)
        x,y=[json.loads((out/label/'frame-audit.json').read_text())['records'] for label,_,_,_ in SPECS]
        assert len(x)==len(y)==FRAMES
        for i,(r,s) in enumerate(zip(x,y)):
            assert r['frame']==s['frame']==i and r['actual']['state']==s['actual']['state'] and r['actual']['painted']==s['actual']['painted'],f'world/paint changed with aspect at {i}'
        cross_aspect=True
    except Exception as e:
        errors.append(f'{type(e).__name__}: {e}');print(errors[-1],flush=True)
    d=save();print('DECISION',d['decision'],flush=True);return 0 if d['decision']=='PASS_PENDING_HUMAN_REVIEW' else 2
if __name__=='__main__':raise SystemExit(main())
