"""Independently check the native diagnostic video and preserve actual evidence."""
import hashlib,json,pathlib,shutil,subprocess,sys
p=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
src=p/'build/preview.mp4'
assert src.is_file() and src.stat().st_size>100000
def run(*args):
    return subprocess.check_output([str(x) for x in args],text=True)
probe=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',src))
v=next(s for s in probe['streams'] if s['codec_type']=='video')
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames']))==(1280,720,'24/1',432),v
assert abs(float(probe['format']['duration'])-18)<.06
subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(src),'-f','null','-'],check=True)
camera=json.loads((p/'out/camera_quality.json').read_text())
assert camera['status'] in ('PASS','REVIEW'),camera
assert camera['required_shots']==5 and all(s['observed_frames']==s['planned_frames'] for s in camera['shots']),camera
layout=json.loads((p/'out/layout_quality.json').read_text())
assert layout['status']=='PASS' and layout['expected_frames']==layout['observed_frames']==layout['valid_frames']==432,layout
assert len(layout['shots'])==5 and all(s['status']=='PASS' and not s['issues'] for s in layout['shots']),layout
assert layout['checked_pairs']>0
preflight=json.loads((out/'layout-tests.json').read_text())
assert preflight['status']=='PASS' and preflight['preflight_frames']==432
assert 'SAME_PLANE_SPACING' in preflight['regression_reproduced'] and 'PROTECTED_SUBJECT_OCCLUSION' in preflight['regression_reproduced']
gaps=json.loads((p/'out/missing_visual_assets.json').read_text())
assert gaps['total_missing']==0,gaps
quality=json.loads((p/'out/visual_quality.json').read_text())
assert quality['status'] in ('REVIEW','PARTIALLY_TESTED','PASS') and quality['planned_samples']>0 and quality['reviewed_samples']==quality['planned_samples'],quality
out.mkdir(parents=True,exist_ok=True)
shutil.copyfile(src,out/'city-to-sky-preview.mp4')
for n,t in enumerate((1.5,5.7,8.8,12.7,14.7,16.7),1):
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(t),'-i',str(src),'-frames:v','1',str(out/f'frame-{n:02d}.png')],check=True)
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(src),'-vf','fps=1/2,scale=480:-1,tile=3x3','-frames:v','1',str(out/'contact-sheet.png')],check=True)
for name in ('camera_quality.json','visual_quality.json','missing_visual_assets.json','version_guard.json','layout_quality.json'):
    shutil.copyfile(p/'out'/name,out/name)
report={'status':'PASS','source_commit':run('git','rev-parse','HEAD').strip(),'video':{'name':src.name,'width':1280,'height':720,'fps':24,'frames':432,'duration':18,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'audio':'intentionally silent'},'layout_status':layout['status'],'layout_valid_frames':layout['valid_frames'],'layout_checked_pairs':layout['checked_pairs'],'camera_status':camera['status'],'camera_observed_frames':camera['observed_frames'],'declared_visual_gaps':gaps['total_missing'],'visual_qc':quality['status'],'artistic_approval':'PENDING','production_delivery':False}
(out/'preview-acceptance.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
