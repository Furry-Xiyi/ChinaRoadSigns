// Pure, bounded cache: no block references or positions retained across ticks.
const LRU_LIMIT=384;
const caches=new WeakMap();
function lruGet(cache,key,make){
 if(cache.has(key)){const v=cache.get(key);cache.delete(key);cache.set(key,v);return v;}
 const v=make();cache.set(key,v);if(cache.size>LRU_LIMIT)cache.delete(cache.keys().next().value);return v;
}
const profileKey=p=>[p.layers,p.direction??0,p.steps??0,p.mask??0,p.span??0,p.segment??0].join('/');
export function cachedPavement(block,decode){
 const id=block?.typeId??'';
 const p=block?.permutation;
 if(!p||(!id.startsWith('crm:')&&!id.startsWith('xychannel:walk_')))return undefined;
 // Both shipped terrain decoders consume only these native shape states.
 // No type or coordinate cache for unknown blocks.
 const shape=id.startsWith('crm:')?
  ['crm:layers','crm:slope','crm:rise','crm:mask','crm:segment']:
  ['xychannel:walk_layers','xychannel:walk_pose','minecraft:cardinal_direction'];
 const key=id+'/'+shape.map(k=>p.getState(k)??'').join('/');
 let c=caches.get(decode);if(!c){c=new Map();caches.set(decode,c);}
 return lruGet(c,key,()=>{const v=decode(block);return v?Object.freeze({...v}):undefined;});
}
const samples=new Map();
export function cachedSample(profile,footprint,calculate){
 const key=profileKey(profile)+'|'+footprint.map(p=>p.join(',')).join(';');
 return lruGet(samples,key,()=>Object.freeze(calculate()));
}
// Exact no-collision definitions audited against current City3 + shared vehicle pack.
// Do not classify generic crm:m_* as markings: these contain the supporting asphalt.
export function isEmptySupportId(id){
 return typeof id==='string'&&(
  /^(minecraft:(?:air|cave_air|void_air|light_block(?:_\d+)?|water|flowing_water|lava|flowing_lava)|xiyi_santana:beam_light_(?:near|far)|crm:cover_(?:page_(?:[0-6]?\d|70)|grate|power|sewer|storm|telecom)|crm:roadside_(?:inlet_)?(?:old|new))$/.test(id)
 );
}
const relevant={
 4:['xywarn:family','xywarn:fit','xywarn:solar','minecraft:cardinal_direction','ct:pole_links','ct:pole_profile','ct:rod_group','ct:rod_index','minecraft:connection_north','minecraft:connection_east','minecraft:connection_south','minecraft:connection_west'],
 5:['xysign:profile','xysign:links','xysign:flush','xysign:mount','minecraft:cardinal_direction','ct:pole_profile','ct:pole_links','ct:rod_group','ct:rod_index'],
 6:['xylight:profile','xylight:links','xylight:mount','xylight:dir','xylight:stage','xylight:pose','xylight:follow','minecraft:cardinal_direction']
};
const permutationID=p=>p?.type?.id??p?.typeId;
function signature(p,kind,direction,decode,receiver){
 const id=permutationID(p);if(!id)return undefined;
 if(isEmptySupportId(id))return 'empty';
 const road=decode?.({typeId:id,permutation:p});
 if(road)return 'road:'+profileKey(road);
 if(kind===4&&!/^(ct|xywarn|xychannel):/.test(id))return 'empty'; // attach() cannot use other types
 if(kind===6&&direction!=='down'&&!id.startsWith('xylight:'))return 'empty';
 if((kind===4&&/^(ct|xywarn|xychannel):/.test(id))||(kind===5&&/^(ct|xysign):/.test(id))||(kind===6&&id.startsWith('xylight:'))){
  let keys=relevant[kind];
  // Lit state matters only for a strip's upstream electrical continuity.
  if(kind===6&&/^xylight:(median|gallery|canopy)_head$/.test(receiver)&&id.endsWith('_head'))keys=[...keys,'xylight:lit'];
  return id+'/'+keys.map(k=>p.getState(k)??'').join('/');
 }
 // Unknown vanilla/modded blocks may have collision changes in any state.
 // Retain conservative refresh when a full state snapshot is unavailable.
 const states=p.getAllStates?.();
 if(!states)return undefined;
 return id+'/'+JSON.stringify(Object.entries(states).sort(([a],[b])=>a.localeCompare(b)));
}
export function neighborAffects(event,kind,decode){
 try{
  const receiver=event.block?.typeId??'';
  const changes=event.getChanges?.();
  if(!Array.isArray(changes))return true;
  for(const c of changes){
   const dir=String(c.direction??'').toLowerCase();
   if(kind===4&&(dir==='up'||(/^xywarn:(?:stud_|stand$)/.test(receiver)&&dir&&dir!=='down')))continue;
   if(kind===6&&receiver.endsWith('_head')&&dir==='up')continue;
   const a=signature(c.previousPermutation,kind,dir,decode,receiver),b=signature(c.blockPermutation,kind,dir,decode,receiver);
   if(a===undefined||b===undefined||a!==b)return true;
  }
  return false;
 }catch{return true;} // version/edge/unloaded safety fallback
}
// Query memoization lives only within one synchronous calculation; no stale
// neighborhood values survive a setPermutation, /setblock or chunk unload.
let scope;
export function withSupportReads(fn){
 if(scope)return fn();
 scope=new Map();
 try{return fn();}finally{scope=undefined;}
}
export function memoBlock(d,p,read){
 if(!scope)return read();
 const key=d.id+'/'+p.x+'/'+p.y+'/'+p.z;
 if(!scope.has(key))scope.set(key,read());
 return scope.get(key);
}
export function clearSupportReads(){scope?.clear();}
