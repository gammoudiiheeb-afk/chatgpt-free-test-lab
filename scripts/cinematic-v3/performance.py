#!/usr/bin/env python3
"""Only missing round 3, using unchanged original timing and RSS sampler."""
import argparse,json,os,shutil,statistics,subprocess,time
from pathlib import Path
from prepare import prepare,digest,write,NAMES
from run import capture,ASPECTS,FRAMES

BASE='bd5c0d6f2166ad409dc9526c3788904eaf79fab1'
CANDIDATE='91f4323beeaa4c0ed4fa78e6ffccc8e8c5998ea4'
PRIOR_RUN=45716552539
PRIOR_ARTIFACT=15072526199
PRIOR_DIGEST='588b49161f3f1d9486dc3d03f6d1f9d6e8ba6c442916ef11133f520d74339de8'
PRIOR_RUNTIME='d7eabc9192886ecb9b5f47b8912f6608d436b61aae6b2474e5bb664b99fc4061'
PRIOR_IMAGE='20261116.376.1'
# SHA-256 verified previous artifact summary.json: variant, ratio, round,
# render s, whole renderer wall s, Node/Chrome/FFmpeg/combined RSS bytes.
PRIOR=[
 ('A','16x9',1,157.89851385000003,164.082951336,174858240,2508865536,568246272,3163332608),
 ('B','16x9',1,159.376251443,165.376048771,176443392,2542604288,567422976,3174711296),
 ('A','9x16',1,156.10385704000004,162.19264722800006,183934976,2521362432,585789440,3174658048),
 ('B','9x16',1,158.34416860199997,164.46969812600003,191451136,2576203776,581439488,3194372096),
 ('B','16x9',2,160.03465516899996,165.946089713,205848576,2574262272,564436992,3253727232),
 ('A','16x9',2,157.4125175610002,163.42375620000007,175591424,2581245952,566886400,3236839424),
 ('B','9x16',2,158.60799886200016,164.76663644400014,181055488,2576945152,586522624,3263827968),
 ('A','9x16',2,157.05450826800006,163.1347468849999,179068928,2572771328,585420800,3245731840),
]
SCENE='991815af35ea3c85dc91309d8dd1a00eec8ae7456723115b3b2897656f201218'
STORY='f915cfd0e178e4edcd4a68a9f95b37728e3ec4405ffab946faadb51bf313a85a'
CONFIG={
 'A':('ed47f647eaf58c7fb9bd140bf329791693de576def7902b258d5c825c8ad17bd','ecfe677e0119d5c1313d12f0f5013c7317faf0b02ee8f4b552ed971e47de88f5'),
 'B':('773f67e391cbca81c6f576ffc83fd793121d6669b80e75a122a2fae94511c0d3','58ec7dd98c6c2d3dd7380a699e5876db0a1025cde50b380397a11586a1bc4e40')
}
def expected_fixture(v):
    return {f'examples/{name}/{rel}':h for name,cfg in zip(NAMES,CONFIG[v]) for rel,h in [('scenes/cast.js',SCENE),('story/shots.json',STORY),('config.json',cfg)]}
def historical():
    return [dict(variant=v,ratio=r,round=n,render_seconds=s,wall_seconds=w,rss_peak_bytes=dict(node=nd,chrome=ch,ffmpeg=ff,target_sum=tot),source_run=PRIOR_RUN) for v,r,n,s,w,nd,ch,ff,tot in PRIOR]
def command(args,deadline):
    remaining=deadline-time.monotonic()
    if remaining<=0:raise TimeoutError('soft deadline')
    return subprocess.check_output(args,stderr=subprocess.STDOUT,text=True,timeout=min(120,remaining))
def verify_video(video,w,h,deadline):
    # Decode integrity only; no repeated browser pixel audit or delivery MP4.
    data=json.loads(command(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(video)],deadline))
    assert len(data['streams'])==1,'expected silent video only'
    v=data['streams'][0]
    assert (v['width'],v['height'],v['codec_name'],v['pix_fmt'],int(v['nb_frames']),int(v['nb_read_frames']))==(w,h,'h264','yuv420p',FRAMES,FRAMES),v
    assert v['avg_frame_rate']=='24/1' and abs(float(data['format']['duration'])-12)<=1/24,v
    progress=command(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(video),'-map','0:v:0','-fps_mode','passthrough','-progress','pipe:1','-nostats','-f','null','-'],deadline)
    assert 'progress=end' in progress and int([x.split('=',1)[1] for x in progress.splitlines() if x.startswith('frame=')][-1])==FRAMES,progress
    return data,progress
def summary_data(results,errors,env):
    old=historical();ratios={}
    runtime_match=env['runtime_sha256']==PRIOR_RUNTIME
    image_match=env.get('image_version')==PRIOR_IMAGE
    for ratio in ASPECTS:
        previous=[r for r in old if r['ratio']==ratio];new=[r for r in results if r['ratio']==ratio]
        a=next((r for r in new if r['variant']=='A'),None);b=next((r for r in new if r['variant']=='B'),None)
        baseline=statistics.median(r['render_seconds'] for r in previous if r['variant']=='A')
        drift=(a['render_seconds']/baseline-1)*100 if a else None
        # No previous CPU model available. Require same recorded runner image,
        # exact recorded runtime and A within 5% of its prior median.
        comparable=bool(a and b and runtime_match and image_match and abs(drift)<=5)
        d=dict(new_pair_complete=bool(a and b),old_A_median_s=baseline,A_baseline_drift_percent=drift,comparable=comparable,performance='INCONCLUSIVE')
        if a and b:d['new_pair_change_percent']=(b['render_seconds']/a['render_seconds']-1)*100
        if comparable:
            for v in ('A','B'):
                group=[r for r in previous+new if r['variant']==v]
                assert len(group)==3
                d[v+'_median_render_s']=statistics.median(r['render_seconds'] for r in group)
                d[v+'_median_wall_s']=statistics.median(r['wall_seconds'] for r in group)
                d[v+'_rss_median_bytes']={k:statistics.median(r['rss_peak_bytes'][k] for r in group) for k in ('node','chrome','ffmpeg','target_sum')}
                d[v+'_rss_max_bytes']={k:max(r['rss_peak_bytes'][k] for r in group) for k in ('node','chrome','ffmpeg','target_sum')}
            d['change_percent']=(d['B_median_render_s']/d['A_median_render_s']-1)*100
            d['performance']='PASS' if d['change_percent']<=5 else 'FAIL'
        ratios[ratio]=d
    decision='INCONCLUSIVE' if errors or not all(x['comparable'] for x in ratios.values()) else ('FAIL' if any(x['performance']=='FAIL' for x in ratios.values()) else 'PASS')
    return dict(base=BASE,candidate=CANDIDATE,workflow_commit=os.environ.get('GITHUB_SHA'),new_run=os.environ.get('GITHUB_RUN_ID'),prior_run=PRIOR_RUN,prior_artifact=PRIOR_ARTIFACT,prior_artifact_sha256=PRIOR_DIGEST,environment=env,prior_runtime_sha256=PRIOR_RUNTIME,prior_image_version=PRIOR_IMAGE,runtime_match=runtime_match,image_match=image_match,comparison_rule='Same recorded runtime and runner image, identical fixture hashes, A baseline within 5%; previous CPU model unrecorded; practical comparability, not identical hardware.',audio='NOT_TESTED_SILENT',old_results=old,new_results=results,ratios=ratios,errors=errors,decision=decision)
def main():
    p=argparse.ArgumentParser()
    for arg in ('a','b','out','start'):p.add_argument('--'+arg,type=Path,required=True)
    a=p.parse_args();out=a.out.resolve();out.mkdir(parents=True,exist_ok=True)
    deadline=time.monotonic()+max(0,float(a.start.read_text())+18*60-time.time())
    kits={'A':a.a.resolve(),'B':a.b.resolve()};results=[];errors=[]
    env=json.loads((out/'environment.json').read_text());env['runtime_sha256']=digest(out/'runtime.txt')
    def save():
        d=summary_data(results,errors,env);write(out/'summary.json',d)
        lines=['# V3 performance completion','One extra A/B pair per aspect. No delivery videos or repeated browser pixel audit. Silent; audio synchronization not tested.','',d['comparison_rule'],f"Runtime match: {d['runtime_match']}; image match: {d['image_match']}.",'','| Aspect | Round | A render s | B render s | Change | A peak MiB | B peak MiB |','|---|---:|---:|---:|---:|---:|---:|']
        for ratio in ASPECTS:
            for n in (1,2,3):
                rows=[r for r in d['old_results']+results if r['ratio']==ratio and r['round']==n];x=next((r for r in rows if r['variant']=='A'),None);y=next((r for r in rows if r['variant']=='B'),None)
                fmt=lambda r: f"{r['render_seconds']:.2f}" if r else 'N/A'
                change=f"{(y['render_seconds']/x['render_seconds']-1)*100:+.2f}%" if x and y else 'N/A'
                mem=lambda r: f"{r['rss_peak_bytes']['target_sum']/2**20:.1f}" if r else 'N/A'
                lines.append(f"| {ratio} | {n} | {fmt(x)} | {fmt(y)} | {change} | {mem(x)} | {mem(y)} |")
        lines+=['','## Three-pair medians (only if comparable)','| Aspect | A render s | B render s | Change % | Decision |','|---|---:|---:|---:|---|']
        for ratio,r in d['ratios'].items():
            val=lambda key: f"{r[key]:.2f}" if key in r else 'N/A'
            lines.append(f"| {ratio} | {val('A_median_render_s')} | {val('B_median_render_s')} | {val('change_percent')} | {r['performance']} |")
        lines+=['',f"Overall performance: **{d['decision']}**. No merge, release or promotion.",'RSS sampled every 100 ms; simultaneous combined peak, not sum of category peaks. Shared mappings may be counted multiple times.']+['- '+x for x in errors]
        (out/'report.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
        print('PERFORMANCE_SUMMARY',json.dumps(dict(ratios=d['ratios'],decision=d['decision'],errors=errors)),flush=True);return d
    def render(v,ratio):
        kit=kits[v];name,w,h=ASPECTS[ratio];project=kit/'examples'/name;build=project/'build';video=build/'preview.mp4';label=f'{v}-{ratio}-r3';folder=out/label;folder.mkdir()
        for f in ('preview.mp4','visual_quality.json','camera_quality.json'):(build/f).unlink(missing_ok=True)
        print('PERFORMANCE_START',label,flush=True)
        try:
            timing=capture(['node','render.mjs','--project',f'examples/{name}','--from','0','--to','12','--workers','2','--format','png','--preset','medium','--crf','18'],kit,folder/'render.log',deadline)
            assert timing['render_seconds'] is not None and timing['rss_samples']>0 and timing['render_rss_peak_bytes']['target_sum']>0
            for f in ('visual_quality.json','camera_quality.json'):shutil.copy2(build/f,folder/f)
            shutil.copy2(project/'out/version_guard.json',folder/'version_guard.json')
            assert json.loads((folder/'version_guard.json').read_text())['status']=='PASS'
            q=json.loads((folder/'visual_quality.json').read_text());c=json.loads((folder/'camera_quality.json').read_text())
            assert q['status'] in ('REVIEW','PARTIALLY_TESTED') and q['planned_samples']==q['reviewed_samples']>0
            assert c['status'] in ('PASS','REVIEW') and c['observed_frames']>=FRAMES
            meta,progress=verify_video(video,w,h,deadline);write(folder/'ffprobe.json',meta);(folder/'decode.log').write_text(progress)
            record=dict(variant=v,ratio=ratio,round=3,**timing,frames=FRAMES,visual_qc=q['status'],camera_qc=c['status'],decode='PASS',source_run=os.environ.get('GITHUB_RUN_ID'))
            write(folder/'result.json',record);results.append(record);save();print('PERFORMANCE_RESULT',label,json.dumps(record),flush=True)
        finally:video.unlink(missing_ok=True)
    try:
        assert os.environ.get('V3_CANDIDATE_SHA')==CANDIDATE
        ma=json.loads((kits['A']/'release-manifest.json').read_text())['files'];mb=json.loads((kits['B']/'release-manifest.json').read_text())['files']
        assert all(mb.get(k)==v for k,v in ma.items()) and set(mb)-set(ma)=={'engine/cinematic-direction-v3.js','tools/test_cinematic_direction_v3.mjs'}
        for v in ('A','B'):
            hashes=prepare(kits[v],{'A':'v2','B':'v3'}[v]);write(out/f'{v}-fixture-hashes.json',hashes);assert hashes==expected_fixture(v),'fixture differs from prior approved scene'
        for ratio in ASPECTS:
            for v in ('A','B'):render(v,ratio)
    except Exception as exc:
        errors.append(f'{type(exc).__name__}: {exc}');print(errors[-1],flush=True)
    d=save()
    return 0 if d['decision']=='PASS' else 2
if __name__=='__main__':raise SystemExit(main())
