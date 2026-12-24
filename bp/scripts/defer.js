// Adjacent changes can arrive many times during the same placement or grade update.
export function deferMount(block){
 try{
  if(!block.hasScheduledNamedTick('xy_city_refresh'))block.scheduleNamedTick('xy_city_refresh',1);
 }catch(e){
  if(!/unloaded|invalid|bound/i.test(String(e)))console.warn('[City refresh] '+e);
 }
}