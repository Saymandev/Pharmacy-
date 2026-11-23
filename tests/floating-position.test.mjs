import test from 'node:test';import assert from 'node:assert/strict';
import {floatingPosition} from '../src/components/ui/floating-position.ts';
test('popup follows its trigger, clamps the right edge and measures actual height before flipping',()=>{
 const viewport={width:1366,height:768};
 const below=floatingPosition({left:500,right:580,top:210,bottom:250},viewport,{width:310,height:230});assert.equal(below.left,500);assert.equal(below.top,257);
 const above=floatingPosition({left:1280,right:1350,top:700,bottom:740},viewport,{width:310,height:190,align:'end'});assert.equal(above.left,1040);assert.equal(above.top,503);assert(above.top+190<700);
});
test('small viewport and long popup stay bounded and use internal scrolling',()=>{
 for(const viewport of [{width:320,height:568},{width:390,height:320},{width:768,height:500}]){
  const value=floatingPosition({left:viewport.width-70,right:viewport.width-12,top:120,bottom:160},viewport,{width:760,height:900});
  assert(value.left>=12);assert(value.width<=viewport.width-24);assert(value.left+value.width<=viewport.width-12);assert(value.top>=12);assert(value.top+Math.min(value.maxHeight,900)<=viewport.height-12);assert(value.maxHeight<900);
 }
});
