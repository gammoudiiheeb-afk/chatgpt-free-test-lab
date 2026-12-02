"""Check the native composition preview artifact and observed per-frame geometry."""
import hashlib,json,pathlib,shutil,subprocess,sys
p=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2]); aspect=sys.argv[3]
src=p/'build/preview.mp4'
assert src.is_file() and src.stat().st_size>100000
def run(*args):return subprocess.check_output([str(x) for x in args],text=True)
probe=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',src))
v=next(s for s in probe['streams'] if s['codec_type']=='video')
w,h=(1280,720) if aspect=='landscape' else (720,1280)
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames']))==(w,h,'24/1',288),v
assert abs(float(probe['format']['duration'])-12)<.06
subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(src),'-f','null','-'],check=True)
layout=json.loads((p/'out/layout_quality.json').read_text())
assert layout['status']=='PASS' and layout['expected_frames']==layout['observed_frames']==layout['valid_frames']==288,layout
assert len(layout['shots'])==3 and all(s['status']=='PASS' and s['composition_frames']==96 and s['composition_plan_count']==1 and not s['issues'] for s in layout['shots']),layout
camera=json.loads((p/'out/camera_quality.json').read_text())
assert camera['status'] in ('PASS','REVIEW') and camera['required_shots']==3 and all(s['observed_frames']==s['planned_frames'] for s in camera['shots']),camera
gaps=json.loads((p/'out/missing_visual_assets.json').read_text());assert gaps['total_missing']==0,gaps
quality=json.loads((p/'out/visual_quality.json').read_text());assert quality['status'] in ('REVIEW','PARTIALLY_TESTED','PASS') and quality['planned_samples']>0 and quality['reviewed_samples']==quality['planned_samples'],quality
preflight=json.loads((out/'composition-tests.json').read_text());assert preflight['status']=='PASS' and preflight['preflight_frames']==576
for s in layout['shots']:
    expected=next(i for i in preflight['scenes'] if i['id']==s['id'])['variants'][0 if aspect=='landscape' else 1]['choices']
    assert s['composition_choices']==expected,(s['id'],s['composition_choices'],expected)
name=f'adaptive-composition-{aspect}.mp4'
shutil.copyfile(src,out/name)
for n,t in enumerate((1,3,5,7,9,11),1):
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(t),'-i',str(src),'-frames:v','1',str(out/f'frame-{n:02d}.png')],check=True)
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(src),'-vf',f'fps=1/2,scale={480 if aspect=="landscape" else 270}:-1,tile=3x2','-frames:v','1',str(out/'contact-sheet.png')],check=True)
for name2 in ('camera_quality.json','layout_quality.json','visual_quality.json','missing_visual_assets.json','version_guard.json'):shutil.copyfile(p/'out'/name2,out/name2)
report={'status':'PASS','source_commit':run('git','rev-parse','HEAD').strip(),'aspect':aspect,'video':{'name':name,'width':w,'height':h,'fps':24,'frames':288,'duration':12,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'audio':'intentionally silent'},'composition_frames':sum(s['composition_frames'] for s in layout['shots']),'layout_valid_frames':layout['valid_frames'],'camera_status':camera['status'],'visual_qc':quality['status'],'artistic_approval':'PENDING','production_delivery':False}
(out/'composition-acceptance.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
