import {cachedPavement} from './support-cache.js';
import {asphaltProfile,seatDepth} from './slope-kit/mount.js';
import {decodeWalk} from './walk-slope/slope-styles.js';
export const POST='xysign:post', RECESSED_POST='xysign:post_slope_foot';
const PROFILE='xysign:profile',LINKS='xysign:links',SEAT='xysign:slope_seat',FACE='minecraft:cardinal_direction';
export const isPost=id=>id===POST||id===RECESSED_POST;
// Match the 4.6/16-square physical footing; symmetric for all headings.
const lo=.5-2.3/16,hi=.5+2.3/16;
const footprint=[[lo,lo],[lo,hi],[hi,lo],[hi,hi]];
function rawPavement(b){
 const w=decodeWalk(b);
 if(!w)return asphaltProfile(b);
 const {dir=0,rise=0,mask=0,span=0,segment=0}=w.grade;
 return {layers:w.layer,direction:dir,steps:rise,span,segment,mask};
}
export const postGround=b=>cachedPavement(b,rawPavement);
export function reseatPost(block,below,changes,resolve){
 const id=block.typeId,p=block.permutation;
 if(!isPost(id)||!below)return false;
 const {profile,links}=changes;
 const depth=links===0&&(profile==='solo'||profile==='base')
  ?seatDepth(p,below,postGround,footprint):0;
 const next=depth?RECESSED_POST:POST;
 if(id===next){
  if(!depth)return false; // Existing state-only path handles the ordinary mesh.
  if(p.getState(SEAT)===depth&&p.getState(PROFILE)===profile)return true;
 }
 const face=p.getState(FACE);
 const states={[PROFILE]:profile,[LINKS]:links,[FACE]:['north','east','south','west'].includes(face)?face:'north'};
 if(depth)states[SEAT]=depth;
 block.setPermutation(resolve(next,states));
 return true;
}
