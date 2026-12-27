// City5 on-demand sign lettering. Physical panel blocks own placement and
// collision; the actor adds pigment only, one actor per authored text run.
const ns="xysign:", panel=ns+"panel", overlay=ns+"panel_ink", owner=ns+"ink_owner";
const face="minecraft:cardinal_direction", flush=ns+"flush";
const directions={north:[-1,0],south:[1,0],east:[0,-1],west:[0,1]};
const yaw={north:180,east:-90,south:0,west:90};
const prop=i=>ns+"glyph_"+i;
const coord=p=>[p.x,p.y,p.z].join("_");
export const panelKey=b=>ns+b.dimension.id+":"+coord(b);
const invalid=e=>/unloaded|invalid|bound|height/i.test(String(e));
const at=(dimension,location)=>{try{return dimension.getBlock(location);}catch(e){if(!invalid(e))throw e;}};
export function panelTile(b,i){
 const direction=directions[b.permutation.getState(face)];
 if(!direction)return;
 return at(b.dimension,{x:b.x+i*direction[0],y:b.y,z:b.z+i*direction[1]});
}
const LEFT="↑←→↖↗↔", RIGHT=" P✈";
export function panelText(cfg){
 if(!Array.isArray(cfg)||![5,6].includes(cfg.length)||cfg.some(x=>typeof x!=="string"))return;
 const [name,col,sym,layout,dir,mode]=cfg;
 const compact=mode==="compact";
 if(cfg.length===6&&!compact)return;
 if(!name.trim()||!/^[01]$/.test(col)||!/^[012]$/.test(sym)||!/^[01]$/.test(layout)||!(compact?/^[0-6]$/:/^[0-5]$/).test(dir))return;
 const a=dir==="6"?"":LEFT[dir],s=compact&&sym==="0"?"":RIGHT[sym];
 const text=layout==="0"?a+name+s:s+name+a;
 return text.length<=16?text:undefined;
}

function positionFromKey(d,k){
 const prefix=ns+d.id+":";
 if(typeof k!=="string"||!k.startsWith(prefix))return;
 const a=k.slice(prefix.length).split("_").map(Number);
 if(a.length===3&&a.every(Number.isInteger))return {x:a[0],y:a[1],z:a[2]};
}

// Legacy .32 DDUI-authored runs already store the complete string and the
// root/tile relationship as world dynamic properties. The old native a/b/c/d
// fields are not needed. Raw setblock-created glyph states lacked this data.
export function readPanelRun(world,d,k,glyphs){
 const loc=positionFromKey(d,k);
 if(!loc)return null;
 const value=world.getDynamicProperty(k);
 if(typeof value!=="string"||!value.startsWith("["))return null;
 let parsed;try{parsed=JSON.parse(value);}catch{return null;}
 const text=panelText(parsed);
 if(!text)return null;
 const head=at(d,loc);
 if(!head)return undefined; // do not erase on incomplete chunk load
 if(head.typeId!==panel)return null;
 const heading=head.permutation.getState(face);
 if(!(heading in directions))return null;
 const slots=new Array(16).fill(0);
 const blueGreen=Number(parsed[1]);
 const tiles=[];
 for(let i=0;i<text.length;i++){
  const t=panelTile(head,i);
  if(!t)return undefined;
  if(t.typeId!==panel||t.permutation.getState(face)!==heading||
     world.getDynamicProperty(panelKey(t))!==(i?k:value))return null;
  const n=glyphs.get(text[i]);
  if(n===undefined)return null;
  tiles.push(t);
  // 0 never renders; all other values encode the original atlas glyph and
  // this particular block's flush offset independently.
  slots[i]=text[i]===" "?0:(n+1)*2+Number(Boolean(t.permutation.getState(flush)));
 }
 return {slots,heading,tiles,blueGreen,loc:{x:loc.x+.5,y:loc.y,z:loc.z+.5}};
}
export function panelDisplay(world,system,chars){
 const glyphs=new Map([...chars].map((c,i)=>[c,i]));
 const live=new Map(),pending=new Map();
 let armed=false;
 function remove(e){try{if(e?.isValid)e.remove();}catch(err){if(!invalid(err))throw err;}}
 function forget(k){
  pending.delete(k);
  const row=live.get(k);live.delete(k);remove(row?.e);
 }
 function take(d,k,loc){
  const current=live.get(k);
  if(current?.e?.isValid)return current;
  // Reuse persistent actors when returning to a chunk or after reload.
  // Query only beside an authored root, never over the world at large.
  const found=d.getEntities({type:overlay,location:loc,maxDistance:.35})
    .filter(e=>e.getDynamicProperty(owner)===k);
  const e=found.shift()??d.spawnEntity(overlay,loc);
  for(const duplicate of found)remove(duplicate);
  e.setDynamicProperty(owner,k);
  const row={e,d,k,signature:null};
  live.set(k,row);return row;
 }
 function reconcile(d,k){
  const run=readPanelRun(world,d,k,glyphs);
  if(run===undefined)return; // retry through support ticks on chunk load
  if(!run){forget(k);return;}
  // Pre-.32 saved worlds may default color when resolving removed states;
  // authoritative DDUI metadata restores it with the same physical ID.
  for(const t of run.tiles){
   const p=t.permutation;
   if(p.getState(ns+"color")!==run.blueGreen)t.setPermutation(p.withState(ns+"color",run.blueGreen));
  }
  const row=take(d,k,run.loc);
  const signature=[run.heading,...run.slots].join(",");
  if(row.signature===signature)return;
  for(let i=0;i<16;i++)row.e.setProperty(prop(i),run.slots[i]);
  row.e.setRotation({x:0,y:yaw[run.heading]});
  row.signature=signature;
 }
 function step(){
  const start=Date.now(),limit=4;
  let n=0;
  for(const [k,d] of pending){
   pending.delete(k);
   try{reconcile(d,k);}catch(err){if(!invalid(err))console.warn("xysign lettering: "+String(err));}
   if(++n>=limit||Date.now()-start>=3)break;
  }
  if(pending.size)system.run(step);
  else armed=false;
 }
 function enqueue(d,k){
  if(!positionFromKey(d,k))return;
  if(pending.size>=512&&!pending.has(k))return; // future block ticks retry
  pending.set(k,d);
  if(!armed){armed=true;system.run(step);}
 }
 function touch(b){
  if(b?.typeId!==panel)return;
  const raw=world.getDynamicProperty(panelKey(b));
  if(typeof raw==="string")enqueue(b.dimension,raw.startsWith("[")?panelKey(b):raw);
 }
 // A small budget audits previously loaded actors for /fill and other
 // non-player removals. It does no block/actor search of unpainted scenery.
 system.runInterval(()=>{
  for(let i=0;i<8;i++){
   const row=live.values().next().value;
   if(!row)break;
   live.delete(row.k);
   if(!row.e.isValid)continue;
   live.set(row.k,row);enqueue(row.d,row.k);
   if(i+1>=live.size)break;
  }
 },47);
 world.afterEvents.entityLoad?.subscribe(({entity:e})=>{
  if(e.typeId!==overlay)return;
  system.run(()=>{
   try{
    if(!e.isValid)return;
    const k=e.getDynamicProperty(owner);
    if(!positionFromKey(e.dimension,k)){remove(e);return;}
    const registered=live.get(k);
    if(registered?.e?.isValid&&registered.e.id!==e.id){remove(e);return;}
    if(registered?.e?.id!==e.id)live.set(k,{e,d:e.dimension,k,signature:null});
    enqueue(e.dimension,k);
   }catch(err){if(!invalid(err))console.warn("xysign lettering load: "+String(err));}
  });
 });
 return {touch,forget};
}
