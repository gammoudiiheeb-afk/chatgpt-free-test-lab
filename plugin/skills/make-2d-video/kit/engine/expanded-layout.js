// Native M006 asset placement. Legacy transport layout is unchanged.
import {createExpandedAsset,expandedAssetBounds,expandedAssetAnchor,drawExpandedAsset} from './expanded-assets.js';
import {createLayoutItem} from './scene-layout.js';
export function expandedLayoutAsset(slot,id,zone,options={},layout={}){
 const a=createExpandedAsset(id,options),support=layout.support??'ground';
 if(support==='air'&&a.s.category!=='aircraft')throw new Error('Only an aircraft may use air support');
 if(support==='attached'&&!['prop','furniture'].includes(a.s.category))throw new Error('Only a prop/furniture may use attached support');
 const supportAnchors={};for(const name of layout.supportAnchors??[])supportAnchors[name]=expandedAssetAnchor(a,name);
 const item=createLayoutItem({id:slot,kind:a.s.category,zone,bounds:expandedAssetBounds(a),anchor:expandedAssetAnchor(a,support==='air'?'center':'ground'),support,supportAnchors,attach:layout.attach,protected:layout.protected===true,paint:g=>drawExpandedAsset(g,a)});
 return item;
}
