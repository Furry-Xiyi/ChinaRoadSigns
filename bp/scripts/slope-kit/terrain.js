export const VECTORS=[[0,-1],[1,0],[0,1],[-1,0]];
export const top=(y,layers)=>y*8+layers;
// A single unambiguous one-layer rise is enough, including a two-block ramp.
// Lower/same-height shoulders do not compete, but refuse sharp side jumps or two ascending axes.
export function autoSlope(current,adj,far){
 const up=adj.map((h,i)=>h===current+1?i:-1).filter(i=>i>=0);
 if(up.length!==1)return 0;
 const i=up[0],behind=adj[(i+2)%4];
 if(behind!==null&&behind!==current&&behind!==current-1)return 0;
 if([adj[(i+1)%4],adj[(i+3)%4]].some(h=>h!==null&&h!==current&&h!==current-1))return 0;
 if(far[i]!==null&&far[i]!==current-1&&far[i]!==current+1&&far[i]!==current+2)return 0;
 return i+1;
}
// World height is measured in eighth-block layers. A single sloping face cannot
// have two different uphill directions or end above the collision ceiling (24/16).
export function stackedSlope(y,layers,adj){
 const h=top(y,layers);
 const up=adj.flatMap((v,dir)=>v!==null&&v>h?[{dir:dir+1,rise:v-h}]:[]);
 if(up.length!==1||layers+up[0].rise>12)return {dir:0,rise:0};
 return up[0];
}
export const FOLD_MASKS=Object.freeze([3,5,6,7,9,10,11,12,13,14,15]);
export const foldDirections=mask=>[1,2,3,4].filter(d=>mask&(1<<(d-1)));
// A shared elevation across two or more high edges gives a continuous valley
// of separate planar faces. Different high rims are left alone rather than
// inventing an unsupported edge height across one of the neighboring tiles.
export function foldedGrade(y,layers,adj){
 const h=top(y,layers), higher=adj.map((v,i)=>[i,v==null?null:v-h]).filter(([,r])=>r>0);
 if(higher.length<2||!higher.every(([,r])=>r===higher[0][1])||layers+higher[0][1]>12)return null;
 return {dir:0,rise:higher[0][1],mask:higher.reduce((m,[d])=>m|(1<<d),0)};
}
export const SPAN_LIMIT=6;
export function longRamp(h,sample,max=SPAN_LIMIT){
 const candidates=[];
 for(let dir=0;dir<4;dir++){
  const at=k=>k===0?h:sample(dir,k);
  for(let distance=1;distance<=max;distance++){
   const elevation=at(distance);
   if(elevation===h)continue;
   if(elevation===h+1){
    let span=distance;
    while(span<max&&at(distance-span-1)===h)span++;
    if(span>1)candidates.push({dir:dir+1,rise:1,span,segment:span-distance});
   }
   break;
  }
 }
 return candidates.length===1?candidates[0]:null;
}

/** Cell height and neighbors use layers of 1/8 block. Neighbor directions are N/E/S/W. */
export function selectGrade(y,layers,sample,{scanLong=true}={}){
 const adjacent=VECTORS.map((_,i)=>sample(i,1));
 const fold=foldedGrade(y,layers,adjacent);
 if(fold)return fold;
 const base=stackedSlope(y,layers,adjacent),h=top(y,layers);
 return scanLong&&base.rise<=1&&(base.dir||!adjacent.some(v=>v!==null&&v>h))
  ?longRamp(h,sample)??base:base;
}
const DX=VECTORS.map(([x])=>x),DZ=VECTORS.map(([,z])=>z);
export function slopeSurface({y,layers=8,direction=0,steps=1,span=0,segment=0,mask=0}){
 if(mask){
  const base=y+layers/8,rise=steps/8;
  return {base,rise,dx:0,dz:0,branches:DX.flatMap((dx,i)=>mask&(1<<i)?[{base,rise,dx,dz:DZ[i]}]:[])};
 }
 const valid=Number.isInteger(direction)&&direction>=1&&direction<=4;
 const i=valid?direction-1:-1,rise=!valid?0:span?1/(span*8):steps/8;
 return {base:y+layers/8+(valid&&span?segment/(span*8):0),rise,dx:i<0?0:DX[i],dz:i<0?0:DZ[i]};
}
export function surfaceY(p,x,z){
 if(p.branches?.length)return Math.max(...p.branches.map(q=>surfaceY(q,x,z)));
 const f=p.dx?(p.dx>0?x:1-x):(p.dz?(p.dz>0?z:1-z):0);
 return p.base+p.rise*f;
}
export function touchSurfaces(a,b,axis,intervals=[[0,1]]){
 const x=DX[axis],z=DZ[axis],point=k=>[x?(x>0?1:0):k,z?(z>0?1:0):k];
 const av=(s,k)=>surfaceY(s,...point(k)),bv=(s,k)=>{const [u,v]=point(k);return surfaceY(s,u-x,v-z);};
 const cuts=[];
 for(const [surface,fn] of [[a,av],[b,bv]]){
  const lines=surface.branches??[];
  for(let i=0;i<lines.length;i++)for(let j=0;j<i;j++){
   const start=fn(lines[i],0)-fn(lines[j],0),end=fn(lines[i],1)-fn(lines[j],1);
   if(start*end<0)cuts.push(start/(start-end));
  }
 }
 return intervals.every(([lo,hi])=>[lo,hi,...cuts.filter(k=>k>lo&&k<hi)].every(k=>
  Math.abs(av(a,k)-bv(b,k))<1e-7));
}

export {gradeQueue} from './queue.js';
