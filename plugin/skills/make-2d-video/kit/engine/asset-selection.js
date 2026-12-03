// M005: deterministic semantic asset resolution. Author-reviewed visual intent,
// not an LLM, automatic script comprehension, or automatic asset generation.
import {assetCatalog} from './transport-assets.js';
import {expandedAssetCatalog} from './expanded-assets.js';
import {LOCATION_IDS} from './location-library.js';
import {assetRegistry} from './procedural-set.js';
const clean=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const validId=s=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(s);
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const uniq=a=>[...new Set(a)].sort();
const aliases={
 asset:{
  airliner:['passenger jet','commercial airplane','commercial aircraft','airplane','plane','aircraft','jet'],
  'business-jet':['private jet','business jet','corporate jet','airplane','plane','aircraft','jet'],
  'prop-plane':['propeller plane','propeller aircraft','prop plane','airplane','plane','aircraft'],
  sedan:['passenger car','sedan car','car','vehicle'],
  van:['delivery van','cargo van','minivan','vehicle'],
  'city-bus':['city bus','public bus','transit bus','bus','vehicle'],
  apartment:['apartment building','residential block','building'],
  office:['office tower','office building','commercial tower','building'],
  terminal:['airport terminal','passenger terminal','building'],
  'control-tower':['airport control tower','air traffic control tower','control tower','building']
 },
 location:{'city-street':['urban street','street','city road'],'city-crossing':['crosswalk','street intersection'],'house-exterior':['house outside','outside house'],'front-door':['house entrance','front entrance'],hallway:['corridor','foyer'],kitchen:['home kitchen'],'dining-room':['dining area'],'living-room':['lounge'],bedroom:['sleeping room'],cafe:['coffee shop'],classroom:['school classroom'],office:['meeting room','workplace'],lab:['laboratory','research lab'],park:['public park'],grocery:['supermarket','grocery store'],rooftop:['roof terrace']},
 prop:{phone:['smartphone','mobile phone','cell phone'],ball:['sports ball'],paper:['sheet of paper'],cup:['coffee cup','mug'],paddle:['racket paddle'],pointer:['presentation pointer'],tablet:['tablet computer'],flashlight:['torch','handheld flashlight']},
 procedural:{panel:['wall panel'],window:['window aperture'],surface:['table surface','work surface'],seat:['chair seat','bench seat'],vessel:['drinking vessel'],bag:['handbag','carry bag'],door:['sliding door','doorway']}
};
const setAnchors={panel:['center'],window:['center'],surface:['top'],seat:['support'],vessel:['grip'],bag:['grip'],door:['handle','threshold']};
export function selectionCatalog(){
 const transport=assetCatalog().map(a=>({type:'asset',id:a.id,category:a.category,label:a.label,width:a.width,height:a.height,capabilities:uniq([...a.anchors.map(n=>'anchor:'+n),...a.motion.filter(n=>n!=='propellerPhase'||a.id==='prop-plane').map(n=>'motion:'+n),'anchor:ground',...(a.category==='vehicle'||a.category==='aircraft'?['anchor:frontWheel','anchor:rearWheel']:[])]),adapter:'native-layout'}));
 const expanded=expandedAssetCatalog().map(a=>({type:'asset',id:a.id,category:a.category,label:a.label,width:a.width,height:a.height,capabilities:uniq([...a.anchors.map(n=>'anchor:'+n),...a.motion.map(n=>'motion:'+n)]),adapter:'native-layout',aliases:a.aliases}));
 const locations=LOCATION_IDS.map(id=>({type:'location',id,category:'environment',label:id,capabilities:['pass:back','pass:front'],adapter:'planning-only'}));
 const props=['phone','ball','paper','cup','paddle','pointer','tablet','flashlight'].map(id=>({type:'prop',id,category:'held-prop',label:id,capabilities:['rig:drawFigure'],adapter:'planning-only'}));
 const sets=Object.entries(assetRegistry()).map(([id,d])=>({type:'procedural',id,category:'set-component',label:id,capabilities:uniq([...(setAnchors[id]??[]).map(a=>'anchor:'+a),...(d.solid?['support:solid']:[]),...(d.moving?['motion:open']:[])]),adapter:'planning-only'}));
 return freeze([...transport,...expanded,...locations,...props,...sets].map(a=>({...a,terms:uniq([clean(a.id),clean(a.label),...(aliases[a.type]?.[a.id]??[]).map(clean),...(a.aliases??[]).map(clean)])})).sort((a,b)=>(a.type+':'+a.id).localeCompare(b.type+':'+b.id)));
}
const inventory=selectionCatalog();
const key=a=>a.type+':'+a.id;
const brief=a=>({type:a.type,id:a.id,category:a.category,adapter:a.adapter,capabilities:a.capabilities,...(a.width?{width:a.width,height:a.height}:{})});
function validateRequest(r){
 if(!r||!validId(r.id)||typeof r.name!=='string'||!clean(r.name)||r.name.length>160)throw new TypeError('Visual request requires id and name');
 if(r.type!==undefined&&!['asset','location','prop','procedural'].includes(r.type))throw new TypeError('Invalid asset type');
 if(r.category!==undefined&&typeof r.category!=='string')throw new TypeError('Invalid asset category');
 if(r.entity!==undefined&&!validId(r.entity))throw new TypeError('Invalid continuity entity');
 if(r.requires!==undefined&&(!Array.isArray(r.requires)||r.requires.some(x=>typeof x!=='string'||!/^[a-z]+:[a-zA-Z0-9-]+$/.test(x))))throw new TypeError('Invalid capability requirement');
 if(r.required!==undefined&&typeof r.required!=='boolean')throw new TypeError('Invalid required flag');
 return {id:r.id,name:r.name,type:r.type??null,category:r.category??null,requires:uniq(r.requires??[]),entity:r.entity??null,required:r.required!==false};
}
export function resolveVisualRequest(request){
 const r=validateRequest(request),n=clean(r.name),scope=inventory.filter(a=>!r.type||a.type===r.type);
 const named=scope.filter(a=>a.terms.includes(n));
 const compatible=named.filter(a=>(!r.category||a.category===r.category)&&r.requires.every(c=>a.capabilities.includes(c)));
 const exact=compatible.filter(a=>clean(a.id)===n);
 const candidates=exact.length?exact:compatible;
 const status=candidates.length===1?'RESOLVED':candidates.length>1?'AMBIGUOUS':named.length?'INCOMPATIBLE':'UNAVAILABLE';
 return freeze({...r,status,selected:status==='RESOLVED'?brief(candidates[0]):null,candidates:(candidates.length?candidates:named).map(brief),reason:status==='RESOLVED'?(exact.length?'canonical-id':'unique-compatible-alias'):status==='AMBIGUOUS'?'Author must specify the intended subtype':status==='INCOMPATIBLE'?'Known name lacks requested type, category or capabilities':'No exact reusable asset or alias; create asset or explicitly revise intent'});
}
// Script scanning produces proposals, not decisions. Ambiguous, negated and
// figurative mentions still need an author to confirm whether they are visible.
export function proposeVisualRequests(text){
 if(typeof text!=='string'||text.length>20000)throw new TypeError('Bounded visual description expected');
 const words=clean(text).split(' ').filter(Boolean),terms=new Map();
 for(const a of inventory)for(const t of a.terms){if(!terms.has(t))terms.set(t,[]);terms.get(t).push(brief(a));}
 const max=Math.max(...[...terms.keys()].map(x=>x.split(' ').length)),out=[];
 for(let i=0;i<words.length;){let match=null;for(let len=Math.min(max,words.length-i);len>0;len--){const phrase=words.slice(i,i+len).join(' ');if(terms.has(phrase)){match={phrase,startWord:i,endWord:i+len,candidates:terms.get(phrase),requiresAuthorReview:true};break;}}
  if(match){out.push(match);i=match.endWord;}else i++;
 }
 return freeze(out);
}
const compiled=new WeakSet(),shots=new WeakSet();
export function compileAssetSelection(story){
 if(!story||!Array.isArray(story.shots))throw new TypeError('Storyboard shots required');
 const seen=new Set(),entities=new Map(),results=[];
 for(const shot of story.shots){
  if(!shot.assetSelection)continue;
  const s=shot.assetSelection;
  if(!validId(shot.id)||seen.has(shot.id)||s.version!==1||!Array.isArray(s.requirements)||!s.requirements.length||s.requirements.length>32)throw new TypeError('Invalid assetSelection declaration');
  seen.add(shot.id);const ids=new Set(),rows=[];
  for(const req of s.requirements){
   let r=resolveVisualRequest(req);if(ids.has(r.id))throw new Error('Duplicate asset request '+r.id);ids.add(r.id);
   if(r.status==='RESOLVED'&&r.entity){
    const prior=entities.get(r.entity);
    if(prior&&prior!==key(r.selected))r=freeze({...r,status:'CONTINUITY_CONFLICT',selected:null,reason:'Persistent entity previously resolved to '+prior});
    else entities.set(r.entity,key(r.selected));
   }
   rows.push(r);
  }
  const gaps=rows.filter(r=>r.status!=='RESOLVED'),status=gaps.some(r=>r.required)?'BLOCKED':gaps.length?'REVIEW':'PASS';
  const plan=freeze({id:shot.id,status,requests:rows,gaps,proposals:proposeVisualRequests(s.visualIntent??shot.line??'')});
  shots.add(plan);results.push(plan);
 }
 const status=results.some(s=>s.status==='BLOCKED')?'BLOCKED':results.some(s=>s.status==='REVIEW')?'REVIEW':results.length?'PASS':'NOT_APPLICABLE';
 const p=freeze({schema:'aitrends.asset-selection.v1',status,shots:results,inventoryCount:inventory.length,limitations:['Only registered assets and exact reviewed aliases; script mentions are proposals, never automatic approval.','Native layout adapter renders registered transport, architecture, furniture and world props. Legacy location, held-prop and procedural entries still require authored adapters.']});
 compiled.add(p);return p;
}
export function getSelectedShot(plan,id){
 if(!compiled.has(plan))throw new TypeError('Use a compiled selection plan');
 const shot=plan.shots.find(s=>s.id===id);if(!shot)throw new Error('No asset selection for '+id);
 if(shot.status!=='PASS')throw new Error('Asset selection requires resolution: '+id+' '+shot.gaps.map(g=>g.id+':'+g.status).join(', '));
 return shot;
}
export function selectedRequest(shot,id){
 if(!shots.has(shot)||shot.status!=='PASS')throw new Error('Resolved asset selection shot required');
 const r=shot.requests.find(x=>x.id===id);if(!r||r.status!=='RESOLVED')throw new Error('Unresolved asset request '+id);return r;
}
