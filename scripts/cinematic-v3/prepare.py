#!/usr/bin/env python3
"""Make disposable A/B fixture overlays. Never alter checked-in release files."""
import argparse, hashlib, json, subprocess
from pathlib import Path

HERE=Path(__file__).resolve().parent
NAMES=('recurring-cast','recurring-cast-portrait')
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,data): p.write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8')
def prepare(kit,mode,scene=HERE/'scene.js'):
    kit=kit.resolve()
    subprocess.run(['node',str(kit/'tools/version_guard.mjs'),'--root',str(kit)],check=True)
    manifest=kit/'release-manifest.json'; original=json.loads(manifest.read_text()); data=json.loads(manifest.read_text())
    allowed=set()
    for name,aspect in zip(NAMES,('16:9','9:16')):
        folder=kit/'examples'/name
        files={folder/'scenes/cast.js':scene.read_bytes(),folder/'config.json':(json.dumps({'title':'One corridor, four camera intentions','fps':24,'aspect':aspect,'resolution':'720p','style':'dusk','captions':False,'bars':'none','fadeIn':0,'fadeOut':0,'music':{'enabled':False},'sfx':{'enabled':False},'cameraDirection':mode},indent=2)+'\n').encode(),folder/'story/shots.json':(json.dumps({'title':'One corridor, four camera intentions','duration':12,'shots':[{'id':'direction_demo','start':0,'end':12,'line':'','in':{'type':'cut'},'camera':{'version':2}}]},indent=2)+'\n').encode()}
        for p,raw in files.items():
            rel=p.relative_to(kit).as_posix();assert rel in original['files'],rel
            p.write_bytes(raw);data['files'][rel]=digest(p);allowed.add(rel)
    assert set(data['files'])==set(original['files'])
    for rel,h in original['files'].items():
        if rel not in allowed: assert digest(kit/rel)==h,rel
    write(manifest,data)
    subprocess.run(['node',str(kit/'tools/version_guard.mjs'),'--root',str(kit)],check=True)
    return {rel:data['files'][rel] for rel in sorted(allowed)}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('kit',type=Path);p.add_argument('mode',choices=['v2','v3']);a=p.parse_args()
    print(json.dumps(prepare(a.kit,a.mode),indent=2))
