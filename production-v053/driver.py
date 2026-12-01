"""Branch-only orchestration for verified aiTrends v0.5.3. Never edits the engine."""
import hashlib, json, os, re, shutil, stat, subprocess, sys, urllib.request, zipfile
from pathlib import Path, PurePosixPath

BASE = "bd5c0d6f2166ad409dc9526c3788904eaf79fab1"
RELEASE_RUN = 45692786871
RELEASE_ARTIFACT = 15058679475
RELEASE_DIGEST = "adfb55339f06c36d0fabbc2120dcb1a2dc6c42694dada7cd3248b90dec2d9082"
PLUGIN_DIGEST = "26677e5720294603bd3c0e729da86054a6127e9efc19ecac5d40bd0dfa1d1951"
REPO = "gammoudiiheeb-afk/chatgpt-free-test-lab"
BRANCH = "aitrends/speed-landscape-v053"
ACTIONS = {"landscape-preflight","smoke","intake","status","transcribe","review","approve","reject","final"}
HEX = re.compile(r"[a-f0-9]{64}")
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,63}")
MAX_ARCHIVE = 1024*1024*1024

def require(ok, message):
    if not ok: raise ValueError(message)

def read(path): return json.loads(Path(path).read_text(encoding="utf-8"))
def write(path, value): Path(path).write_text(json.dumps(value, indent=2)+"\n", encoding="utf-8")
def digest(path):
    with Path(path).open("rb") as f: return hashlib.file_digest(f,"sha256").hexdigest()

def source(s, *, artifact_only=False):
    require(isinstance(s,dict) and s.get("kind") in ({"artifact"} if artifact_only else {"artifact","secret","draft"}), "Invalid private input source")
    require(isinstance(s.get("sha256"),str) and HEX.fullmatch(s["sha256"]), "Expected SHA-256 is required")
    if s["kind"]=="artifact":
        require(type(s.get("id")) is int and s["id"]>0, "Invalid artifact ID")
    if s["kind"]=="draft":
        for key in ("release_id","asset_id"):
            require(type(s.get(key)) is int and s[key]>0,"Invalid draft release or asset ID")

def request(path):
    r=read(path)
    require(isinstance(r,dict) and r.get("action") in ACTIONS,"Invalid action")
    a=r["action"]
    if a in {"smoke","landscape-preflight"}:
        require(set(r)=={"action"},"Smoke/preflight must not reference private input")
        return r
    require(isinstance(r.get("slug"),str) and SLUG.fullmatch(r["slug"]),"Invalid project slug")
    if a=="intake":
        source(r.get("input"))
        require(isinstance(r.get("title"),str) and 0<len(r["title"])<=200,"Invalid title")
        require(r.get("presentation")=="landscape-motion-captions","This isolated production branch requires the landscape preset")
        require(r.get("input",{}).get("kind")=="draft","Narration must arrive through an unpublished draft ZIP")
        if "expected_voice_sha256" in r: require(isinstance(r["expected_voice_sha256"],str) and HEX.fullmatch(r["expected_voice_sha256"]),"Invalid expected voice hash")
    else:
        source(r.get("project"),artifact_only=True)
        require(isinstance(r.get("voice_sha256"),str) and HEX.fullmatch(r["voice_sha256"]),"Missing original WAV hash")
        if a!="status":
            require(isinstance(r.get("expected_stage"),str) and re.fullmatch(r"intake|storyboard|style|batch-[0-9]{3,}|sound|preview|final",r["expected_stage"]),"Expected stage required")
        if a in {"approve","reject"}:
            require(isinstance(r.get("review_id"),str) and bool(r["review_id"]),"Exact review ID required")
            require(r.get("decision")==("explicit-user-approval" if a=="approve" else "explicit-user-rejection"),"Explicit decision required")
        if a=="reject": require(isinstance(r.get("reason"),str) and r["reason"].strip(),"Reason required")
        if a=="final": require(r["expected_stage"]=="final","Final stage required")
        if a=="transcribe": require(r["expected_stage"]=="storyboard","Storyboard stage required")
        if "overlay" in r:
            require(a=="review" and r["expected_stage"] not in {"intake","preview","final"},"Source overlay only for editable review stages")
            source(r["overlay"])
    if "prior_rejection" in r:
        q=r["prior_rejection"]
        require(a=="review" and r["slug"]=="speed-doubles-part1" and r["expected_stage"]=="batch-001" and r.get("authoring_plan")=="speed-doubles-part1-batch-001-v2","Unexpected rejection transaction")
        require(isinstance(q,dict) and q.get("decision")=="explicit-user-rejection" and isinstance(q.get("reason"),str) and q["reason"].strip() and isinstance(q.get("review_id"),str) and q["review_id"],"Exact user rejection required")
        source(q.get("project"),artifact_only=True)
        require(q["project"]["id"]!=r["project"]["id"],"Rejection must be a distinct review checkpoint")
    return r

def draft_source(r):
    s=r.get("input") if r["action"]=="intake" else r.get("overlay")
    return s if isinstance(s,dict) and s.get("kind")=="draft" else None

def stage_draft(r):
    s=draft_source(r)
    require(s is not None,"No draft input requested")
    repo=gh_json(f"repos/{REPO}")
    require(repo.get("id")==1464253557 and repo.get("private") is True,"Draft staging requires the exact private repository")
    rel=gh_json(f"repos/{REPO}/releases/{s['release_id']}")
    require(rel.get("id")==s["release_id"] and rel.get("draft") is True,"Only unpublished draft releases are accepted")
    matches=[a for a in rel.get("assets",[]) if a.get("id")==s["asset_id"]]
    require(len(matches)==1,"Asset not in requested draft release")
    a=matches[0]
    require(a.get("state")=="uploaded" and a.get("name","").lower().endswith(".zip"),"Expected uploaded ZIP asset")
    require(type(a.get("size")) is int and 0<a["size"]<=MAX_ARCHIVE,"Invalid draft asset size")
    if a.get("digest") is not None:
        require(a["digest"]=="sha256:"+s["sha256"],"Draft asset metadata SHA-256 mismatch")
    out=Path(os.environ["RUNNER_TEMP"])/"staged-draft"/"payload.zip"
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open("wb") as f:
        subprocess.run(["gh","api","-H","Accept: application/octet-stream",f"repos/{REPO}/releases/assets/{s['asset_id']}"],stdout=f,check=True)
    require(out.stat().st_size==a["size"] and digest(out)==s["sha256"],"Draft asset bytes or SHA-256 mismatch")
    require(zipfile.is_zipfile(out),"Draft asset is not a ZIP")
    # No release publishing, mutation, token export or media in git.
    print("Private draft asset verified: PASS")

def envpaths():
    temp=Path(os.environ["RUNNER_TEMP"])
    return temp, Path(os.environ["STUDIO"]), Path(os.environ["RESULTS"])

def unpack(src,dst,allowed=None):
    dst=Path(dst); dst.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(src) as z:
        seen=set(); total=0
        for i in z.infolist():
            raw=i.filename; p=PurePosixPath(raw)
            require(not p.is_absolute() and "\\" not in raw and ":" not in raw and ".." not in p.parts and p.parts,"Unsafe ZIP member")
            name=p.as_posix()
            require(name not in seen,"Duplicate ZIP path")
            seen.add(name)
            require(stat.S_IFMT(i.external_attr>>16) in (0,stat.S_IFREG,stat.S_IFDIR),"Non-regular ZIP entry")
            total+=i.file_size
            require(total<=MAX_ARCHIVE,"ZIP exceeds extraction limit")
            if allowed is not None: require(allowed(p,i.is_dir()),"Unexpected ZIP path")
            target=dst.joinpath(*p.parts)
            require(target.resolve().is_relative_to(dst.resolve()),"ZIP path escapes destination")
            if i.is_dir(): target.mkdir(parents=True,exist_ok=True)
            else:
                target.parent.mkdir(parents=True,exist_ok=True)
                with z.open(i) as f,target.open("wb") as out: shutil.copyfileobj(f,out)

def gh_json(endpoint):
    return json.loads(subprocess.check_output(["gh","api",endpoint]))

def gh_download(endpoint,dst):
    with Path(dst).open("wb") as out:
        subprocess.run(["gh","api",endpoint],stdout=out,check=True)
    require(Path(dst).stat().st_size<=MAX_ARCHIVE,"Download too large")

def download_artifact(s,dst,checkpoint=False):
    aid=s["id"]
    meta=gh_json(f"repos/{REPO}/actions/artifacts/{aid}")
    require(meta.get("id")==aid and not meta.get("expired"),"Artifact unavailable or expired")
    if checkpoint:
        run=meta.get("workflow_run") or {}
        require(run.get("head_branch")==BRANCH and run.get("repository_id")==1464253557,"Checkpoint is not from production branch")
        details=gh_json(f"repos/{REPO}/actions/runs/{run['id']}")
        require(details.get("path")==".github/workflows/aitrends-production-v053.yml" and details.get("conclusion")=="success","Checkpoint must be from a successful production run")
        require(meta.get("name","").startswith(f"aitrends-production-{run['id']}-"),"Unexpected checkpoint artifact")
    expected=s["sha256"]
    recorded=meta.get("digest")
    require(recorded=="sha256:"+expected,"GitHub artifact digest mismatch")
    gh_download(f"repos/{REPO}/actions/artifacts/{aid}/zip",dst)
    require(digest(dst)==expected,"Downloaded artifact SHA-256 mismatch")

def download(s,dst,secret,checkpoint=False):
    if s["kind"]=="artifact": return download_artifact(s,dst,checkpoint)
    if s["kind"]=="draft":
        require(not checkpoint,"Draft cannot serve as a production checkpoint")
        dest=Path(dst)
        arc=dest.with_name(dest.stem+"-draft-stage.zip")
        root=dest.with_name(dest.stem+"-draft-stage")
        download_artifact({"kind":"artifact","id":int(os.environ["DRAFT_ID"]),"sha256":os.environ["DRAFT_DIGEST"].removeprefix("sha256:")},arc)
        unpack(arc,root,lambda p,is_dir: p.as_posix()=="payload.zip" and not is_dir)
        require(digest(root/"payload.zip")==s["sha256"],"Staged draft payload hash mismatch")
        shutil.move(str(root/"payload.zip"),dest)
        return
    url=os.environ.get(secret,"")
    require(url.startswith("https://"),f"Missing HTTPS URL in private Actions secret {secret}")
    try:
        with urllib.request.urlopen(url,timeout=60) as f, Path(dst).open("wb") as out:
            require(f.geturl().startswith("https://"),"Non-HTTPS redirect")
            total=0
            while chunk:=f.read(1024*1024):
                total+=len(chunk); require(total<=MAX_ARCHIVE,"Download too large")
                out.write(chunk)
    except Exception:
        raise ValueError("Private HTTPS download failed (URL intentionally hidden)") from None
    require(digest(dst)==s["sha256"],"Private input SHA-256 mismatch")

def release():
    temp,kit,results=envpaths()
    require(os.environ.get("GITHUB_REPOSITORY")==REPO,"Wrong repository")
    meta=gh_json(f"repos/{REPO}/actions/runs/{RELEASE_RUN}")
    require(meta.get("head_sha")==BASE and meta.get("head_branch")=="aitrends/release-v053" and meta.get("conclusion")=="success","Release run provenance mismatch")
    arc=temp/"pinned-release.zip"
    download_artifact({"kind":"artifact","id":RELEASE_ARTIFACT,"sha256":RELEASE_DIGEST},arc)
    unpack(arc,temp/"release")
    root=temp/"release"
    require((root/"SOURCE_COMMIT.txt").read_text().strip()==BASE,"Artifact source commit mismatch")
    plugin=root/"aitrends-2d-studio-v0.5.3.plugin"
    require(digest(plugin)==PLUGIN_DIGEST,"Plugin archive SHA-256 mismatch")
    unpack(plugin,temp/"verified-plugin")
    for p in (temp/"verified-plugin/.claude-plugin/plugin.json",kit/"package.json",kit/"package-lock.json",kit/"release-manifest.json"):
        require(read(p).get("version")=="0.5.3","Plugin version mismatch")
    write(results/"provenance.json",{"version":"0.5.3","source_commit":BASE,"release_run":RELEASE_RUN,"release_artifact":RELEASE_ARTIFACT,"release_sha256":RELEASE_DIGEST,"plugin_sha256":PLUGIN_DIGEST,"production_commit":os.environ["GITHUB_SHA"]})
    print("Pinned release artifact and versions: PASS")

def fetch(r):
    temp,kit,results=envpaths()
    a=r["action"]
    if a=="smoke":
        download_artifact({"kind":"artifact","id":int(os.environ["SYNTHETIC_ID"]),"sha256":os.environ["SYNTHETIC_DIGEST"].removeprefix("sha256:")},temp/"input.zip")
    elif a=="intake":
        download(r["input"],temp/"input.zip","AITRENDS_INPUT_URL")
    else:
        download(r["project"],temp/"checkpoint.zip","AITRENDS_INPUT_URL",checkpoint=True)
        if "overlay" in r: download(r["overlay"],temp/"overlay.zip","AITRENDS_OVERLAY_URL")
        if "prior_rejection" in r: download(r["prior_rejection"]["project"],temp/"prior-review.zip","AITRENDS_INPUT_URL",checkpoint=True)
    print("Private transfer and SHA-256: PASS")

def execute(r):
    temp,kit,results=envpaths()
    results.mkdir(parents=True,exist_ok=True)
    log=results/"native.log"
    a=r["action"]; slug=r.get("slug","synthetic-smoke")
    p=kit/"projects"/slug
    def run(*args, json_output=False):
        cp=subprocess.run([str(x) for x in args],cwd=kit,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
        with log.open("a",encoding="utf-8") as f: f.write(cp.stdout+"\n")
        require(cp.returncode==0,f"Native command failed ({args[0]} {args[1] if len(args)>1 else ''}); see private native.log")
        return json.loads(cp.stdout) if json_output else None
    def pm(action,*args):
        return run(sys.executable,"tools/production_manager.py",action,"--project",p,*args,json_output=True)
    def native(*args): run("node","render.mjs","--project",p,*args)
    run(sys.executable,"tools/version_guard.py","check")
    run("node","tools/version_guard.mjs")
    if a in {"smoke","intake"}:
        inputdir=temp/"intake"
        unpack(temp/"input.zip",inputdir)
        if (inputdir/"input.zip").is_file():
            unpack(inputdir/"input.zip",temp/"nested-intake"); inputdir=temp/"nested-intake"
        voice=inputdir/"voiceover.wav"
        require(voice.is_file(),"Expected voiceover.wav at input archive root")
        require(set(x.name for x in inputdir.iterdir())<={"voiceover.wav","script.txt"},"Unexpected intake contents")
        voice_hash=digest(voice)
        if "expected_voice_sha256" in r: require(voice_hash==r["expected_voice_sha256"],"Input WAV differs from original narration")
        landscape = r.get("presentation")=="landscape-motion-captions"
        args=[sys.executable,"tools/new_project.py","--name",slug,"--voice",voice,"--title",r.get("title","Synthetic transport smoke"),"--aspect","16:9" if landscape else "9:16","--resolution","1080p","--fps","30","--lang","en","--cast","if-invers","--batch-size","6" if landscape else "8"]
        if not landscape: args += ["--captions"]
        if (inputdir/"script.txt").is_file(): args += ["--script",inputdir/"script.txt"]
        run(*args)
        require(digest(p/"input/voiceover.wav")==voice_hash,"Narration copy changed")
        if landscape:
            from landscape_preflight import configure_landscape, assert_landscape
            configure_landscape(p)
            assert_landscape(p)
        require(pm("status")["active"]["id"]=="intake","Unexpected initial stage")
        pm("begin"); pm("submit")
        require(pm("status")["active"]["status"]=="AWAITING_APPROVAL","Intake review gate not enforced")
        if a=="smoke":
            demo=kit/"examples/recurring-cast-portrait"
            run("node","render.mjs","--project",demo,"--from","0","--to","6","--workers","2")
            movie=demo/"build/video_silent.mp4"
            if not movie.is_file(): movie=demo/"build/preview.mp4"
            run("ffmpeg","-nostdin","-v","error","-xerror","-i",movie,"-f","null","-")
            probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-select_streams","v:0","-show_entries","stream=width,height,nb_frames","-of","json",movie]))
            v=probe["streams"][0]
            require((v["width"],v["height"],int(v["nb_frames"]))==(720,1280,144),"Unexpected native demo format")
            shutil.copyfile(movie,results/"native-smoke-demo.mp4")
            write(results/"smoke.json",{"status":"PASS","input":"synthetic only","intake":"AWAITING_APPROVAL","native_example":"720x1280 144 frames decoded","production_final":"NOT_TESTED","visual_approval":"NOT_TESTED"})
    else:
        rejected_prior=None
        if "prior_rejection" in r:
            q=r["prior_rejection"]
            previous=temp/"prior-review"
            unpack(temp/"prior-review.zip",previous)
            require(not p.exists(),"Unexpected existing project")
            unpack(previous/"project.zip",p)
            require(digest(p/"input/voiceover.wav")==r["voice_sha256"],"Prior review narration mismatch")
            from landscape_preflight import assert_landscape
            assert_landscape(p)
            rejected_prior=pm("status")
            active=rejected_prior["active"]
            require(active["id"]==r["expected_stage"] and active["status"]=="AWAITING_APPROVAL" and active["review"]["id"]==q["review_id"],"Prior review changed or stale")
            pm("reject","--reason",q["reason"])
            rejected=pm("status")
            require(rejected["active"]["id"]==r["expected_stage"] and rejected["active"]["status"]=="CHANGES_REQUESTED","Native rejection failed")
            shutil.copyfile(p/"production/state.json",results/"rejected-native-state.json")
            write(results/"rejection-receipt.json",{"review_id":q["review_id"],"old_checkpoint":q["project"]["id"],"resume_checkpoint":r["project"]["id"],"decision":"explicit-user-rejection","native_status":"CHANGES_REQUESTED","reason":q["reason"]})
            shutil.rmtree(p)
        checkpoint=temp/"checkpoint"
        unpack(temp/"checkpoint.zip",checkpoint)
        require((checkpoint/"project.zip").is_file(),"Checkpoint missing project.zip")
        unpack(checkpoint/"project.zip",p)
        voice_hash=r["voice_sha256"]
        require(digest(p/"input/voiceover.wav")==voice_hash,"Original WAV hash mismatch")
        from landscape_preflight import assert_landscape
        assert_landscape(p)
        state=pm("status"); st=state["active"]
        if rejected_prior is not None:
            approved=lambda s:[x for x in s["stages"] if x["id"] in ("intake","storyboard","style")]
            require(len(approved(state))==3 and all(x["status"]=="APPROVED" for x in approved(state)) and approved(state)==approved(rejected_prior),"Earlier approvals differ")
            require(st["id"]=="batch-001" and st["status"]=="NOT_STARTED","Expected style-approved checkpoint")
        if a!="status":
            require(st is not None and st["id"]==r["expected_stage"],"Unexpected active stage")
        if a in {"approve","reject"}:
            require(st["status"]=="AWAITING_APPROVAL" and st["review"]["id"]==r["review_id"],"Review changed or stale")
            if a=="approve": pm("approve","--token",st["submission"]["token"])
            else: pm("reject","--reason",r["reason"])
        elif a in {"review","transcribe","final"}:
            pm("begin")
            if "overlay" in r:
                roots={"story","timeline","scenes","audio","style"}
                unpack(temp/"overlay.zip",p,lambda path,is_dir: path.parts[0] in roots or (path.as_posix()=="config.json" and not is_dir))
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                assert_landscape(p)
            stage=r["expected_stage"]
            if a=="review" and stage=="sound" and r.get("authoring_plan"):
                sound_plans={"infinite-stamina":"infinite-stamina-sound-v1","infinite-iq":"infinite-iq-sound-v1"}
                require(slug in sound_plans and r["authoring_plan"]==sound_plans[slug],"Unknown sound plan")
                plan=read(Path(__file__).parent/"plans"/(sound_plans[slug]+".json"))
                cfg=read(p/"config.json")
                story=read(p/"story/shots.json")
                require(plan["slug"]==slug and plan["duration"]==cfg["duration"]==story["duration"],"Sound plan duration mismatch")
                require(set(plan["shots"])=={x["id"] for x in story["shots"]},"Sound plan shot coverage mismatch")
                for shot in story["shots"]:
                    q=plan["shots"][shot["id"]]
                    require(q["start"]==shot["start"] and q["end"]==shot["end"],"Sound plan shot bounds mismatch")
                    require(all(0<=c["at"]<shot["end"]-shot["start"] for c in q["sfx"]),"Sound cue outside shot")
                    shot["sfx"]=[{**c,"shot":shot["id"]} for c in q["sfx"]]
                    if "amb" in q: shot["amb"]=q["amb"]
                    else: shot.pop("amb",None)
                story["music"]=plan["music"]
                cfg.update(plan["config"])
                write(p/"story/shots.json",story)
                write(p/"config.json",cfg)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                manager=pm("status")
                require(manager["active"]["id"]=="sound" and all(x["status"]=="APPROVED" for x in manager["stages"] if x["id"] in ("intake","storyboard","style","batch-001","batch-002","batch-003")),"Earlier approval was invalidated")
            if a=="review" and stage=="batch-003" and r.get("authoring_plan"):
                require(slug=="infinite-stamina" and r["authoring_plan"]=="infinite-stamina-batch-003-v1","Unknown batch 003 plan")
                rel="scenes/batches/batch-003/motion.js"
                root=Path(__file__).parent/"plans/infinite-stamina-batch-003-v1"
                dst=p/rel
                dst.parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(root/rel,dst)
                run("node","--check",dst)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                manager=pm("status")
                require(manager["active"]["id"]=="batch-003" and all(next(x for x in manager["stages"] if x["id"]==b)["status"]=="APPROVED" for b in ("batch-001","batch-002")),"Earlier approval was invalidated")
            if a=="review" and stage=="batch-002" and r.get("authoring_plan")=="infinite-iq-batch-002-v1":
                require(slug=="infinite-iq","Unknown batch 002 project")
                rel="scenes/batches/batch-002/style-samples.js"
                root=Path(__file__).parent/"plans/infinite-iq-batch-002-v1"
                shutil.copyfile(root/rel,p/rel)
                run("node","--check",p/rel)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                manager=pm("status")
                require(manager["active"]["id"]=="batch-002" and all(x["status"]=="APPROVED" for x in manager["stages"] if x["id"] in ("intake","storyboard","style","batch-001")),"Earlier approval was invalidated")
            elif a=="review" and stage=="batch-002" and r.get("authoring_plan"):
                require(slug=="infinite-stamina" and r["authoring_plan"]=="infinite-stamina-batch-002-v1","Unknown batch 002 plan")
                rel="scenes/batches/batch-002/style-samples.js"
                root=Path(__file__).parent/"plans/infinite-stamina-batch-002-v1"
                shutil.copyfile(root/rel,p/rel)
                run("node","--check",p/rel)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                manager=pm("status")
                require(manager["active"]["id"]=="batch-002" and next(x for x in manager["stages"] if x["id"]=="batch-001")["status"]=="APPROVED","Earlier approval was invalidated")
            if a=="review" and stage=="batch-001" and r.get("authoring_plan") in {"speed-doubles-part1-batch-001-v1","speed-doubles-part1-batch-001-v2"}:
                require(slug=="speed-doubles-part1","Unknown batch project")
                rel="scenes/batches/batch-001/zz-motion.js"
                src=Path(__file__).parent/"plans"/r["authoring_plan"]/rel
                dst=p/rel
                dst.parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(src,dst)
                run("node","--check",dst)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                assert_landscape(p)
                manager=pm("status")
                require(manager["active"]["id"]=="batch-001" and all(x["status"]=="APPROVED" for x in manager["stages"] if x["id"] in ("intake","storyboard","style")),"Prior approval invalidated")
            elif a=="review" and stage=="batch-001" and r.get("authoring_plan")=="infinite-iq-batch-001-v1":
                require(slug=="infinite-iq","Unknown batch project")
                rel="scenes/batches/batch-001/style-samples.js"
                root=Path(__file__).parent/"plans/infinite-iq-batch-001-v1"
                shutil.copyfile(root/rel,p/rel)
                run("node","--check",p/rel)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                manager=pm("status")
                require(manager["active"]["id"]=="batch-001" and all(x["status"]=="APPROVED" for x in manager["stages"] if x["id"] in ("intake","storyboard","style")),"Earlier approval was invalidated")
            elif a=="review" and stage=="batch-001" and r.get("authoring_plan"):
                require(slug=="infinite-stamina" and r["authoring_plan"]=="infinite-stamina-batch-001-v1","Unknown batch plan")
                root=Path(__file__).parent/"plans/infinite-stamina-batch-001-v1"
                for rel in ("scenes/sets/stamina.js","scenes/batches/batch-001/motion.js"):
                    dst=p/rel
                    dst.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(root/rel,dst)
                    run("node","--check",dst)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                require(pm("status")["active"]["id"]=="batch-001","Earlier approval was invalidated")
            if a=="review" and stage=="style" and r.get("authoring_plan")=="speed-doubles-part1-style-v1":
                require(slug=="speed-doubles-part1","Unknown style project")
                root=Path(__file__).parent/"plans/speed-doubles-part1-style-v1"
                rels=["scenes/sets/speed.js","scenes/cast-roster.js","style/identity.md"]
                rels += [f"scenes/batches/batch-{i:03d}/style-samples.js" for i in range(1,7)]
                for rel in rels:
                    dst=p/rel
                    dst.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(root/rel,dst)
                    if dst.suffix==".js": run("node","--check",dst)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                assert_landscape(p)
                require(pm("status")["active"]["id"]=="style","Earlier approval was invalidated")
            elif a=="review" and stage=="style" and r.get("authoring_plan")=="infinite-iq-style-v1":
                require(slug=="infinite-iq","Unknown style project")
                root=Path(__file__).parent/"plans/infinite-iq-style-v1"
                for rel in ["scenes/sets/iq.js","scenes/batches/batch-001/style-samples.js","scenes/batches/batch-002/style-samples.js","scenes/cast-roster.js","style/identity.md"]:
                    dst=p/rel
                    dst.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(root/rel,dst)
                    if dst.suffix==".js": run("node","--check",dst)
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                require(pm("status")["active"]["id"]=="style","Earlier approval was invalidated")
            elif a=="review" and stage=="style" and r.get("authoring_plan"):
                require(slug=="infinite-stamina" and r["authoring_plan"]=="infinite-stamina-style-v1","Unknown style plan")
                root=Path(__file__).parent/"plans/infinite-stamina-style-v1"
                for rel in ["scenes/sets/stamina.js","scenes/batches/batch-001/style-samples.js","scenes/batches/batch-002/style-samples.js","scenes/cast-roster.js","style/identity.md"]:
                    dst=p/rel
                    dst.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(root/rel,dst)
                # Protect approved narration, storyboard, and canonical cast.
                require(digest(p/"input/voiceover.wav")==voice_hash,"Original narration changed")
                for rel in ("scenes/sets/stamina.js","scenes/batches/batch-001/style-samples.js","scenes/batches/batch-002/style-samples.js","scenes/cast-roster.js"):
                    run("node","--check",p/rel)
            if a=="review" and stage=="storyboard" and r.get("authoring_plan"):
                # Only a text-only visual plan from this production commit.
                # Original transcription and audio never enter Git.
                plans={"infinite-stamina":"infinite-stamina-storyboard-v1","infinite-iq":"infinite-iq-storyboard-v1","speed-doubles-part1":"speed-doubles-part1-storyboard-v1"}
                require(slug in plans and r["authoring_plan"]==plans[slug],"Unknown authoring plan")
                plan=read(Path(__file__).parent/"plans"/(plans[slug]+".json"))
                require(plan["slug"]==slug and abs(plan["duration"]-read(p/"config.json")["duration"])<1e-6,"Plan project or duration mismatch")
                words=read(p/"timeline/words.json")["words"]
                assigned=[]
                for shot in plan["shots"]:
                    shot["line"]=" ".join(w["word"] for w in words if shot["start"]<=w["start"]<shot["end"])
                    assigned.extend(i for i,w in enumerate(words) if shot["start"]<=w["start"]<shot["end"])
                require(assigned==list(range(len(words))),"Storyboard did not preserve every original timed word in order")
                write(p/"story/shots.json",{"title":read(p/"config.json")["title"],"duration":plan["duration"],"shots":plan["shots"],"music":[]})
                (p/"story/bible.md").write_text(plan["bible"]+"\n",encoding="utf-8")
            if a=="transcribe":
                # Native v0.5.3 authorize() snapshots story/shots.json even
                # before the first transcription. Seed the draft without
                # approving or editing the engine or any existing shot list.
                shots_path=p/"story/shots.json"
                if not shots_path.exists():
                    import math
                    sys.path.insert(0,str(kit/"tools"))
                    from production_safety import voice_path,audio_samples,SR,timeline,atomic_json
                    cfg=read(p/"config.json")
                    duration=max(float(cfg.get("duration") or 0),math.ceil(audio_samples(voice_path(p,cfg))*1000/SR)/1000)
                    seed={"title":cfg.get("title"),"duration":duration,"shots":[{"id":"asr-bootstrap","start":0,"end":duration,"line":"","scene":"Provisional transcription seed; not a reviewable storyboard","in":{"type":"cut"}}],"bootstrap":"transcription-only"}
                    timeline(cfg,seed)
                    atomic_json(shots_path,seed)
                provisional=read(shots_path).get("bootstrap")=="transcription-only"
                run(sys.executable,"tools/transcribe.py","--project",p,"--model","base","--lang","en")
                if provisional:
                    # Overwrite only the unapproved seed with native timed beats.
                    run(sys.executable,"tools/beats.py","--project",p,"--tail","0","--force")
                    require("bootstrap" not in read(shots_path),"Transcription seed was not replaced")
                require(pm("status")["active"]["status"]=="IN_PROGRESS","Unexpected storyboard state after transcription")
            elif a=="final":
                native("--workers","2")
                run(sys.executable,"audio/mix.py","--project",p)
                state=pm("status")
                final=next(s for s in state["stages"] if s["id"]=="final")
                require(final["status"]=="DELIVERED","Native manager did not authorize delivery")
                delivery=final["delivery"]; movie=p/delivery["path"]
                require(digest(movie)==delivery["sha256"],"Final MP4 hash mismatch")
                gate=read(p/"out/delivery_safety.json")
                require(gate.get("status")=="PASS" and gate["media"]["sha256"]==digest(movie),"Native final receipt mismatch")
                run("ffmpeg","-nostdin","-v","error","-xerror","-i",movie,"-f","null","-")
                shutil.copyfile(movie,results/"final.mp4")
            else:
                if stage=="style":
                    at=r.get("stills","1")
                    require(isinstance(at,str) and re.fullmatch(r"\d+(\.\d+)?(,\d+(\.\d+)?)*",at),"Invalid still times")
                    native("--stills",at,"--scale","0.5")
                elif stage.startswith("batch-"): native("--batch-preview","--workers","2")
                elif stage=="sound": run(sys.executable,"audio/mix.py","--project",p,"--audio-only")
                elif stage=="preview": native("--review-preview","--workers","2")
                elif stage!="storyboard" and stage!="intake": raise ValueError("Unsupported review stage")
                submitted=pm("submit")
                if stage=="sound":
                    import numpy as np
                    from scipy.signal import correlate
                    import math
                    saved={x["original"]:x for x in submitted["review"]["files"]}
                    for name,x in saved.items():
                        f=p/x["path"]
                        require(digest(f)==x["sha256"],"Native sound review hash mismatch: "+name)
                        shutil.copyfile(f,results/Path(name).name)
                    master=results/"mix.wav"
                    voice=results/"voice_full.wav"
                    def pcm(path,stereo=True):
                        return np.frombuffer(subprocess.check_output(["ffmpeg","-nostdin","-v","error","-xerror","-i",path,"-map","0:a:0","-ac","2" if stereo else "1","-ar","48000","-f","f32le","-"]),dtype=np.float32)
                    original=pcm(p/"input/voiceover.wav")
                    stem=pcm(voice)
                    mixed=pcm(master)
                    n=math.ceil(read(p/"config.json")["duration"]*read(p/"config.json")["fps"])*48000//read(p/"config.json")["fps"]
                    require(np.array_equal(original,stem),"Lossless full narration stem differs from original decoded WAV")
                    require(len(mixed)==2*n and len(stem)<=len(mixed),"Full audio master sample coverage mismatch")
                    require(np.isfinite(mixed).all() and float(np.max(np.abs(mixed)))<1,"Master contains invalid or clipped PCM")
                    qc=read(results/"audio_timing_qc.json")
                    require(qc["placed_count"]>0 and qc["skipped_count"]==0,"One or more planned sound cues were skipped")
                    # Measure speech against the final mix in active 2-second windows.
                    # This is an objective timing check, not a subjective listening test.
                    x=stem.reshape(-1,2).mean(1).astype(float)
                    y=mixed.reshape(-1,2).mean(1).astype(float)
                    windows=[]
                    for t in range(0,int(len(x)/48000),2):
                        lo=t*48000;hi=min(len(x),lo+96000)
                        a=x[lo:hi].copy();b=y[lo:hi].copy()
                        if len(a)<24000 or np.sqrt(np.mean(a*a))<.005: continue
                        a-=a.mean();b-=b.mean()
                        denom=float(np.linalg.norm(a)*np.linalg.norm(b))
                        require(denom>0,"Silent mixed speech window")
                        c=correlate(b,a,mode="full",method="fft")
                        k=int(np.argmax(c));lag=k-(len(a)-1);score=float(c[k]/denom)
                        require(abs(lag)<=1200 and score>=.60,"Speech timing or masking check failed at "+str(t))
                        windows.append({"start":t,"lag_ms":lag/48,"correlation":score})
                    require(len(windows)>=10,"Insufficient measurable narration windows")
                    write(results/"sound-verification.json",{"review_id":submitted["review"]["id"],"master_sha256":saved["build/mix.wav"]["sha256"],"original_voice_sha256":voice_hash,"voice_stem_exact_decoded_match":True,"voice_samples_per_channel":len(stem)//2,"master_samples_per_channel":len(mixed)//2,"sample_rate":48000,"master_duration":len(mixed)/96000,"peak_dbfs":20*math.log10(float(np.max(np.abs(mixed)))),"cue_count":qc["placed_count"],"skipped_count":qc["skipped_count"],"alignment_windows":windows,"status":"PASS","limitation":"Objective PCM and event placement tests only; audible mix quality and perceptual sync require review."})
                if stage.startswith("batch-"):
                    import math
                    saved=next(x for x in submitted["review"]["files"] if x["original"]=="build/batch_preview.mp4")
                    native_movie=p/saved["path"]
                    require(digest(native_movie)==saved["sha256"],"Native batch review hash mismatch")
                    run("ffmpeg","-nostdin","-v","error","-xerror","-i",native_movie,"-f","null","-")
                    shutil.copyfile(native_movie,results/(stage+"-native-preview.mp4"))
                    # Native review remains untouched. Add precisely the narration
                    # corresponding to its first frame, including frame rounding.
                    cfg=read(p/"config.json")
                    fps=cfg["fps"]
                    state=pm("status")
                    batch=next(x for x in state["stages"] if x["id"]==stage)
                    first=math.ceil(batch["start"]*fps)
                    stop=math.ceil(batch["end"]*fps)
                    offset=first/fps
                    length=(stop-first)/fps
                    reference=results/(stage+"-with-narration.mp4")
                    # Slice PCM on the source sample grid, before muxing. This
                    # avoids FFmpeg's input-seek/output-timestamp interaction.
                    # Only pad the fractional final video frame, never speech.
                    import wave
                    excerpt=temp/(stage+"-voice-excerpt.wav")
                    with wave.open(str(p/"input/voiceover.wav"),"rb") as src:
                        require(src.getcomptype()=="NONE","Review narration must be uncompressed PCM WAV")
                        rate=src.getframerate()
                        i0=round(first*rate/fps)
                        i1=round(stop*rate/fps)
                        require(0<=i0<src.getnframes() and i1>i0,"Invalid narration sample range")
                        available=min(i1,src.getnframes())-i0
                        src.setpos(i0)
                        pcm=src.readframes(available)
                        width=src.getsampwidth()*src.getnchannels()
                        require(len(pcm)==available*width,"Source PCM read was truncated")
                        pad=i1-i0-available
                        require(0<=pad<=math.ceil(rate/fps),"Narration is unexpectedly shorter than batch")
                        silence=bytes([128 if src.getsampwidth()==1 else 0])*width
                        with wave.open(str(excerpt),"wb") as out:
                            out.setparams(src.getparams())
                            out.writeframes(pcm+silence*pad)
                    run("ffmpeg","-nostdin","-y","-v","error","-xerror","-i",native_movie,"-i",excerpt,"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","160k","-movflags","+faststart",reference)
                    run("ffmpeg","-nostdin","-v","error","-xerror","-i",reference,"-f","null","-")
                    probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",reference]))
                    v=next(s for s in probe["streams"] if s["codec_type"]=="video")
                    astream=next(s for s in probe["streams"] if s["codec_type"]=="audio")
                    require(int(v["nb_frames"])==stop-first and abs(float(v["duration"])-length)<.002,"Review frame count or duration mismatch")
                    require(abs(float(astream["duration"])-length)<=max(.045,1024/rate+.002),"Narrated review audio was truncated")
                    # Decode PCM and compare against the exact pre-mux source
                    # excerpt. This detects accidental start-offset changes too.
                    import numpy as np
                    from scipy.signal import correlate
                    def pcm_mono(path):
                        return np.frombuffer(subprocess.check_output(["ffmpeg","-nostdin","-v","error","-xerror","-i",path,"-map","0:a:0","-ac","1","-ar",str(rate),"-f","f32le","-"]),dtype=np.float32)
                    x=pcm_mono(excerpt); y=pcm_mono(reference)
                    require(abs(len(x)-len(y))<=2048,"Decoded preview audio sample count mismatch")
                    n=min(len(x),len(y))
                    x=x[:n].astype(float);y=y[:n].astype(float)
                    x-=x.mean();y-=y.mean()
                    denom=float(np.linalg.norm(x)*np.linalg.norm(y))
                    require(denom>0,"Preview has no audible source narration")
                    corr=correlate(y,x,mode="full",method="fft")
                    idx=int(np.argmax(corr))
                    lag=idx-(n-1)
                    score=float(corr[idx]/denom)
                    require(abs(lag)<=round(rate*.025) and score>=.94,"Narrated review audio does not align with source")
                    write(results/(stage+"-audio-verification.json"),{"start_sample":i0,"end_sample":i1,"source_samples":available,"rounding_pad_samples":pad,"sample_rate":rate,"duration":float(astream["duration"]),"lag_ms":lag*1000/rate,"correlation":score,"status":"PASS"})
                    shutil.copyfile(p/"build/visual_quality.json",results/"visual_quality.json")
                    shutil.copyfile(p/"build/camera_quality.json",results/"camera_quality.json")
                    write(results/(stage+"-review.json"),{"official_review_id":submitted["review"]["id"],"native_review_sha256":saved["sha256"],"range":[batch["start"],batch["end"]],"frames":stop-first,"first_frame":first,"voice_offset":offset,"voice_sha256":voice_hash,"reference_copy":"Sample-exact original narration excerpt with only frame-rounding silence; official native review remains silent."})
    require(digest(p/"input/voiceover.wav")==voice_hash,"Original WAV hash changed")
    run(sys.executable,"tools/version_guard.py","check")
    run("node","tools/version_guard.mjs")
    state=pm("status")
    write(results/"status.json",{"project":slug,"voice_sha256":voice_hash,"manager":state})
    # Store full checkpoint, including manager receipts and saved reviews, outside Git.
    with zipfile.ZipFile(results/"project.zip","w",compression=zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        for f in sorted(p.rglob("*")):
            require(not f.is_symlink(),"Unsafe project symlink")
            if f.is_file(): z.write(f,f.relative_to(p).as_posix())
    print("Native operation completed; inspect private status and review files. No automatic approval.")

def main():
    op=sys.argv[1]
    if op=="release": release()
    else:
        r=request(sys.argv[2])
        if op=="validate":
            print("action="+r["action"])
            print("draft="+("true" if draft_source(r) is not None else "false"))
        elif op=="stage-draft": stage_draft(r)
        elif op=="fetch": fetch(r)
        elif op=="execute":
            if r["action"]=="landscape-preflight":
                from landscape_preflight import preflight
                preflight()
            else: execute(r)
        else: raise ValueError("Unknown driver operation")
if __name__=="__main__":
    try: main()
    except Exception as e:
        print("PRODUCTION BLOCKED:",e,file=sys.stderr)
        sys.exit(1)
