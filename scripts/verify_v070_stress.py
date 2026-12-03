import hashlib,json,pathlib,shutil,subprocess,sys
p=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);aspect=sys.argv[3];src=p/'build/preview.mp4'
def run(*args):return subprocess.check_output([str(x) for x in args],text=True)
probe=json.loads(run('ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',src));v=next(s for s in probe['streams'] if s['codec_type']=='video')
w,h=(1280,720) if aspect=='landscape' else (720,1280)
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_read_frames']))==(w,h,'24/1',960),v
assert abs(float(probe['format']['duration'])-40)<.06
subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(src),'-f','null','-'],check=True)
pre=json.loads((out/'stress-tests.json').read_text());assert pre['status']=='PASS' and pre['frames']==1920 and pre['combined']==768
plan=json.loads((out/'asset-selection.json').read_text());assert plan['status']=='PASS' and len(plan['shots'])==6
layout=json.loads((p/'out/layout_quality.json').read_text())
assert layout['status']=='PASS' and layout['expected_frames']==layout['observed_frames']==layout['valid_frames']==960,layout
story=json.loads((p/'story/shots.json').read_text())
for s in layout['shots']:
    decl=next(x for x in story['shots'] if x['id']==s['id'])
    count=round((decl['end']-decl['start'])*24)
    assert s['status']=='PASS' and s['valid_frames']==count and not s['issues']
    if decl.get('composition'):
        assert s['composition_frames']==count and s['composition_plan_count']==1
    if decl.get('assetSelection'):
        selected=next(x for x in plan['shots'] if x['id']==s['id'])
        expect=[{'slot':r['id'],'type':r['selected']['type'],'asset':r['selected']['id']} for r in selected['requests']]
        assert s['selection_frames']==count and s['selection_count']==1 and s['selected_assets']==expect
    if decl.get('interaction'):
        assert s['interaction_frames']==count and s['interaction_max_grip_error']<=1e-5 and s['interaction_max_seat_error']<=1e-5
        assert all(r['actorDraws']==1 and not r['issues'] for r in s['interaction_receipts'])
cam=json.loads((p/'out/camera_quality.json').read_text());assert cam['status'] in ('PASS','REVIEW') and cam['required_shots']==9 and all(s['observed_frames']==s['planned_frames'] for s in cam['shots'])
gaps=json.loads((p/'out/missing_visual_assets.json').read_text());assert gaps['total_missing']==0
qc=json.loads((p/'out/visual_quality.json').read_text());assert qc['status'] in ('REVIEW','PARTIALLY_TESTED','PASS') and qc['planned_samples']>0 and qc['reviewed_samples']==qc['planned_samples']
name=f'production-stress-{aspect}.mp4';shutil.copyfile(src,out/name)
for i,s in enumerate(story['shots'],1):
    for j,t in enumerate([s['start']+.35,(s['start']+s['end'])/2,s['end']-.35]):
        subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(t),'-i',str(src),'-frames:v','1',str(out/f'frame-{i:02d}-{j}.png')],check=True)
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(src),'-vf',f'fps=1/4,scale={480 if aspect=="landscape" else 270}:-1,tile=5x2','-frames:v','1',str(out/'contact-sheet.png')],check=True)
for f in ('camera_quality.json','layout_quality.json','visual_quality.json','missing_visual_assets.json','version_guard.json'):shutil.copyfile(p/'out'/f,out/f)
report={'status':'PASS','source_commit':run('git','rev-parse','HEAD').strip(),'aspect':aspect,'frames':960,'combined_frames':sum(s.get('composition_frames',0) for s in layout['shots']),'selection_frames':sum(s.get('selection_frames',0) for s in layout['shots']),'interaction_frames':sum(s.get('interaction_frames',0) for s in layout['shots']),'camera':cam['status'],'visual_qc':qc['status'],'video':{'name':name,'width':w,'height':h,'fps':24,'duration':40,'sha256':hashlib.sha256(src.read_bytes()).hexdigest()},'artistic_approval':'PENDING','production_delivery':False,'scope':'Silent native visual diagnostic; not a complete narrated production or throughput benchmark'}
(out/'stress-acceptance.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
