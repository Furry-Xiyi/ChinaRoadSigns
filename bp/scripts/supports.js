import {neighborAffects,isEmptySupportId,withSupportReads,memoBlock,clearSupportReads} from './support-cache.js';
import {postGround} from './post-slope.js';
import {deferMount} from './defer.js';
import {BlockPermutation} from "@minecraft/server";
import {POST,RECESSED_POST,isPost,reseatPost} from "./post-slope.js";
// Neighbour decisions use block IDs, never another block's derived profile.
// North, east, south, west. Model +X points west. Metadata survives rotations.
const facingKey="minecraft:cardinal_direction";
const names=["north","east","south","west"];
const offsets=[[0,-1],[1,0],[0,1],[-1,0]];
const rod=b=>isPost(b.typeId)||b.typeId==="xysign:arm";
// City1 2026.1226 shared rod IDs store their actual profile in a 15-column table.
// Rear supports never become City5 posts or invite side branches.
const signalIds=new Set(["ct:pole","ct:pole_slope_foot"]);
const armSlots=i=>Number.isInteger(i)&&((i>=64&&i<=91)||(i>=92&&i<=111&&(i-96)%5===0)||(i>=112&&i<=119));
export const isSignalSupport=id=>signalIds.has(id);
const rearPost=b=>rod(b)||isSignalSupport(b.typeId);
function signalSeat(t){
 const perm=t.permutation,g=perm.getState('ct:rod_group'),i=perm.getState('ct:rod_index');
 if(Number.isInteger(g)&&Number.isInteger(i))return armSlots(g*15+i)?9:8;
 const profile=perm.getState('ct:pole_profile');
 return (profile==='arm')?9:8;
}
const sign=b=>b.typeId.startsWith("xysign:")&&!rod(b);
const part=b=>rod(b)||sign(b);
const facing=b=>b.typeId==='xysign:arm'?(b.permutation.getState('xysign:axis')??0):names.indexOf(b.permutation.getState(facingKey));
const outside={typeId:"minecraft:air",isAir:true,isSolid:false};
function neighbour(b,x,y,z){
 try{
  const p={x:b.x+x,y:b.y+y,z:b.z+z};
  const t=memoBlock(b.dimension,p,()=>b.dimension.getBlock(p));
  if(t?.isValid!==false&&t)return t;
 }catch(e){
  if(!/bound|height|unloaded|invalid/i.test(String(e)))throw e;
 }
 if(y){
  const range=b.dimension.heightRange;
  if(range&&(b.y+y<range.min||b.y+y>=range.max))return outside;
 }
 // At a chunk boundary keep the last intact pose until both chunks load.
 return undefined;
}
const side=(b,i)=>neighbour(b,offsets[i][0],0,offsets[i][1]);
function rear(b){
 const f=facing(b);
 return f<0?undefined:side(b,(f+2)%4);
}
const panelId="xysign:panel";
const isPanel=b=>b?.typeId===panelId;
export function panelEdges(b){
 const f=facing(b);if(f<0)return undefined;
 const left=side(b,(f+1)%4),right=side(b,(f+3)%4);
 if(!left||!right)return undefined;
 const match=n=>isPanel(n)&&facing(n)===f;
 return (match(left)?0:1)|(match(right)?0:2);
}
function shaftMember(t){
 if(rod(t))return true;
 if(!sign(t))return false;
 const r=rear(t);
 return !(r&&rearPost(r))&&!(isPanel(t)&&t.permutation.getState("xysign:flush"));
}
function fitPanel(b){
 const f=facing(b);
 if(f<0)return false;
 const boards=[b];
 for(const direction of [-1,1]){
  const [dx,dz]=offsets[(f+direction+4)%4];
  for(let step=1;step<=16;step++){
   const n=neighbour(b,dx*step,0,dz*step);
   if(!n)return undefined;
   if(!isPanel(n)||facing(n)!==f)break;
   boards.push(n);
   if(boards.length>16)return false;
  }
 }
 let mount=false;
 for(const n of boards){
  const t=rear(n);
  if(!t)return undefined;
  if(rearPost(t))mount=true;
  else if(!isEmptySupportId(t.typeId)&&!t.isAir&&!t.isLiquid)return false;
 }
 return mount;
}
function fitsCrossbar(b,holder){
 const a=neighbour(holder,0,1,0),d=neighbour(holder,0,-1,0);
 if(!a||!d)return undefined;
 if(shaftMember(a)||shaftMember(d)||(!isEmptySupportId(d.typeId)&&(!!postGround(d)||d.isSolid)))return false;
 if(holder.typeId==="xysign:arm")return true;
 const f=facing(b);
 // If this is the end of an existing cross arm rather than an isolated
 // post, its tube occupies the centre strip at y=8.
 const around=[(f+1)%4,(f+2)%4,(f+3)%4].map(i=>side(holder,i));
 if(around.some(t=>!t))return undefined;
 return around.some(t=>rod(t));
}
function vertical(b){
 const a=neighbour(b,0,1,0),d=neighbour(b,0,-1,0);
 if(!a||!d)return;
 return {up:shaftMember(a),down:shaftMember(d),ground:!part(d)&&!isEmptySupportId(d.typeId)&&(!!postGround(d)||(d.isSolid??(!d.isAir&&!d.isLiquid))),a,d};
}
// A panel has a continuous cross rail. A plate supported vertically is already
// mounted and does not invite branches from independent nearby posts.
function port(t,from){
 if(rod(t))return true;
 if(!sign(t))return false;
 const local=(from-facing(t)+4)%4;
 // Only the left/right rail reaches the neighboring cell. Reject false rear joints.
 if(isPanel(t)){
  if(local!==1&&local!==3)return false;
  const flush=fitPanel(t);
  return flush===undefined?undefined:!flush;
 }
 if(local===0||local===2)return false;
 const behind=rear(t);
 if(!behind)return undefined;
 if(rearPost(behind))return false;
 const v=vertical(t);
 return v&&!v.up&&!v.down;
}
export function resolveSupport(b){
 if(!part(b))return;
 if(isPanel(b)){
  const flush=fitPanel(b);
  const edges=panelEdges(b);
  return flush===undefined||edges===undefined?undefined:{flush,edges};
 }
 const v=vertical(b);
 if(!v)return;
 const {up,down,ground,d}=v;
 if(!rod(b)){
  const holder=rear(b);
  if(!holder)return;
  if(isSignalSupport(holder.typeId))return {mount:signalSeat(holder)};
  if(rod(holder)){
   const arm=fitsCrossbar(b,holder);
   return arm===undefined?undefined:{mount:arm?7:6};
  }
  if(up||down)return {mount:up?(down||ground?1:2):0};
  // Side seats stay centred; direct rear seats are handled above.
  const f=facing(b);
  let mask=0;
  for(const [i,bit] of [[3,1],[1,2]]){
   const t=side(b,(f+i)%4);
   if(!t)return;
   if(rod(t))mask|=bit;
  }
  return {mount:mask?2+mask:0};
 }
 let links=0;
 for(let i=0;i<4;i++){
  const t=side(b,i);
  if(!t)return;
  const joined=port(t,(i+2)%4);
  if(joined===undefined)return;
  if(joined)links|=1<<i;
 }
 let profile;
 if(up&&down)profile="middle";
 else if(up)profile=links&&!ground?"rise":"base";
 else if(down)profile=links&&sign(d)?"drop":"top";
 else if(!ground&&(links!==0||b.typeId==="xysign:arm"))profile="arm";
 else profile="solo";
 // Isolated legacy arms keep their old placement axis.
 if(profile==="arm"&&!links)links=facing(b)%2?5:10;
 return {profile,links};
}
export function refreshSupport(b){return withSupportReads(()=>refreshSupportNow(b));}
function refreshSupportNow(b){
 const changes=resolveSupport(b);
 if(!changes)return;
 if(isPost(b.typeId)&&reseatPost(b,neighbour(b,0,-1,0),changes,(id,states)=>BlockPermutation.resolve(id,states))){clearSupportReads();return;}
 let p=b.permutation,changed=false;
 for(const [k,value] of Object.entries(changes)){
  const state="xysign:"+k;
  if(p.getState(state)===value)continue;
  p=p.withState(state,value);changed=true;
 }
 if(changed){b.setPermutation(p);clearSupportReads();}
}
export function registerSupports(registry,onRefresh=()=>{}){
 registry.registerCustomComponent("xysign:structure",{
  beforeOnPlayerPlace(e){
   if(e.permutationToPlace.type.id==='xysign:arm'){
    const yaw=e.player?.getRotation?.()?.y;
    if(Number.isFinite(yaw))e.permutationToPlace=e.permutationToPlace.withState('xysign:axis',Math.abs(Math.floor(yaw/90+.5))%2);
    return;
   }
   if(e.permutationToPlace.type.id===RECESSED_POST){
    const face=e.permutationToPlace.getState(facingKey);
    e.permutationToPlace=BlockPermutation.resolve(POST,{[facingKey]:names.includes(face)?face:"north"});
    return;
   }
   const i=names.indexOf(String(e.face).toLowerCase());
   if(i<0||rod({typeId:e.permutationToPlace.type.id}))return;
   const behind=side(e.block,(i+2)%4);
   const existing=isPanel(behind)?facing(behind):-1;
   // Snap side additions to the installed row, not the player's current view.
   if(e.permutationToPlace.type.id===panelId&&existing>=0&&((existing-i+4)%2===1)){
    e.permutationToPlace=e.permutationToPlace.withState(facingKey,names[existing]);return;
   }
   if(behind&&rearPost(behind))e.permutationToPlace=e.permutationToPlace.withState(facingKey,names[i]);
  },
  onNeighborChanged(e){if(neighborAffects(e,5,postGround))deferMount(e.block);},
  onNamedTick(e){
   if(e.name!=='xy_city_refresh'||!e.isMine())return;
   const block=e.block;
   refreshSupport(block);onRefresh(block);
  },
  onTick({block}){refreshSupport(block);onRefresh(block);}
 });
}

export function refreshPlacement(b){
 const targets=[b];
 for(const [x,z] of offsets)targets.push(neighbour(b,x,0,z));
 for(const y of [-1,1]){
  const t=neighbour(b,0,y,0);
  targets.push(t);
  if(t&&sign(t))for(const [x,z] of offsets)targets.push(neighbour(t,x,0,z));
 }
 for(const t of targets)if(t&&part(t))refreshSupport(t);
}


