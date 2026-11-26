#!/usr/bin/env python3
"""Disposable continuity fixture; original release examples and guards stay unchanged in Git."""
import argparse,hashlib,json,subprocess
from pathlib import Path
HERE=Path(__file__).resolve().parent
NAMES=('recurring-cast','recurring-cast-portrait')
SHOTS=('continuity_approach','continuity_open','continuity_pickup','continuity_hold')
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.write_text(json.dumps(d,indent=2)+'\n',encoding='utf-8')
def prepare(kit):
    kit=kit.resolve();guard=['node',str(kit/'tools/version_guard.mjs'),'--root',str(kit)]
    subprocess.run(guard,check=True)
    manifest=kit/'release-manifest.json';original=json.loads(manifest.read_text());data=json.loads(manifest.read_text());allowed=set()
    story=dict(title='One world, four shots',duration=12,shots=[dict(id=name,start=i*3,end=(i+1)*3,line='',**{'in':{'type':'cut'},'camera':{'version':2}}) for i,name in enumerate(SHOTS)])
    for name,aspect in zip(NAMES,('16:9','9:16')):
        folder=kit/'examples'/name
        cfg=dict(title='One world, four shots',fps=24,aspect=aspect,resolution='720p',style='dusk',captions=False,bars='none',fadeIn=0,fadeOut=0,music={'enabled':False},sfx={'enabled':False})
        files={folder/'scenes/cast.js':(HERE/'scene.js').read_bytes(),folder/'config.json':(json.dumps(cfg,indent=2)+'\n').encode(),folder/'story/shots.json':(json.dumps(story,indent=2)+'\n').encode()}
        for p,raw in files.items():
            rel=p.relative_to(kit).as_posix();assert rel in original['files'],rel;p.write_bytes(raw);data['files'][rel]=digest(p);allowed.add(rel)
    assert len(allowed)==6 and set(data['files'])==set(original['files'])
    for rel,h in original['files'].items():
        if rel not in allowed:assert digest(kit/rel)==h,rel
    write(manifest,data);subprocess.run(guard,check=True)
    a,b=[kit/'examples'/n for n in NAMES]
    assert digest(a/'scenes/cast.js')==digest(b/'scenes/cast.js') and digest(a/'story/shots.json')==digest(b/'story/shots.json')
    x=json.loads((a/'config.json').read_text());y=json.loads((b/'config.json').read_text());assert x.pop('aspect')=='16:9' and y.pop('aspect')=='9:16' and x==y
    return {rel:data['files'][rel] for rel in sorted(allowed)}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('kit',type=Path);a=p.parse_args();print(json.dumps(prepare(a.kit),indent=2))
