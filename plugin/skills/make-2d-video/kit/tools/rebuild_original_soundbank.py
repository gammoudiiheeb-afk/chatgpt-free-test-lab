"""Author-created compact sound-effects bank (not third-party field recordings).

This is a one-time asset builder, not needed to play sounds. Audio samples are
algorithmically modelled and baked to small Ogg files so production does not
synthesize them for every video.
"""
import json, math, hashlib, subprocess, os, pathlib
import numpy as np
from scipy.signal import butter, sosfilt

ROOT=pathlib.Path(__file__).resolve().parent.parent / 'audio' / 'soundbank'
ROOT.mkdir(parents=True,exist_ok=True)
SR=32000

def t(dur): return np.arange(round(dur*SR), dtype=np.float64)/SR
def noise(n,seed): return np.random.default_rng(seed).standard_normal(n).astype(np.float64)
def filt(y,kind,fc,order=2):
    f=np.clip(fc,35,SR*0.45);return sosfilt(butter(order,f,fs=SR,btype=kind,output='sos'),y)
def bp(y,lo,hi):return filt(filt(y,'highpass',lo),'lowpass',hi)
def pulse(x,at,dur,fn,amp=1):
    a=round(at*SR);n=min(len(x)-a,round(dur*SR));
    if n>0:x[a:a+n]+=fn(n)*amp
    return x

def resonance(n,freqs,decays,amps):
    tm=np.arange(n)/SR;y=np.zeros(n)
    for f,d,a in zip(freqs,decays,amps):y+=a*np.sin(2*np.pi*f*tm)*np.exp(-tm/max(0.004,d))
    return y

def thud(n,seed=1,wood=False):
    tm=np.arange(n)/SR
    base=resonance(n,[97 if wood else 65,221 if wood else 113],[.075,.045],[.8,.35]);base+=bp(noise(n,seed),250,1700)*np.exp(-tm/.025)*.32
    return base

def click(n,seed=1,low=False):
    tm=np.arange(n)/SR
    return (bp(noise(n,seed),550 if low else 1600,6500)*np.exp(-tm/(.018 if low else .009))*.6 + resonance(n,[470 if low else 1650],[.016],[.26]))

def step(seed,material):
    dur=.31;n=round(dur*SR);x=np.zeros(n)
    pulse(x,0,.21,lambda n:thud(n,seed,material=='wood'),.62 if material=='grass' else .9)
    if material=='wood':
        pulse(x,.03,.17,lambda n:resonance(n,[169,298,610],[.14,.08,.055],[.32,.22,.13]),1)
    elif material=='tile':
        pulse(x,.01,.14,lambda n:resonance(n,[420,680,1260],[.06,.055,.035],[.23,.18,.12]),1)
    elif material=='grass':
        pulse(x,.01,.20,lambda n:bp(noise(n,seed+11),170,5000)*np.exp(-np.arange(n)/SR/.075),.3)
    else:
        pulse(x,.02,.16,lambda n:bp(noise(n,seed+9),300,4700)*np.exp(-np.arange(n)/SR/.052),.36)
    pulse(x,.11,.13,lambda n:bp(noise(n,seed+4),500,4200)*np.exp(-np.arange(n)/SR/.036),.11)
    return x

def door_open(seed=1):
    tm=t(.93);x=np.zeros(len(tm));
    pulse(x,0,.08,lambda n:click(n,seed,True),.55)
    # hinge creak rises and falls while moving
    a=round(.13*SR);end=round(.78*SR);part=tm[a:end]-.13
    phi=2*np.pi*np.cumsum((390+110*np.sin(part*3.7)+50*np.sin(part*17))/SR)
    env=np.sin(np.pi*np.clip(part/.65,0,1))**1.1
    x[a:end]+=(np.sin(phi)*.15+np.sin(phi*2.16)*.07+bp(noise(len(part),seed+4),300,1900)*.055)*env
    pulse(x,.74,.14,lambda n:thud(n,seed+22,True),.16)
    return x

def door_close(seed=2):
    tm=t(.7);x=np.zeros(len(tm))
    pulse(x,0,.2,lambda n:bp(noise(n,seed),200,1400)*np.sin(np.pi*np.arange(n)/n),.08)
    pulse(x,.18,.31,lambda n:thud(n,seed,True),1.25)
    pulse(x,.213,.17,lambda n:resonance(n,[113,245,417],[.19,.11,.06],[.85,.32,.22]),.7)
    pulse(x,.24,.065,lambda n:click(n,seed+1,False),1.15)
    return x

def knock(seed=3):
    tm=t(.42);x=np.zeros(len(tm))
    pulse(x,.01,.26,lambda n:thud(n,seed,True),1)
    pulse(x,.018,.15,lambda n:resonance(n,[320,510],[.13,.09],[.5,.3]),.6)
    return x

def keys(seed=4):
    dur=.9;tm=t(dur);x=np.zeros(len(tm))
    for i,at in enumerate([.0,.045,.11,.19,.34,.40,.53,.66]):
        freqs=[1700+i*103,2460-i*64,3250+i*44]
        pulse(x,at,.12,lambda n,freqs=freqs:resonance(n,freqs,[.055,.036,.023],[.21,.14,.08]),.8)
        pulse(x,at,.08,lambda n,seed=seed+i:bp(noise(n,seed),1100,5800)*np.exp(-np.arange(n)/SR/.011),.21)
    return x

def glass_tink(seed=5,break_it=False):
    tm=t(1.1 if break_it else .83);x=np.zeros(len(tm));p=np.array([1,1.62,2.35,3.16,4.25]);f=650 if break_it else 780
    if break_it:
        pulse(x,.0,.43,lambda n:bp(noise(n,seed),1000,12500)*np.exp(-np.arange(n)/SR/.075),1.0)
        for j,(at,scale) in enumerate([(0.06,.66),(.14,.95),(.23,1.4),(.31,.57),(.46,1.1),(.58,1.3)]):
            pulse(x,at,.27,lambda n,j=j,scale=scale:resonance(n,tuple(f*scale*p),[.19,.13,.11,.08,.055],[.21,.18,.1,.07,.04]),.75)
    else:pulse(x,.0,.78,lambda n:resonance(n,list(p*f),[.49,.31,.16,.095,.055],[.55,.23,.16,.08,.04]),1)
    pulse(x,0,.09,lambda n:click(n,seed),.2)
    return x

def cup(kind):
    x=np.zeros(round((.43 if kind=='pickup' else .56)*SR));
    pulse(x,.0,.15,lambda n:bp(noise(n,7),180,2600)*np.exp(-np.arange(n)/SR/.033),.14)
    pulse(x,.045,.3,lambda n:resonance(n,[980,1570,2410],[.19,.11,.056],[.42,.19,.12]),.6)
    if kind=='place':pulse(x,.008,.25,lambda n:thud(n,33,True),.38)
    return x

def chair(kind):
    tm=t(.95 if kind=='scrape' else .62);x=np.zeros(len(tm))
    if kind=='scrape':
        x+=bp(noise(len(tm),46),160,1850)*(.32+.10*np.sin(tm*24)) * np.sin(np.pi*np.linspace(0,1,len(tm)))**.6
        pulse(x,.72,.23,lambda n:thud(n,34,True),.55)
    else:
        pulse(x,.07,.32,lambda n:thud(n,48,True),.85)
        pulse(x,.13,.35,lambda n:resonance(n,[186,321],[.24,.12],[.44,.21]),.45)
    return x

def cloth(seed=12,paper=False):
    tm=t(.68);x=np.zeros(len(tm));r=noise(len(tm),seed)
    band=bp(r,850 if paper else 350,8800 if paper else 3800)
    flutter=np.maximum(0,np.sin(2*np.pi*(8 if paper else 4)*tm+.5))*.6+.17
    env=np.sin(np.pi*np.linspace(0,1,len(tm)))**.6
    x+=band*flutter*env*(.24 if paper else .19)
    if paper: 
        for i,at in enumerate([.11,.26,.41]): pulse(x,at,.1,lambda n, i=i:click(n,seed+i),.16)
    return x

def switch(seed=15):
    tm=t(.30);x=np.zeros(len(tm));pulse(x,.022,.12,lambda n:click(n,seed,True),.9)
    pulse(x,.081,.09,lambda n:click(n,seed+1),.54)
    return x

def phone(seed=16):
    x=np.zeros(round(.28*SR));pulse(x,.012,.15,lambda n:click(n,seed),.22)
    pulse(x,.024,.15,lambda n:resonance(n,[2850,4230],[.049,.026],[.11,.04]),1)
    return x

def keyboard(seed=18):
    x=np.zeros(round(.26*SR));pulse(x,.011,.10,lambda n:click(n,seed,True),.46)
    pulse(x,.049,.10,lambda n:thud(n,seed,False),.13)
    return x

def water(seed=20,splash=False):
    tm=t(.72 if splash else 1.3);x=np.zeros(len(tm))
    if splash:
        pulse(x,.0,.54,lambda n:bp(noise(n,seed),350,11000)*np.exp(-np.arange(n)/SR/.11),.9)
        for i,at in enumerate([.08,.19,.34]):
            pulse(x,at,.15,lambda n,i=i:resonance(n,[250+i*80,490+i*123],[.075,.055],[.1,.1]),.27)
    else:
        x+=bp(noise(len(tm),seed),600,7000)*np.sin(np.pi*np.linspace(0,1,len(tm)))**.55*.19
        for i,at in enumerate(np.arange(.15,1.15,.083)):
            f=330+100*np.sin(i*2.3)
            pulse(x,float(at),.1,lambda n,f=f:resonance(n,[f,f*1.7],[.042,.029],[.19,.14]),.45)
    return x

def falling(seed=25):
    tm=t(.86);x=np.zeros(len(tm))
    pulse(x,.0,.33,lambda n:bp(noise(n,seed),500,5200)*np.sin(np.pi*np.arange(n)/n),.12)
    pulse(x,.31,.38,lambda n:thud(n,seed+1,False),1.3)
    pulse(x,.35,.21,lambda n:bp(noise(n,seed+2),500,4300)*np.exp(-np.arange(n)/SR/.065),.33)
    return x

def swish(seed=31):
    tm=t(.43);x=np.zeros(len(tm));band=bp(noise(len(tm),seed),330,9200)
    env=np.sin(np.pi*np.linspace(0,1,len(tm)))**2
    x=band*env*.32
    return x

samples={
 'footstep_wood':(lambda:step(11,'wood'),'Movement','Single shoe step on wooden floor'),
 'footstep_tile':(lambda:step(12,'tile'),'Movement','Single shoe step on tile'),
 'footstep_stone':(lambda:step(13,'stone'),'Movement','Single shoe step on rough ground'),
 'footstep_grass':(lambda:step(14,'grass'),'Movement','Single shoe step on grass'),
 'door_open':(door_open,'Doors','Handle click and hinged door opening'),
 'door_close':(door_close,'Doors','Door closing with latch'),
 'door_knock':(knock,'Doors','Single knock on wooden door'),
 'keys_jingle':(keys,'Props','Metal keys jingling'),
 'cup_pickup':(lambda:cup('pickup'),'Props','Lifting a ceramic cup'),
 'cup_place':(lambda:cup('place'),'Props','Placing ceramic cup on table'),
 'glass_tink':(glass_tink,'Props','Glass object light clink'),
 'glass_break':(lambda:glass_tink(6,True),'Props','Glass break stylized'),
 'chair_sit':(lambda:chair('sit'),'Furniture','Sitting on wooden chair'),
 'chair_scrape':(lambda:chair('scrape'),'Furniture','Moving chair across floor'),
 'cloth_rustle':(cloth,'Foley','Clothes rustling'),
 'paper_flip':(lambda:cloth(22,True),'Foley','Turning paper page'),
 'light_switch':(switch,'Props','Light switch toggle'),
 'phone_tap':(phone,'Props','Touching phone screen'),
 'keyboard_tap':(keyboard,'Props','Keyboard key press'),
 'water_pour':(water,'Water','Pouring liquid into cup'),
 'water_splash':(lambda:water(21,True),'Water','Splash of water'),
 'body_fall':(falling,'Movement','Body fall onto ground'),
 'arm_swish':(swish,'Movement','Arm movement swish'),
}

manifest={'version':1,'format':'Ogg Vorbis mono 32 kHz','provenance':'Original algorithmically designed sound effects, generated locally by aiTrends audio extension. No third-party recordings in this release.','clips':{}}
for nm,(fn,cat,desc) in samples.items():
    y=np.asarray(fn(),np.float64)
    y-=y.mean();m=max(1.e-6,np.abs(y).max());y=np.clip(y/m*.65,-.9,.9)
    # 8ms fade in and 18ms fade out avoids OGG clicks
    n=min(len(y)//4,round(.009*SR));y[:n]*=np.linspace(0,1,n)
    n=min(len(y)//4,round(.03*SR));y[-n:]*=np.linspace(1,0,n)
    out=ROOT/(nm+'.ogg')
    proc=subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','1','-i','pipe:0','-c:a','libvorbis','-q:a','3',str(out)],input=y.astype('<f4').tobytes(),stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if proc.returncode:raise RuntimeError(proc.stderr.decode())
    manifest['clips'][nm]={'file':nm+'.ogg','description':desc,'category':cat,'duration':round(len(y)/SR,3),'sha256':hashlib.sha256(out.read_bytes()).hexdigest()}
(ROOT/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print('Built',len(samples),'clips',sum(x.stat().st_size for x in ROOT.glob('*.ogg')),'bytes')
