import hashlib,json,pathlib,shutil,subprocess,sys
p=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);aspect=sys.argv[3];src=p/'build/preview.mp4'
def run(*args):return subprocess.check_output([str(x) for x in args],text=True)
probe=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',src))
v=next(s for s in probe['streams'] if s['codec_type']=='video')
w,h=(1280,720) if aspect=='landscape' else (720,1280)
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames']))==(w,h,'24/1',288),v
assert abs(float(probe['format']['duration'])-12)<.06
subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(src),'-f','null','-'],check=True)
plan=json.loads((out/'asset-selection.json').read_text())
assert plan['status']=='PASS' and len(plan['shots'])==3
pre=json.loads((out/'selection-tests.json').read_text())
assert pre['status']=='PASS' and pre['preflight_frames']==576 and pre['altered_selection']=='van'
layout=json.loads((p/'out/layout_quality.json').read_text())
assert layout['status']=='PASS' and layout['expected_frames']==layout['observed_frames']==layout['valid_frames']==288,layout
for s in layout['shots']:
    source=next(x for x in plan['shots'] if x['id']==s['id'])
    expected=[{'slot':r['id'],'type':r['selected']['type'],'asset':r['selected']['id']} for r in source['requests']]
    assert s['status']=='PASS' and s['selection_frames']==96 and s['selection_count']==1 and s['selected_assets']==expected and not s['issues'],s
cam=json.loads((p/'out/camera_quality.json').read_text());assert cam['status'] in ('PASS','REVIEW') and cam['required_shots']==3 and all(s['observed_frames']==s['planned_frames'] for s in cam['shots'])
gaps=json.loads((p/'out/missing_visual_assets.json').read_text());assert gaps['total_missing']==0
qc=json.loads((p/'out/visual_quality.json').read_text());assert qc['status'] in ('REVIEW','PARTIALLY_TESTED','PASS') and qc['planned_samples']>0 and qc['reviewed_samples']==qc['planned_samples']
name=f'intelligent-asset-selection-{aspect}.mp4';shutil.copyfile(src,out/name)
for n,t in enumerate((1,3,5,7,9,11),1):
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(t),'-i',str(src),'-frames:v','1',str(out/f'frame-{n:02d}.png')],check=True)
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(src),'-vf',f'fps=1/2,scale={480 if aspect=="landscape" else 270}:-1,tile=3x2','-frames:v','1',str(out/'contact-sheet.png')],check=True)
for f in ('camera_quality.json','layout_quality.json','visual_quality.json','missing_visual_assets.json','version_guard.json'):shutil.copyfile(p/'out'/f,out/f)
report={'status':'PASS','source_commit':run('git','rev-parse','HEAD').strip(),'aspect':aspect,'frames':288,'selection_frames':sum(s['selection_frames'] for s in layout['shots']),'selected_asset_paints':sum(s['selection_frames']*len(s['selected_assets']) for s in layout['shots']),'inventory':plan['inventoryCount'],'video':{'name':name,'width':w,'height':h,'fps':24,'sha256':hashlib.sha256(src.read_bytes()).hexdigest()},'camera':cam['status'],'visual_qc':qc['status'],'artistic_approval':'PENDING','production_delivery':False}
(out/'selection-acceptance.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
