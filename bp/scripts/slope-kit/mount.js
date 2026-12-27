import {cachedSample} from '../support-cache.js';
import {FOLD_MASKS,slopeSurface,surfaceY} from './terrain.js';
export const MOUNT_TAG='xiyicity:slope_mount';
export const POINT_TAG='xiyicity:slope_mount_point';
export const EDGE_TAG='xiyicity:slope_mount_edge';
export const FOOT_TAG='xiyicity:slope_mount_foot';
export const isSlopeMount=p=>{
 try{return !!(p?.permutation??p)?.hasTag?.(MOUNT_TAG);}catch{return false;}
};
const int=(n,a,b)=>Number.isInteger(n)&&a<=n&&n<=b;
export function asphaltProfile(block){
 const id=block?.typeId??'',p=block?.permutation, get=k=>p?.getState('crm:'+k);
 if(/^(?:crm:asphalt(?:_old|_curb(?:_old)?)?|crm:m_[a-f0-9]{12})$/.test(id)){
  const layers=get('layers'),direction=get('slope')??0;
  if(int(layers,1,8)&&int(direction,0,4))return {layers,direction,steps:direction?1:0};
 }
 const m=/^crm:ramp_(asphalt|span|fold)_(?:(?:old|curb)_)*([1-8])(?:_([2-6]))?$/.exec(id);
 if(!m)return;
 const [,kind,l,n]=m,layers=+l,steps=get('rise'),direction=get('slope'),mask=get('mask'),span=+n,segment=get('segment');
 if(kind==='asphalt'&&int(direction,1,4)&&int(steps,2,12-layers))return {layers,direction,steps};
 if(kind==='span'&&int(direction,1,4)&&int(span,2,6)&&int(segment,0,span-1))return {layers,direction,steps:1,span,segment};
 if(kind==='fold'&&FOLD_MASKS.includes(mask)&&int(steps,1,12-layers))return {layers,steps,mask};
}
export function sampleSupport(mount,support,decode=asphaltProfile,footprint=[[.5,.5]]){
 if(!isSlopeMount(mount)||!support||!Number.isFinite(support.y))return;
 const profile=decode(support);if(!profile)return;
 return cachedSample(profile,footprint,()=>{
  const surface=slopeSurface({...profile,y:0});
  const levels=footprint.map(([x,z])=>surfaceY(surface,x,z));
  return {low:Math.min(...levels)-1,high:Math.max(...levels)-1,point:surfaceY(surface,.5,.5)-1,profile};
 });
}
export function seatDepth(mount,support,decode,footprint){
 // Seat slightly into the uphill side if the quantized height lies between grid steps.
 const contact=sampleSupport(mount,support,decode,footprint);
 return contact?Math.max(0,Math.min(7,Math.ceil(-8*contact.high-1e-7))):0;
}
