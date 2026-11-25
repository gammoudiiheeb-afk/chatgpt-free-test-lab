"""tools/new_project.py — create a project folder for one video.

  python tools/new_project.py --name my-video --voice "C:/path/voiceover.mp3" [--script path] \
      --aspect 16:9|9:16 --resolution 720p|1080p|1440p|2160p [--style dusk] [--fps 24] [--captions]
"""
import argparse, os, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import probe_duration, save_json

ap = argparse.ArgumentParser()
ap.add_argument("--name", required=True)
ap.add_argument("--voice", required=True)
ap.add_argument("--script")
ap.add_argument("--aspect", default="16:9", choices=["16:9", "9:16"])
ap.add_argument("--resolution", default="1080p", choices=["720p", "1080p", "1440p", "2160p", "4k"])
ap.add_argument("--style", default="dusk")
ap.add_argument("--fps", type=int, default=24)
ap.add_argument("--title", default="")
ap.add_argument("--batch-size", type=int, default=8, choices=range(1,51), metavar="1..50")
ap.add_argument("--lang", help="narration language (ar, en, or omit for auto-detect)")
ap.add_argument("--cast", choices=["if-invers", "custom"], default="if-invers",
                help="Use the recurring If Invers hero (default), or author a separate custom cast")
ap.add_argument("--captions", action="store_true", help="burn word-by-word captions (recommended for 9:16)")
a = ap.parse_args()
from version_guard import verify_installed
_guard = verify_installed(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if _guard['status'] != 'PASS':
    print('[Version Guard] BLOCKED new project: installed studio files are stale, missing, or modified.', file=sys.stderr)
    for _issue in _guard['issues'][:12]: print('  '+_issue['path']+': '+_issue['reason'], file=sys.stderr)
    sys.exit(3)

root = os.path.join("projects", a.name)
if os.path.basename(a.name) != a.name or a.name in ('.','..'):
    sys.exit('Project name must be a single folder name')
if os.path.exists(root):
    sys.exit('Project already exists; refusing to overwrite original narration. Use a new project name.')
if not os.path.isfile(a.voice) or (a.script and not os.path.isfile(a.script)):
    sys.exit('Input file missing; project not created')
for d in ["input", "timeline", "story", "scenes/sets", "scenes/shots", "build", "out", "audio"]:
    os.makedirs(os.path.join(root, d), exist_ok=True)
voice_dst = os.path.join("input", "voiceover" + os.path.splitext(a.voice)[1].lower())
shutil.copy2(a.voice, os.path.join(root, voice_dst))
script_dst = None
if a.script:
    script_dst = os.path.join("input", "script" + os.path.splitext(a.script)[1].lower())
    shutil.copy2(a.script, os.path.join(root, script_dst))
dur = probe_duration(os.path.join(root, voice_dst))
cfg = {"title": a.title or a.name, "aspect": a.aspect, "resolution": a.resolution, "fps": a.fps, "style": a.style,
       "castProfile": a.cast, "voiceover": voice_dst.replace("\\", "/"), "script": script_dst.replace("\\", "/") if script_dst else None,
       "language": a.lang, "duration": round(dur, 3), "captions": bool(a.captions), "bars": None, "fadeIn": 0.5, "fadeOut": 0.8,
       "music": {"enabled": True, "gainDb": -17}, "sfx": {"enabled": True, "gainDb": -6}, "loudness": -14}
save_json(os.path.join(root, "config.json"), cfg)
if a.cast == "if-invers":
    template = os.path.join(os.path.dirname(os.path.abspath(__file__)), "templates", "if-invers")
    for filename in ("cast.js", "cast-roster.js"):
        shutil.copyfile(os.path.join(template, filename), os.path.join(root, "scenes", filename))
from production_manager import initialize
initialize(root,a.batch_size)
print(f"created {root}  (voiceover {dur:.1f}s, {a.aspect} {a.resolution} @ {a.fps}fps, style {a.style})")
