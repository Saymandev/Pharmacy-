/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict');
module.exports=()=>{let revision=0,writes=0;const initial={version:1,theme:{palette:'ocean',font:'system',density:'comfortable'},templates:{pos:'cards',receipt:'standard',report:'standard'},publishedAt:'1970-01-01T00:00:00.000Z'};let current=structuredClone(initial),history=[];return {
 handle(req,res,url,body,tenant){if(!url.pathname.startsWith('/api/v1/settings/customization'))return false;const send=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message:status===409?'Customization changed; reload before saving':undefined}));return true;};if(tenant!=='a')return send(403,null);
  if(url.pathname==='/api/v1/settings/customization/eligible'){
   if(req.method!=='GET')return send(405,null);
   const makeOptions=variants=>variants.map((variant,index)=>({id:`approved-${variant}`,name:variant,version:index+1,variant}));
   return send(200,{controlled:true,options:{theme:makeOptions(['pharmacy','ocean','violet','slate']),pos:makeOptions(['cards','list']),receipt:makeOptions(['standard','compact']),report:makeOptions(['standard','dense'])}});
  }
  if(req.method!=='GET'){if(body.revision!==revision)return send(409,null);writes++;const source=req.method==='POST'?history.find(v=>v.version===Number(url.pathname.split('/').pop())):body;history=[current,...history];current={...source,version:current.version+1,publishedAt:new Date().toISOString()};revision++;}return send(200,url.pathname.endsWith('/active')?{configs:{current,history}}:{revision,configs:{current,history}});},
 async verify(page,workspace,upstream){
  const editor=workspace.getByRole('article',{name:'Theme and templates'});
  assert.equal(await page.locator('.shop-access > .shop-preview-notice').count(),0,'active shop tools must not show the obsolete preview warning');
  const publication=editor.locator('footer>span');
  await page.waitForFunction(()=>document.querySelector('.tenant-customization footer>span')?.textContent?.trim()==='Not published');
  if(await page.getByRole('button',{name:'Switch to dark mode'}).count())await page.getByRole('button',{name:'Switch to dark mode'}).click();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  const appearance=await editor.evaluate(node=>({background:getComputedStyle(node).backgroundColor,foreground:getComputedStyle(node).color}));
  assert.notEqual(appearance.background,'rgb(255, 255, 255)','dark-mode editor must not inherit the white generic panel');
  assert.notEqual(appearance.background,appearance.foreground,'editor text must remain distinguishable from its background');
  await editor.getByRole('button',{name:'Violet',exact:true}).click();
  await editor.getByRole('button',{name:'Publish changes',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.dataset.workspacePalette==='violet');
  assert.notEqual((await publication.textContent())?.trim(),'Not published','first publication must replace the empty timestamp');
  await editor.getByText('Version history',{exact:false}).click();
  await editor.getByRole('button',{name:'Restore',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.dataset.workspacePalette==='ocean');
  assert.equal(writes,2);const saves=upstream.filter(v=>v.method!=='GET');assert.equal(saves.length,2);
  assert.ok(saves.every(v=>v.tenant==='a'&&v.path.startsWith('/api/v1/settings/customization')));
  assert.equal(saves[0].body.revision,0);assert.equal(saves[1].body.revision,1);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('PASS customization editor: dark contrast, uninitialized publish date, no stale preview warning, scoped publish, active refresh, restore and mobile overflow.');
 }
};};
