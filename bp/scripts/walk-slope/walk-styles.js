/** Native walkway layer placement; installer accepts bedrock bindings, unit-testable. */
export const LAYERS='xychannel:walk_layers';
export const WALK_STYLES=[
 {name:'pavers_gray',group:'walkways',zh:'灰色水泥方砖人行道',en:'Gray Concrete Paver Sidewalk'},
 {name:'brick_red',group:'walkways',zh:'红色工字砖人行道',en:'Red Running-Bond Brick Sidewalk'},
 {name:'granite_dark',group:'walkways',zh:'深灰花岗岩人行道',en:'Dark Granite Sidewalk'},
 {name:'permeable_gray',group:'walkways',zh:'灰色透水人字砖人行道',en:'Gray Herringbone Sidewalk'},
 {name:'guide_yellow',group:'tactile',zh:'黄色导向条纹盲道',en:'Yellow Tactile Guidance Strips',facing:true},
 {name:'guide_gray',group:'tactile',zh:'灰色导向条纹盲道',en:'Gray Tactile Guidance Strips',facing:true},
 {name:'warning_yellow',group:'tactile',zh:'黄色止步圆点盲道',en:'Yellow Tactile Warning Dots'},
 {name:'warning_gray',group:'tactile',zh:'灰色止步圆点盲道',en:'Gray Tactile Warning Dots'}
].map(p=>({...p,id:'xychannel:walk_'+p.name}));
