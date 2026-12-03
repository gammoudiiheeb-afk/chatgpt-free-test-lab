import hashlib,json,pathlib,shutil,subprocess,sys
p=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);aspect=sys.argv[3];src=p/'build/preview.mp4'
def run(*args):return subprocess.check_output([str(x) for x in args],text=True)
probe=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',src))
v=next(s for s in probe['streams'] if s['codec_type']=='video')
w,h=(1280,720) if aspect=='landscape' else (720,1280)
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames']))==(w,h,'24/1',432),v
assert abs(float(probe['format']['duration'])-18)<.06
subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(src),'-f','null','-'],check=True)
layout=json.loads((p/'out/layout_quality.json').read_text())
assert layout['status']=='PASS' and layout['expected_frames']==layout['observed_frames']==layout['valid_frames']==432,layout
pre=json.loads((out/'interaction-tests.json').read_text());assert pre['status']=='PASS' and pre['preflight_frames']==864
assert len(layout['shots'])==3
for s in layout['shots']:
    a=next(x for x in pre['scenes'] if x['id']==s['id'] and x['viewport']['width']==(1920 if aspect=='landscape' else 1080))
    assert s['status']=='PASS' and not s['issues'] and s['interaction_frames']==a['frames']
    assert s['interaction_phases']==a['phases']
    for key,field in [('grip','grips'),('seat','seats'),('mask','masks'),('moving','moving')]:
        assert s[f'interaction_{key}_frames']==a[field]
    assert s['interaction_max_grip_error']<=1e-5 and s['interaction_max_seat_error']<=1e-5
    receipts=s['interaction_receipts'];assert len(receipts)==a['frames']
    touched=False
    for e in receipts:
        assert e['actorDraws']==1 and not e['issues']
        if e['gripError'] is not None:touched=True
        if e['open'] is not None and e['open']>0:assert touched
        if e['moving']:assert e['open']==0 and e['support']=='seat' and e['masked']
        if e['crossing']:assert e['open']>=.999
cam=json.loads((p/'out/camera_quality.json').read_text());assert cam['status'] in ('PASS','REVIEW') and cam['required_shots']==3 and all(s['observed_frames']==s['planned_frames'] for s in cam['shots'])
gaps=json.loads((p/'out/missing_visual_assets.json').read_text());assert gaps['total_missing']==0
qc=json.loads((p/'out/visual_quality.json').read_text());assert qc['status'] in ('REVIEW','PARTIALLY_TESTED','PASS') and qc['planned_samples']>0 and qc['reviewed_samples']==qc['planned_samples']
name=f'advanced-asset-interaction-{aspect}.mp4';shutil.copyfile(src,out/name)
for n,t in enumerate((.8,1.75,2.55,3.6,4.8,5.45,6.8,7.8,9.2,11.95,12.7,13.4,14.6,15.4,16.7,17.6),1):
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(t),'-i',str(src),'-frames:v','1',str(out/f'frame-{n:02d}.png')],check=True)
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(src),'-vf',f'fps=1/1.5,scale={480 if aspect=="landscape" else 270}:-1,tile=4x3','-frames:v','1',str(out/'contact-sheet.png')],check=True)
for f in ('camera_quality.json','layout_quality.json','visual_quality.json','missing_visual_assets.json','version_guard.json'):shutil.copyfile(p/'out'/f,out/f)
report={'status':'PASS','source_commit':run('git','rev-parse','HEAD').strip(),'aspect':aspect,'video':{'name':name,'width':w,'height':h,'fps':24,'frames':432,'duration':18,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'audio':'intentionally silent'},'interaction_frames':sum(s['interaction_frames'] for s in layout['shots']),'grip_frames':sum(s['interaction_grip_frames'] for s in layout['shots']),'seat_frames':sum(s['interaction_seat_frames'] for s in layout['shots']),'masked_frames':sum(s['interaction_mask_frames'] for s in layout['shots']),'moving_frames':sum(s['interaction_moving_frames'] for s in layout['shots']),'camera_status':cam['status'],'visual_qc':qc['status'],'artistic_approval':'PENDING','production_delivery':False}
(out/'interaction-acceptance.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
