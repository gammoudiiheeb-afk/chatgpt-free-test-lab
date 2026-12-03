"""M003 read-only history comparison: instrument detached scratch worktrees only."""
import hashlib,json,os,pathlib,shutil,subprocess,sys
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def instrument(kit):
    kit=pathlib.Path(kit);render=kit/'render.mjs';manifest=kit/'release-manifest.json';m=json.loads(manifest.read_text())
    original=digest(render);assert m['files']['render.mjs']==original
    s=render.read_text()
    anchor='const img=await shot(page,f,true);done++;'
    assert s.count(anchor)==1
    s=s.replace(anchor,anchor+"\n          fs.writeFileSync(path.join(process.env.AITRENDS_RAW_CAPTURE_DIR,String(f).padStart(4,'0')+'.png'),img);")
    render.write_text(s);m['files']['render.mjs']=digest(render);manifest.write_text(json.dumps(m,indent=2)+'\n')
    print(json.dumps({'original_renderer':original,'scratch_renderer':digest(render),'instrumentation':'save the exact PNG buffer sent to FFmpeg; no other rendering changes'}))
def hashes(args):
    r=subprocess.check_output(['ffmpeg','-nostdin','-v','error',*args,'-f','framemd5','-'],text=True)
    return [l.split(',')[-1].strip() for l in r.splitlines() if l and not l.startswith('#')]
def compare(root,out):
    root=pathlib.Path(root);out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True)
    variants=['accepted','m004'];raw={};enc={};byte={};video={}
    for v in variants:
        p=root/v;png=p/'raw';mp4=p/'video.mp4'
        assert len(list(png.glob('*.png')))==288
        raw[v]=hashes(['-framerate','24','-i',str(png/'%04d.png'),'-pix_fmt','rgb24'])
        enc[v]=hashes(['-i',str(mp4),'-pix_fmt','yuv420p'])
        byte[v]=[digest(png/f'{i:04d}.png') for i in range(288)]
        video[v]=digest(mp4)
        assert len(raw[v])==len(enc[v])==288
        shutil.copyfile(mp4,out/f'{v}-controlled.mp4')
    def diff(a):return [i for i,(x,y) in enumerate(zip(a['accepted'],a['m004'])) if x!=y]
    rawdiff=diff(raw);encdiff=diff(enc);bytediff=diff(byte)
    chosen=sorted(set([0,13,72,143,144,215,287]+rawdiff[:3]+encdiff[:3]))
    for i in chosen:
        for v in variants:shutil.copyfile(root/v/'raw'/f'{i:04d}.png',out/f'{v}-raw-{i:04d}.png')
    report={'status':'COMPLETE','accepted_source':'0225b46491c0766aa3e073c34890234a5195e330','m004_source':'a7777e9bd4d47b320836f2678a5aaac126551103','frames':288,'raw_pixel_equal':288-len(rawdiff),'raw_png_byte_equal':288-len(bytediff),'encoded_pixel_equal':288-len(encdiff),'raw_difference_frames':rawdiff,'encoded_difference_frames':encdiff,'raw_png_difference_frames':bytediff,'controlled_video_sha256':video,'raw_pixel_hashes':raw,'encoded_pixel_hashes':enc,'sampled_frames':chosen,'conclusion':('RAW_RENDER_DIFFERENCE_REPRODUCED' if rawdiff else 'ENCODER_DIFFERENCE_REPRODUCED' if encdiff else 'HISTORICAL_DIFFERENCE_NOT_REPRODUCED'),'limitation':'Historical pre-encoder PNGs are unavailable. Matched-run results characterize the reproduced environment, not the original historical runner state.'}
    (out/'comparison.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k not in ('raw_pixel_hashes','encoded_pixel_hashes')},indent=2))
if __name__=='__main__':
    if sys.argv[1]=='instrument':instrument(sys.argv[2])
    elif sys.argv[1]=='compare':compare(sys.argv[2],sys.argv[3])
    else:raise ValueError(sys.argv[1])
