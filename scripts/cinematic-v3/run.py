#!/usr/bin/env python3
"""One-run A/B acceptance. Original renderer, shared fixture, isolated kits."""
import argparse, hashlib, json, os, re, select, shutil, signal, statistics, subprocess, time
from pathlib import Path
from prepare import prepare, digest, write, NAMES
HERE=Path(__file__).resolve().parent
FRAMES=288
ASPECTS={'16x9':(NAMES[0],1280,720),'9x16':(NAMES[1],720,1280)}

PAGE=os.sysconf('SC_PAGE_SIZE')
INTERVAL=.10

def proc_snapshot():
    result={}
    for p in Path('/proc').iterdir():
        if not p.name.isdigit():continue
        try:
            line=(p/'stat').read_text();end=line.rfind(')');f=line[end+2:].split()
            result[int(p.name)]=(line[line.find('(')+1:end],int(f[1]),int(f[3]),int(f[19]),max(0,int(f[21]))*PAGE)
        except (OSError,ValueError,IndexError):pass
    return result

def sample_tree(pid,seen):
    snap=proc_snapshot()
    ids={p for p,r in snap.items() if p==pid or r[2]==pid or seen.get(p)==r[3]}
    while True:
        before=len(ids);ids.update(p for p,r in snap.items() if r[1] in ids)
        if len(ids)==before:break
    totals={'node':0,'chrome':0,'ffmpeg':0,'other':0}
    for p in ids:
        name,_,_,identity,rss=snap[p];seen[p]=identity;name=name.lower()
        k='chrome' if 'chrome' in name or 'chromium' in name else 'node' if name.startswith('node') else 'ffmpeg' if name.startswith('ffmpeg') else 'other'
        totals[k]+=rss
    return {**totals,'target_sum':sum(totals[k] for k in ('node','chrome','ffmpeg')),'tree_sum':sum(totals.values())}

def capture(cmd,cwd,log,deadline):
    started=time.monotonic();render_start=render_stop=None;buffer=b'';seen={};count=0
    peaks={k:0 for k in ('node','chrome','ffmpeg','other','target_sum','tree_sum')};render_peaks=peaks.copy()
    next_sample=started;status=None;failure=None
    with log.open('wb') as output:
        p=subprocess.Popen(cmd,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,start_new_session=True)
        try:
            while True:
                now=time.monotonic();remaining=deadline-now
                if remaining<=0:raise TimeoutError('soft deadline: '+log.name)
                if now>=next_sample:
                    sample=sample_tree(p.pid,seen);count+=1
                    for k,v in sample.items():
                        peaks[k]=max(peaks[k],v)
                        if render_start is not None and render_stop is None:render_peaks[k]=max(render_peaks[k],v)
                    next_sample=now+INTERVAL
                ready,_,_=select.select([p.stdout],[],[],max(0,min(next_sample-time.monotonic(),remaining)))
                if not ready:continue
                chunk=os.read(p.stdout.fileno(),65536)
                if not chunk:break
                output.write(chunk);output.flush();buffer+=chunk
                while b'\n' in buffer:
                    line,buffer=buffer.split(b'\n',1);now=time.monotonic()
                    if re.search(rb'Rendering 288 frames with 2 worker',line):render_start=now
                    if b'Rendered candidate (' in line:render_stop=now
            status=p.wait(timeout=max(.1,deadline-time.monotonic()))
            if status!=0:raise RuntimeError(f'{log.name}: exit {status}; see log')
        except BaseException as exc:
            failure=str(exc);raise
        finally:
            if p.poll() is None:
                sample_tree(p.pid,seen);snap=proc_snapshot()
                for pid,identity in seen.items():
                    if pid in snap and snap[pid][3]==identity:
                        try:os.kill(pid,signal.SIGKILL)
                        except ProcessLookupError:pass
                try:os.killpg(p.pid,signal.SIGKILL)
                except ProcessLookupError:pass
                p.wait()
            p.stdout.close()
            record={'wall_seconds':time.monotonic()-started,'render_seconds':render_stop-render_start if render_start is not None and render_stop is not None else None,'rss_peak_bytes':peaks,'render_rss_peak_bytes':render_peaks,'rss_samples':count,'rss_interval_ms':INTERVAL*1000,'exit_code':p.returncode,'failure':failure}
            write(log.with_suffix('.metrics.json'),record)
    return record

def decoded(video,w,h,deadline):
    def cmd(args):
        return subprocess.check_output(args,stderr=subprocess.STDOUT,text=True,timeout=max(.1,min(120,deadline-time.monotonic())))
    data=json.loads(cmd(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(video)]))
    assert len(data['streams'])==1, 'silent video only'
    v=data['streams'][0];assert (v['width'],v['height'],v['codec_name'],v['pix_fmt'],int(v['nb_frames']))==(w,h,'h264','yuv420p',FRAMES),v
    assert v['avg_frame_rate']=='24/1' and abs(float(data['format']['duration'])-12)<=1/24,v
    text=cmd(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(video),'-map','0:v:0','-fps_mode','passthrough','-c:v','rawvideo','-pix_fmt','yuv420p','-threads','1','-f','framemd5','-'])
    rows=[[x.strip() for x in line.split(',')] for line in text.splitlines() if line and not line.startswith('#')]
    assert len(rows)==FRAMES and [int(r[2]) for r in rows]==list(range(FRAMES)), 'missing/nonsequential decoded frames'
    assert all(int(r[3])==1 and int(r[4])==w*h*3//2 for r in rows)
    return v,text,[r[-1] for r in rows]

def main():
    p=argparse.ArgumentParser();p.add_argument('--a',type=Path,required=True);p.add_argument('--b',type=Path,required=True);p.add_argument('--out',type=Path,required=True);p.add_argument('--start',type=Path,required=True);a=p.parse_args();out=a.out.resolve();out.mkdir(parents=True,exist_ok=True)
    deadline=time.monotonic()+max(0,float(a.start.read_text())+38*60-time.time()) # 2 minutes reserved for upload
    kits={'A':a.a.resolve(),'B':a.b.resolve()};modes={'A':'v2','B':'v3'};results=[];audits={};errors=[]
    def save():
        summary={'base':'bd5c0d6f2166ad409dc9526c3788904eaf79fab1','candidate':os.environ.get('V3_CANDIDATE_SHA'),'tested_workflow_commit':os.environ.get('GITHUB_SHA'),'audio':'NOT_TESTED_SILENT','results':results,'audits':audits,'errors':errors,'ratios':{}}
        for ratio in ASPECTS:
            pairs=[]
            for i in (1,2,3):
                x=next((r for r in results if r['ratio']==ratio and r['variant']=='A' and r['round']==i),None);y=next((r for r in results if r['ratio']==ratio and r['variant']=='B' and r['round']==i),None)
                if x and y:pairs.append((x,y))
            d={'pairs':len(pairs),'performance':'INCONCLUSIVE'}
            if pairs:
                am=statistics.median(x['render_seconds'] for x,y in pairs);bm=statistics.median(y['render_seconds'] for x,y in pairs);d.update(A_median_s=am,B_median_s=bm,change_percent=(bm/am-1)*100)
                for variant,idx in (('A',0),('B',1)):
                    for scope in ('rss_peak_bytes','render_rss_peak_bytes'):
                        values=[pair[idx][scope] for pair in pairs]
                        d[variant+'_'+scope+'_median']={k:statistics.median(v[k] for v in values) for k in values[0]}
                        d[variant+'_'+scope+'_max']={k:max(v[k] for v in values) for k in values[0]}
                if len(pairs)==3:d['performance']='PASS' if bm<=am*1.05 else 'FAIL'
            summary['ratios'][ratio]=d
        summary['technical_candidate']='PASS_PENDING_HUMAN_REVIEW' if not errors and len(audits)==4 and all(v['performance']=='PASS' for v in summary['ratios'].values()) else 'NOT_APPROVED'
        write(out/'summary.json',summary)
        lines=['# Cinematic Direction V3 - technical evidence','Silent previews; original-audio synchronization not tested. Human approval required.', '', '| Aspect | Pairs | A median s | B median s | Change % | Performance |','|---|---:|---:|---:|---:|---|']
        for ratio,d in summary['ratios'].items():lines.append(f"| {ratio} | {d['pairs']} | {d.get('A_median_s',0):.2f} | {d.get('B_median_s',0):.2f} | {d.get('change_percent',0):.2f} | {d['performance']} |")
        lines+=['','## Memory (sampled process-tree RSS, 100 ms; MiB)','| Aspect | Variant | Median combined peak | Maximum combined peak |','|---|---|---:|---:|']
        for ratio,d in summary['ratios'].items():
            if d['pairs']:
                for variant in ('A','B'):
                    med=d[variant+'_rss_peak_bytes_median']['target_sum']/2**20;peak=d[variant+'_rss_peak_bytes_max']['target_sum']/2**20
                    lines.append(f'| {ratio} | {variant} | {med:.1f} | {peak:.1f} |')
        lines+=['Combined peak is sampled simultaneously, not a sum of individual category maxima. RSS counts shared mappings in each process; short spikes can be missed.','', '## Shot intent / measured evidence','0–3s: travel/dead zone. 3–6s: reveal a continuously drawn offscreen object. 6–9s: locked hand/handle insert. 9–12s: reaction cut.','Actual image quality and narrative clarity need viewing; the following are geometric measurements.']
        for label,d in audits.items():lines.append(f"- {label}: door first visible={d['firstDoorVisible']/24 if d['firstDoorVisible'] is not None else 'never'}s, fully safe={d['firstDoorSafe']/24 if d['firstDoorSafe'] is not None else 'never'}s, initial hold={d['holdFrames']} frames, cuts={d['cuts']}, mean reaction face/frame height={d['meanFaceHeightReaction']:.3f}, hand/frame height={d['meanHandHeightInsert']:.3f}, required ROI violations={len(d['roiViolations'])}, full pixel-order parity={d['shuffledPixelParity']}.")
        lines+=['','Decision: '+summary['technical_candidate']]+['- '+x for x in errors]
        (out/'report.md').write_text('\n'.join(lines)+'\n',encoding='utf-8');return summary
    def render(variant,ratio,n):
        kit=kits[variant];name,w,h=ASPECTS[ratio];project=kit/'examples'/name;build=project/'build';label=f'{variant}-{ratio}-r{n}';folder=out/label;folder.mkdir(exist_ok=False)
        for file in ('preview.mp4','visual_quality.json','camera_quality.json'):(build/file).unlink(missing_ok=True)
        timing=capture(['node','render.mjs','--project',f'examples/{name}','--from','0','--to','12','--workers','2','--format','png','--preset','medium','--crf','18'],kit,folder/'render.log',deadline)
        assert timing['render_seconds'] is not None,'missing render timer markers'
        assert timing['rss_samples']>0 and timing['render_rss_peak_bytes']['target_sum']>0,'missing RSS samples'
        for file in ('visual_quality.json','camera_quality.json'):shutil.copy2(build/file,folder/file)
        shutil.copy2(project/'out/version_guard.json',folder/'version_guard.json');assert json.loads((folder/'version_guard.json').read_text())['status']=='PASS'
        q=json.loads((folder/'visual_quality.json').read_text());c=json.loads((folder/'camera_quality.json').read_text());assert q['status'] in ('REVIEW','PARTIALLY_TESTED') and q['planned_samples']==q['reviewed_samples']>0;assert c['status'] in ('PASS','REVIEW') and c['observed_frames']>=FRAMES
        v,text,hashes=decoded(build/'preview.mp4',w,h,deadline);write(folder/'ffprobe.json',v);(folder/'decoded.framemd5').write_text(text)
        previous=next((r for r in results if r['variant']==variant and r['ratio']==ratio),None)
        if previous:assert hashes==previous['decoded_hashes'],'repeat output not deterministic: '+label
        if n==1:shutil.copy2(build/'preview.mp4',out/f'{variant}-{ratio}.mp4')
        record={'variant':variant,'ratio':ratio,'round':n,**timing,'decoded_hashes':hashes,'visual_qc':q['status'],'camera_qc':c['status'],'frames':FRAMES};write(folder/'result.json',record);results.append(record);save();print('RENDER',label,timing,flush=True)
    try:
        # Verify runtime equality before fixture overlay: B differs only by the additive V3 code and test.
        ma=json.loads((kits['A']/'release-manifest.json').read_text())['files'];mb=json.loads((kits['B']/'release-manifest.json').read_text())['files'];assert all(mb.get(k)==v for k,v in ma.items());assert set(mb)-set(ma)=={'engine/cinematic-direction-v3.js','tools/test_cinematic_direction_v3.mjs'}
        for variant in ('A','B'):write(out/f'{variant}-fixture-hashes.json',prepare(kits[variant],modes[variant]))
        capture(['node',str(HERE/'fixture-test.mjs'),str(kits['B'])],kits['B'],out/'fixture-geometry.log',deadline)
        for ratio,(name,w,h) in ASPECTS.items():
            ca=kits['A']/'examples'/name;cb=kits['B']/'examples'/name
            for rel in ('scenes/cast.js','story/shots.json'):assert digest(ca/rel)==digest(cb/rel)
            x=json.loads((ca/'config.json').read_text());y=json.loads((cb/'config.json').read_text());assert x.pop('cameraDirection')=='v2' and y.pop('cameraDirection')=='v3' and x==y
        for ratio in ASPECTS:
            for variant in ('A','B'):render(variant,ratio,1)
        # Audit both A and B in actual full-resolution browser before spending on more repetitions.
        for ratio,(name,_,__) in ASPECTS.items():
            for variant in ('A','B'):
                label=f'{variant}-{ratio}';file=out/f'{label}-frame-audit.json';capture(['node',str(HERE/'audit.mjs'),str(kits[variant]),name,modes[variant],str(file)],kits[variant],out/f'{label}-audit.log',deadline)
                d=json.loads(file.read_text());assert d['frames']==FRAMES and d['shuffledPixelParity'];audits[label]={k:v for k,v in d.items() if k!='records'};save()
        for n in (2,3):
            for ratio in ASPECTS:
                prior=[r['wall_seconds'] for r in results if r['ratio']==ratio]
                if deadline-time.monotonic()<max(90,2.4*max(prior)):raise TimeoutError(f'budget cannot fit another complete {ratio} pair')
                for variant in (('B','A') if n%2==0 else ('A','B')):render(variant,ratio,n)
    except Exception as exc:
        errors.append(f'{type(exc).__name__}: {exc}');print(errors[-1],flush=True)
    summary=save();print('DECISION',summary['technical_candidate'],summary['ratios'],flush=True)
    return 0 if summary['technical_candidate']=='PASS_PENDING_HUMAN_REVIEW' else 2
if __name__=='__main__':raise SystemExit(main())
