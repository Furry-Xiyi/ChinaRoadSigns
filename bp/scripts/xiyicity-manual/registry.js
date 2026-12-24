export function discover(types){
 const found=new Set();
 for(const type of types){
  const m=/^xiyicity:manual_chapter_([1-9][0-9]{0,2})$/.exec(type.id);
  if(m)found.add(Number(m[1]));
 }
 return [...found].sort((a,b)=>a-b);
}