import {ItemTypes,system} from '@minecraft/server';
import {CustomForm} from '@minecraft/server-ui';
import {discover} from './registry.js';
const tr=(translate,withArgs)=>withArgs?{translate,with:withArgs}:{translate};
const root='xiyicity.manual';
const perPage=7;
const sections=['features','build','notes'];
const active=new Set();

export function register(registry){
 registry.registerCustomComponent('xiyicity:manual_use_city_5',{onUse({source}){void openBook(source).catch(e=>console.warn(String(e)));}});
}
const gap=ui=>ui.spacer();
function separate(ui){
 gap(ui);
 ui.divider();
 gap(ui);
}
async function select(player,title,body){
 const ui=new CustomForm(player,title).closeButton();
 let next;
 gap(ui);
 body(ui,(label,value)=>ui.button(label,()=>{next=value;ui.close();}));
 await ui.show();
 // Finish closing the current screen before displaying the next one.
 if(next!==undefined)await new Promise(resolve=>system.run(resolve));
 return next;
}
export async function openBook(player){
 if(!player?.isValid||active.has(player.id))return;
 active.add(player.id);
 try{
  let state={page:0};
  while(state&&player.isValid){
   if(state.chapter){
    const ch=root+'.chapter.'+state.chapter;
    state=await select(player,tr(ch+'.title'),(ui,go)=>{
     for(const [i,name] of sections.entries()){
      if(i)separate(ui);
      ui.header(tr(root+'.section.'+name));
      ui.label(tr(ch+'.'+name+'.1'));
      gap(ui);
      ui.label(tr(ch+'.'+name+'.2'));
     }
     separate(ui);
     ui.header(tr(root+'.navigation')); gap(ui);
     go(tr(root+'.index'),{page:state.page});
     gap(ui);
    });
   }else{
    const chapters=discover(ItemTypes.getAll());
    const last=Math.max(0,Math.ceil(chapters.length/perPage)-1);
    const page=Math.min(last,state.page);
    state=await select(player,tr(root+'.title'),(ui,go)=>{
     ui.header(tr(root+'.overview')); gap(ui);
     ui.label(tr(root+(chapters.length?'.intro':'.empty')));
     if(chapters.length){
      separate(ui);
      ui.header(tr(root+'.contents'));
      gap(ui);
      for(const n of chapters.slice(page*perPage,(page+1)*perPage))go(tr(root+'.chapter.'+n+'.title'),{chapter:n,page});
      if(page>0||page<last){
       separate(ui);
       ui.header(tr(root+'.navigation')); gap(ui);
       if(page>0)go(tr(root+'.prev'),{page:page-1});
       if(page<last)go(tr(root+'.next'),{page:page+1});
      }
     }
     separate(ui);
     ui.label(tr(root+'.version'));
     gap(ui);
    });
   }
  }
 }finally{active.delete(player.id);}
}
system.beforeEvents.startup.subscribe(({itemComponentRegistry})=>register(itemComponentRegistry));
