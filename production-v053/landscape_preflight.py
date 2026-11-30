"""Isolated synthetic regression of the pinned native landscape workflow."""
import hashlib, json, math, os, shutil, subprocess, sys, time, wave
from pathlib import Path

SOURCE=Path(__file__).resolve().parent
PRESET="landscape-motion-captions"
CAPTION_NAME="zz-motion-captions.js"
def require(v,msg):
    if not v: raise ValueError(msg)
def read(p): return json.loads(Path(p).read_text())
def write(p,v): Path(p).write_text(json.dumps(v,indent=2)+"\n")
def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def configure_landscape(p):
    p=Path(p); c=read(p/"config.json")
    c.update({"aspect":"16:9","resolution":"1080p","fps":30,
              "captions":False,"productionPresentation":PRESET,
              "bars":"none","fadeIn":0,"fadeOut":0})
    write(p/"config.json",c)
    shutil.copyfile(SOURCE/CAPTION_NAME,p/"scenes"/CAPTION_NAME)
def assert_landscape(p):
    p=Path(p); c=read(p/"config.json")
    require((c.get("aspect"),c.get("resolution"),c.get("fps"),c.get("productionPresentation"),c.get("captions"))==("16:9","1080p",30,PRESET,False),"Landscape format/presentation changed")
    require(sha(p/"scenes"/CAPTION_NAME)==sha(SOURCE/CAPTION_NAME),"Project motion-caption module changed")
    require(not any(x.name>CAPTION_NAME for x in (p/"scenes").iterdir()),"Caption wrapper must load last")
def synthetic_voice(p,seconds):
    import array
    rate=24000
    # Deliberately synthetic, no user narration. Repeat a low-amplitude tone.
    tone=array.array("h",(round(1400*math.sin(2*math.pi*440*i/rate)) for i in range(rate)))
    if sys.byteorder!="little": tone.byteswap()
    n=round(seconds*rate)
    with wave.open(str(p),"wb") as f:
        f.setparams((1,2,rate,0,"NONE","not compressed"))
        for _ in range(n//rate): f.writeframesraw(tone.tobytes())
        f.writeframesraw(tone.tobytes()[:2*(n%rate)])
def preflight():
    kit=Path(os.environ["STUDIO"]); out=Path(os.environ["RESULTS"]);out.mkdir(exist_ok=True)
    sys.path.insert(0,str(kit/"tools"))
    from production_safety import timeline, preflight as native_preflight, verify_media, audio_samples
    from production_manager import begin, submit, approve, status
    from version_guard import verify_installed
    def run(*a):
        print("TEST:",*[str(x) for x in a],flush=True)
        subprocess.run([str(x) for x in a],cwd=kit,check=True)
    def project(name,seconds):
        wav=out/(name+".wav");synthetic_voice(wav,seconds)
        p=kit/"projects"/name
        run(sys.executable,"tools/new_project.py","--name",name,"--voice",wav,"--aspect","16:9","--resolution","1080p","--fps","30","--lang","en","--cast","if-invers","--batch-size","6")
        configure_landscape(p);assert_landscape(p)
        c=read(p/"config.json")
        c.update({"music":{"enabled":False},"sfx":{"enabled":False}})
        write(p/"config.json",c)
        require(sha(wav)==sha(p/"input/voiceover.wav"),"Synthetic input bytes changed")
        require(begin(p)["id"]=="intake","Missing intake gate")
        return p
    def pass_test_gate(p):
        # Explicit approvals are solely for synthetic regression projects.
        require(p.name.startswith("synthetic-landscape-"),"Never auto-approve a real project")
        st=submit(p);require(st["status"]=="AWAITING_APPROVAL","Gate missing")
        approve(p,st["submission"]["token"])
    def story(p,shots,words,duration):
        write(p/"story/shots.json",{"title":"Synthetic landscape preflight","duration":duration,"shots":shots,"music":[]})
        write(p/"timeline/words.json",{"words":words})
        (p/"story/bible.md").write_text("Synthetic technical fixture; not a user production storyboard.\n")
        c=read(p/"config.json");require(abs(c["duration"]-duration)<.001,"Duration mismatch")
    def shot(i,a,b): return {"id":f"s{i:03d}","start":a,"end":b,"line":"Synthetic test","in":{"type":"cut"}}
    long=project("synthetic-landscape-long",122.28)
    pass_test_gate(long);begin(long)
    shots=[shot(i+1,round(i*122.28/31,3),round((i+1)*122.28/31,3)) for i in range(31)]
    story(long,shots,[{"word":"Synthetic","start":0.0,"end":0.3},{"word":"duration","start":0.3,"end":0.7}],122.28)
    state=native_preflight(long)
    require((state["width"],state["height"],state["fps"],state["frames"])==(1920,1080,30,3669),"Long-duration timeline mismatch")
    pass_test_gate(long)
    batches=[s for s in status(long)["stages"] if s["id"].startswith("batch-")]
    require(len(batches)==6 and sum(len(s["shots"]) for s in batches)==31 and max(len(s["shots"]) for s in batches)==6,"Batch plan mismatch")
    short=project("synthetic-landscape-motion",6)
    pass_test_gate(short);begin(short)
    demo=read(kit/"examples/recurring-cast/story/shots.json")
    words=[{"word":x,"start":i*.5,"end":i*.5+.45} for i,x in enumerate("Speed doubles every hour motion captions move right to left test now".split())]
    story(short,demo["shots"],words,6)
    shutil.copyfile(kit/"examples/recurring-cast/scenes/cast.js",short/"scenes/demo.js")
    pass_test_gate(short);begin(short)
    run("node","render.mjs","--project",short,"--stills","0.5,2.5,4.5","--scale","0.5")
    pass_test_gate(short);begin(short)
    run("node","render.mjs","--project",short,"--batch-preview","--workers","2")
    pass_test_gate(short);begin(short)
    run(sys.executable,"audio/mix.py","--project",short,"--audio-only")
    pass_test_gate(short);begin(short)
    run("node","render.mjs","--project",short,"--review-preview","--workers","2")
    pass_test_gate(short);begin(short)
    t=time.monotonic()
    run("node","render.mjs","--project",short,"--workers","2")
    render_seconds=time.monotonic()-t
    run(sys.executable,"audio/mix.py","--project",short)
    final=next(s for s in status(short)["stages"] if s["id"]=="final")
    require(final["status"]=="DELIVERED","Native final delivery failed")
    media=short/final["delivery"]["path"]
    state6=native_preflight(short);verify_media(media,state6,audio=True)
    require(sha(media)==final["delivery"]["sha256"],"Delivery hash mismatch")
    shutil.copyfile(media,out/"landscape-motion-caption-smoke.mp4")
    shutil.copyfile(short/"build/review_preview.mp4",out/"landscape-review-smoke.mp4")
    # Three-part assembly test: video concatenation and one audio encode from
    # the approved PCM mix rather than concatenating separate AAC streams.
    video=short/"build/video_silent.mp4"; mix=short/"build/mix.wav"
    def concat_list(path,src):
        path.write_text(("file '"+str(src)+"'\n")*3)
    vl=out/"video-list.txt";al=out/"audio-list.txt";concat_list(vl,video);concat_list(al,mix)
    joined=out/"synthetic-assembly.mp4"
    run("ffmpeg","-nostdin","-y","-v","error","-f","concat","-safe","0","-i",vl,"-f","concat","-safe","0","-i",al,"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","192k","-movflags","+faststart",joined)
    assembly={**state6,"frames":540,"encoded_duration":18.0,"mix_samples":18*48000,"voice":{"samples":18*48000}}
    verify_media(joined,assembly,audio=True)
    # Native audio must span the entire 122.28s test fixture; no production audio used.
    require(state["voice"]["samples"]==round(122.28*48000),"Long voice coverage mismatch")
    guard=verify_installed(kit)
    require(guard["status"]=="PASS","Version Guard after tests failed")
    cgroup=Path("/sys/fs/cgroup/memory.peak")
    write(out/"landscape-preflight.json",{"status":"PASS","synthetic_only":True,"native_full_render":{"width":1920,"height":1080,"fps":30,"frames":180,"seconds":6,"elapsed_seconds":render_seconds},"long_timeline":{"duration":122.28,"frames":3669,"shots":31,"batches":len(batches),"max_batch_shots":6,"voice_samples":state["voice"]["samples"]},"assembly":{"frames":540,"seconds":18,"av_verified":True},"memory_cgroup_peak_bytes":int(cgroup.read_text()) if cgroup.exists() else None,"estimated_part1_render_seconds":render_seconds*3669/180,"limitations":["6s real native render, 122.28s timeline and batch plan only; full-duration render speed is an extrapolation, not guaranteed","Synthetic visual and audio test only; actual scene complexity and caption review require real production approval."]})
    vl.unlink();al.unlink()
