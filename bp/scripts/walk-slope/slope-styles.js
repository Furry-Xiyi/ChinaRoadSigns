
import {FOLD_MASKS,SPAN_LIMIT} from '../slope-kit/terrain.js';
import {WALK_STYLES} from './walk-styles.js';
export const POSE='xychannel:walk_pose',LAYERS='xychannel:walk_layers';
export const WALK_PROFILE=Object.freeze({rise:4,span:3,foldRise:1});
export const shapes=(layer,profile={rise:11,span:SPAN_LIMIT,foldRise:11})=>{
 const poses=[{}];
 for(let d=1;d<=4;d++)for(let rise=1;rise<=Math.min(12-layer,profile.rise);rise++)poses.push({dir:d,rise});
 for(let span=2;span<=profile.span;span++)for(let segment=0;segment<span;segment++)
  for(let dir=1;dir<=4;dir++)poses.push({dir,rise:1,span,segment});
 for(const mask of FOLD_MASKS)for(let rise=1;rise<=Math.min(12-layer,profile.foldRise);rise++)poses.push({mask,rise});
 return poses;
};
export function gradeKey({dir=0,rise=0,mask=0,span=0,segment=0}){
 return [dir,rise,mask,span,segment].join('/');
}
const seamGroup=(r)=>r.facing?[0,1]:[0];
export const FAMILIES=WALK_STYLES.flatMap(row=>seamGroup(row).map(axis=>({id:row.id,axis,stem:row.id+'_s'+axis})));
export const table=Array.from({length:8},(_,i)=>shapes(i+1,WALK_PROFILE));
const ix=table.map(poses=>new Map(poses.map((p,j)=>[gradeKey(p),j])));
const indexes=new Map(FAMILIES.map(f=>[f.stem,f]));
const stock=new Map(WALK_STYLES.map(s=>[s.id,s]));
export function decodeWalk(b){
 const id=b?.typeId;if(!id)return;
 const p=b.permutation;
 if(stock.has(id)){
  const layer=p.getState(LAYERS);
  const side=stock.get(id).facing?p.getState('minecraft:cardinal_direction'):null;
  return layer>=1&&layer<=8?{id,layer,axis:+(side==='east'||side==='west'),grade:{}}:undefined;
 }
 const m=/^(xychannel:walk_[a-z_]+_s[01])_(\d)_(\d+)$/.exec(id);
 if(!m)return;
 const f=indexes.get(m[1]);if(!f)return;
 const layer=+m[2],bucket=+m[3],v=p.getState(POSE),grade=table[layer-1]?.[16*bucket+v];
 if(!grade||!Number.isInteger(v)||v<0||v>15)return;
 return {id:f.id,axis:f.axis,layer,grade};
}
export function walkPermutation({id,layer,axis},grade){
 const n=ix[layer-1]?.get(gradeKey(grade))??0;
 if(n===0){
  return {id,states:{[LAYERS]:layer,...(stock.get(id)?.facing?{'minecraft:cardinal_direction':axis?'east':'north'}:{})}};
 }
 return {id:id+'_s'+axis+'_'+layer+'_'+Math.floor(n/16),states:{[POSE]:n%16}};
}
export const isWalkID=id=>stock.has(id)||/^xychannel:walk_[a-z_]+_s[01]_[1-8]_\d+$/.test(id);
