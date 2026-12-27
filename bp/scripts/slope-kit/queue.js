export function gradeQueue(vectors,radius,{budget=12,idleLimit=1024,maxMillis=Infinity,now=Date.now}={}){
 const urgent=new Map(),idle=new Map();
 const key=(d,p)=>d+'|'+p.x+','+p.y+','+p.z;
 const add=(d,p,long,high)=>{
  const k=key(d,p),old=urgent.get(k);
  if(old){old.long||=long;return;}
  if(high){idle.delete(k);urgent.set(k,{d,p,long});return;}
  if(idle.has(k)||idle.size>=idleLimit)return;
  idle.set(k,{d,p,long});
 };
 const offsets=[[0,0],...Array.from({length:radius},(_,i)=>vectors.map(([x,z])=>[x*(i+1),z*(i+1)])).flat()];
 function refresh(d,p){
  for(const [x,z] of offsets)for(const y of [0,1,-1])add(d,{x:p.x+x,y:p.y+y,z:p.z+z},true,true);
 }
 return {
  refresh, probe:(d,p,long=false)=>add(d,p,long,false),
  get size(){return urgent.size+idle.size;},
  drain(fn){
   const deadline=now()+maxMillis;
   for(let i=0;i<budget&&(i===0||now()<deadline);i++){
    const next=urgent.size?urgent:idle,entry=next.entries().next();
    if(entry.done)break;
    const [k,task]=entry.value;next.delete(k);fn(task);
   }
  }
 };
}
