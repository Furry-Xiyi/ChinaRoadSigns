
import {FOLD_MASKS,SPAN_LIMIT} from '../slope-kit/terrain.js';
import {WALK_STYLES} from './walk-styles.js';
export const POSE='xychannel:walk_pose',LAYERS='xychannel:walk_layers';
export const WALK_PROFILE=Object.freeze({rise:4,span:3,foldRise:1});
// Grade codes: flat, four ramp directions, spans 2/3, then folded edges.
// Codes are independent of the layer because all eight layers allow four eighths of rise.
const maskCode=[-1,-1,-1,0,-1,1,2,3,-1,4,5,6,7,8,9,10];
const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export function gradeKey({dir=0,rise=0,mask=0,span=0,segment=0}){
 if(!mask&&valid(dir,1,4)){
  if(!span&&!segment&&valid(rise,1,4))return (dir-1)*4+rise;
  if(rise===1&&valid(span,2,3)&&valid(segment,0,span-1))return (span===2?16:24)+segment*4+dir;
 }
 if(!dir&&!span&&!segment&&rise===1&&valid(mask,3,15)&&maskCode[mask]>=0)return 37+maskCode[mask];
 if(!dir&&!rise&&!mask&&!span&&!segment)return 0;
 return [dir,rise,mask,span,segment].join('/');
}
export function gradeAt(n){
 if(!valid(n,0,47))return;
 if(!n)return {};
 if(n<=16)return {dir:1+((n-1)>>2),rise:1+((n-1)&3)};
 if(n<=36){const span=n<=24?2:3;return {dir:1+((n-1)&3),rise:1,span,segment:(n-(span===2?17:25))>>2};}
 return {mask:FOLD_MASKS[n-37],rise:1};
}
const seamGroup=(r)=>r.facing?[0,1]:[0];
export const FAMILIES=WALK_STYLES.flatMap(row=>seamGroup(row).map(axis=>({id:row.id,axis,stem:row.id+'_s'+axis})));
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
 const layer=+m[2],bucket=+m[3],v=p.getState(POSE),grade=valid(layer,1,8)?gradeAt(16*bucket+v):undefined;
 if(!grade||!Number.isInteger(v)||v<0||v>15)return;
 return {id:f.id,axis:f.axis,layer,grade};
}
export function walkPermutation({id,layer,axis},grade){
 const code=gradeKey(grade),n=valid(layer,1,8)&&Number.isInteger(code)?code:0;
 if(n===0){
  return {id,states:{[LAYERS]:layer,...(stock.get(id)?.facing?{'minecraft:cardinal_direction':axis?'east':'north'}:{})}};
 }
 return {id:id+'_s'+axis+'_'+layer+'_'+Math.floor(n/16),states:{[POSE]:n%16}};
}
export const isWalkID=id=>stock.has(id)||/^xychannel:walk_[a-z_]+_s[01]_[1-8]_\d+$/.test(id);
