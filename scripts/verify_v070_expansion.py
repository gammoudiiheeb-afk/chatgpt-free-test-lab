import hashlib,json,pathlib,shutil,subprocess,sys
p=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);aspect=sys.argv[3];src=p/'build/preview.mp4'
def run(*args):return subprocess.check_output([str(x) for x in args],text=True)
def load(path):return json.loads(path.read_text())
probe=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',src))
v=next(s for s in probe['streams'] if s['codec_type']=='video')
w,h=(1280,720) if aspect=='landscape' else (720,1280)
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames']))==(w,h,'24/1',504),v
assert abs(float(probe['format']['duration'])-21)<.06
subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(src),'-f','null','-'],check=True)
plan=load(out/'asset-selection.json');pre=load(out/'expansion-tests.json')
assert plan['status']=='PASS' and len(plan['shots'])==7 and plan['inventoryCount']==57
assert pre['status']=='PASS' and pre['expanded_assets']==16 and pre['preflight_frames']==1008 and pre['native_paints']==2448
assert pre['attached_frames']==144
layout=load(p/'out/layout_quality.json')
assert layout['status']=='PASS' and layout['expected_frames']==layout['observed_frames']==layout['valid_frames']==504,layout
assets=set();paints=0
for s in layout['shots']:
    source=next(x for x in plan['shots'] if x['id']==s['id'])
    expected=[{'slot':r['id'],'type':r['selected']['type'],'asset':r['selected']['id']} for r in source['requests']]
    assert s['status']=='PASS' and s['selection_frames']==72 and s['selection_count']==1 and s['selected_assets']==expected and not s['issues'],s
    assets.update(x['asset'] for x in expected);paints+=72*len(expected)
assert len(assets)==16 and paints==1224
cam=load(p/'out/camera_quality.json')
assert cam['status'] in ('PASS','REVIEW') and cam['required_shots']==7 and all(s['observed_frames']==s['planned_frames'] for s in cam['shots'])
gaps=load(p/'out/missing_visual_assets.json');assert gaps['total_missing']==0
qc=load(p/'out/visual_quality.json');assert qc['status'] in ('REVIEW','PARTIALLY_TESTED','PASS') and qc['planned_samples']>0 and qc['reviewed_samples']==qc['planned_samples']
name=f'asset-library-expansion-{aspect}.mp4';shutil.copyfile(src,out/name)
for i in range(7):
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(i*3+1.5),'-i',str(src),'-frames:v','1',str(out/f'frame-{i+1:02d}.png')],check=True)
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(src),'-vf',f'fps=1/3,scale={480 if aspect=="landscape" else 270}:-1,tile=4x2','-frames:v','1',str(out/'contact-sheet.png')],check=True)
for f in ('camera_quality.json','layout_quality.json','visual_quality.json','missing_visual_assets.json','version_guard.json'):shutil.copyfile(p/'out'/f,out/f)
report={'status':'PASS','source_commit':run('git','rev-parse','HEAD').strip(),'aspect':aspect,'video':{'name':name,'width':w,'height':h,'fps':24,'frames':504,'duration':21,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'audio':'intentionally silent'},'expanded_assets':sorted(assets),'inventory':57,'selection_frames':504,'selected_asset_paints':paints,'attachment_preflight_frames':144,'camera':cam['status'],'visual_qc':qc['status'],'artistic_approval':'PENDING','production_delivery':False}
(out/'expansion-acceptance.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
