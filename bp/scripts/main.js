import "./xiyicity-manual/manual.js";
import {registerSupports,refreshPlacement,isSignalSupport} from "./supports.js";
import {world,system} from "@minecraft/server";
import {CustomForm,ObservableString} from "@minecraft/server-ui";
import {panelDisplay,panelText,panelTile} from "./panel_runtime.js";
import {chars,options} from "./data.js";
const ns="xysign:", panel=ns+"panel", face="minecraft:cardinal_direction";
const key=b=>ns+b.dimension.id+":"+[b.x,b.y,b.z].join("_");
const read=b=>world.getDynamicProperty(key(b));
const tr=k=>({translate:ns+k});
const busy=new Set();
const lettering=panelDisplay(world,system,chars);

const tile=panelTile;
function paint(b,cfg,old,report=()=>{}){
 const text=panelText(cfg);
 if(!text){report(tr("panel_invalid"));return false;}
 const unknown=[...text].find(c=>!chars.includes(c));
 if(unknown){report({translate:ns+"panel_glyph",with:[unknown]});return false;}
 const col=cfg[1];
 const root=key(b),changes=[];
 const prev=old?panelText(JSON.parse(old)):undefined;
 for(let i=0;i<Math.max(text.length,prev?.length??0);i++){
  const t=tile(b,i);
  if(t?.typeId!==panel||t.permutation.getState(face)!==b.permutation.getState(face)){
   if(i>=text.length)continue;
   report({translate:ns+"panel_tiles",with:[String(text.length),String(i)]});return false;
  }
  const before=read(t);
  if(i===0?before!==old:before&&before!==root){
   if(i>=text.length)continue;
   report(tr("panel_occupied"));return false;
  }
  const p=t.permutation;
  changes.push([t,p.withState(ns+"color",i<text.length?Number(col):0),i===0?JSON.stringify(cfg):i<text.length?root:undefined,t.permutation,before]);
 }
 try{
  for(const [t,p,v] of changes){t.setPermutation(p);world.setDynamicProperty(key(t),v);}
 }catch(e){
  for(const [t,,,p,v] of changes){t.setPermutation(p);world.setDynamicProperty(key(t),v);}
  throw e;
 }
 lettering.touch(b);
 return true;
}
function detach(b){
 const k=read(b);
 if(!k)return;
 const root=k.startsWith("[")?key(b):k;
 const old=world.getDynamicProperty(root);
 if(old?.startsWith("[")){
  const [x,y,z]=root.split(":").pop().split("_").map(Number);
  for(let i=1;i<(panelText(JSON.parse(old))?.length??0);i++)
   for(const [dx,dz] of [[i,0],[-i,0],[0,i],[0,-i]]){
    const id=key({dimension:b.dimension,x:x+dx,y,z:z+dz});
    if(world.getDynamicProperty(id)===root)world.setDynamicProperty(id,undefined);
   }
 }
 world.setDynamicProperty(root,undefined);
 world.setDynamicProperty(key(b),undefined);
 lettering.forget(root);
}
const held=p=>p.getComponent("minecraft:equippable")?.getEquipment("Mainhand")?.typeId===ns+"wrench";
async function edit(b,p){
 if(!held(p)){p.sendMessage(tr("tool"));return;}
 const id=p.id,type=b.typeId,k=type.split(":")[1],old=read(b);
 if(busy.has(id))return;
 if(old&&!old.startsWith("[")){p.sendMessage(tr("bad"));return;}
 busy.add(id);
 try{
  const form=new CustomForm(p,{translate:"tile."+type+".name"}).closeButton();
  let change,reason;
  const heading=k=>form.label({rawtext:[{text:"§l"},tr(k),{text:"§r"}]});
  const divider=()=>{form.spacer();form.divider();form.spacer();};
  form.spacer();
  function button(label,fn){form.button(label,()=>{change=fn;form.close();});}
  if(type===panel){
   const previous=old?JSON.parse(old):undefined;
   const fields=(previous?previous.slice(0,5):["长安街","0","0","0","6"]).map(v=>new ObservableString(v,{clientWritable:true}));
   heading("ddui_content");
   form.textField(tr("name"),fields[0]);
   divider();
   heading("ddui_appearance");
   ["color","symbol","layout","arrow_optional"].forEach((k,i)=>form.textField(tr(k),fields[i+1]));
   divider();
   heading("ddui_commit");
   button(tr("save"),()=>paint(b,[...fields.map(f=>f.getData()),"compact"],old,v=>{reason=v;}));
  }else{
   heading("ddui_select_value");
   form.label(tr("ddui_value_immediate"));
   divider();
   const current=b.permutation.getState(ns+"value");
   options[k].forEach((v,i)=>button({rawtext:[{text:i===current?"● ":""},k==="lane"?tr(v):{text:v+" "+({height:"m",width:"m",weight:"t"}[k]??"km/h")}]},()=>{
    b.setPermutation(b.permutation.withState(ns+"value",i));return true;
   }));
  }
  await form.show();
  if(change&&p.isValid){
   const ok=b.isValid&&b.typeId===type&&held(p)&&p.dimension.id===b.dimension.id&&Math.hypot(p.location.x-b.x,p.location.y-b.y,p.location.z-b.z)<9&&change();
   p.sendMessage(ok?tr("ok"):reason??tr("bad"));
  }
 }finally{busy.delete(id);}
}
system.beforeEvents.startup.subscribe(({blockComponentRegistry:r})=>{
 registerSupports(r,lettering.touch);
 r.registerCustomComponent(ns+"edit",{
  onPlayerInteract({block,player}){if(player&&held(player))edit(block,player).catch(e=>console.warn(String(e)));},

 });
});
world.afterEvents.playerBreakBlock.subscribe(({block,brokenBlockPermutation})=>{
 if(brokenBlockPermutation.type.id===panel)detach(block);
 if(brokenBlockPermutation.type.id.startsWith(ns)||isSignalSupport(brokenBlockPermutation.type.id))refreshPlacement(block);
});
world.afterEvents.playerPlaceBlock.subscribe(({block})=>{
 if(block.typeId===panel)detach(block);
 if(block.typeId.startsWith(ns)||isSignalSupport(block.typeId))refreshPlacement(block);
});
