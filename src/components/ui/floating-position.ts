type Anchor={left:number;right:number;top:number;bottom:number};
/** Viewport-clamped placement for existing top-layer controls, in CSS pixels. */
export function floatingPosition(anchor:Anchor,viewport:{width:number;height:number},desired:{width:number;height:number;align?:'start'|'end'}){
 const gutter=12,gap=7,width=Math.min(desired.width,Math.max(0,viewport.width-2*gutter));
 const below=Math.max(0,viewport.height-gutter-anchor.bottom-gap),above=Math.max(0,anchor.top-gutter-gap);
 const flip=below<desired.height&&above>below,maxHeight=flip?above:below;
 const height=Math.min(desired.height,maxHeight),start=desired.align==='end'?anchor.right-width:anchor.left;
 const left=Math.max(gutter,Math.min(start,viewport.width-gutter-width));
 const top=Math.max(gutter,Math.min(flip?anchor.top-gap-height:anchor.bottom+gap,viewport.height-gutter-height));
 return {width,left,top,maxHeight};
}
