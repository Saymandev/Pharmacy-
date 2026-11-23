const {setPlatformLanguage,togglePlatformTheme}=require('./platform-ui.helpers.cjs');
/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict');

const date='2026-11-22T00:00:00.000Z';
module.exports=function fixture(){
 const make=(kind,variant,index=1)=>({id:`${kind}-v${index}`,key:`${kind}-standard`,kind,name:`${kind.toUpperCase()} ${variant}`,version:index,revision:1,status:'PUBLISHED',variant,audience:{kind:'ALL',tenantIds:[]},createdAt:date,publishedAt:date});
 const versions=[make('theme','pharmacy'),make('pos','cards'),make('receipt','standard'),make('report','standard')];
 const attempts=new Map(),operations=[];
 function send(res,status,data,message){res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));}
 function handle(req,res,url,body,key){
  const prefix='/api/v1/platform',path=url.pathname;
  if(path===prefix+'/customization-catalog'){
   if(req.method==='GET'){send(res,200,{versions});return true;}
   if(req.method==='POST'){
    if(attempts.has(key)){send(res,200,attempts.get(key));return true;}
    if(!body||typeof body.key!=='string'||body.actorId){send(res,422,null,'Invalid command');return true;}
    const sequence=versions.filter(v=>v.key===body.key&&v.kind===body.kind).length+1;
    const item={id:`${body.kind}-new-${sequence}`,key:body.key,kind:body.kind,name:body.name,version:sequence,revision:1,status:'DRAFT',variant:body.variant,audience:body.audience,createdAt:date,publishedAt:null};
    versions.push(item);operations.push({kind:'draft',key});attempts.set(key,item);send(res,200,item);return true;
   }
  }
  const status=path.match(/^\/api\/v1\/platform\/customization-catalog\/([A-Za-z0-9_-]+)\/status$/);
  if(status&&req.method==='POST'){
   if(attempts.has(key)){send(res,200,attempts.get(key));return true;}
   const item=versions.find(v=>v.id===status[1]);
   if(!item||item.revision!==body?.revision||item.status==='RETIRED'){send(res,409,null,'Version conflict');return true;}
   item.status=body.status;item.revision++;item.publishedAt=item.publishedAt??date;operations.push({kind:'status',key});attempts.set(key,item);send(res,200,item);return true;
  }
  return false;
 }
 async function verify(page,requests,errors){
  const nav=page.getByRole('navigation',{name:'Platform navigation'});
  await nav.getByRole('button',{name:'Themes & templates',exact:true}).click();
  await page.getByRole('heading',{name:'Themes & templates',exact:true}).waitFor();
  await page.getByRole('button',{name:'Create draft version',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Create draft version',exact:true});
  await page.getByLabel('Catalog key').fill('new-ocean');
  await page.getByLabel('Display name').fill('New Ocean');
  await page.getByLabel('Preset').selectOption('ocean');
  await editor.getByLabel('Eligibility',{exact:true}).press('ArrowDown');
  await editor.getByRole('listbox',{name:'Eligibility',exact:true}).getByRole('option',{name:'Selected shop',exact:true}).click();
  await editor.getByRole('checkbox',{name:'Choose shop: Main Pharmacy',exact:true}).check();
  await page.getByLabel('Why create this version?').fill('Client approved ocean preview');
  await page.getByRole('button',{name:'Create draft',exact:true}).click();
  await page.getByText('New Ocean',{exact:true}).waitFor();
  const newCard=page.locator('.catalog-version').filter({hasText:'New Ocean'});
  assert.match(await newCard.innerText(),/DRAFT/);
  const rowActions=newCard.getByRole('button',{name:'Actions: New Ocean · v1',exact:true});
  const transition=async label=>{
   await rowActions.click();
   await newCard.getByRole('menuitem',{name:label,exact:true}).click();
   return page.getByRole('dialog',{name:label,exact:true});
  };
  const confirmation=await transition('Publish');
  await confirmation.getByRole('textbox').fill('Validated brand palette');
  await confirmation.getByRole('checkbox').check();
  if(process.env.PLANS_SCREENSHOT_DIR)await confirmation.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/themes-publish.png',animations:'disabled'});
  await confirmation.getByRole('button',{name:'Confirm',exact:true}).click();
  await confirmation.waitFor({state:'hidden'});
  await page.getByLabel('Find shop').fill('Main');
  await page.getByLabel('Shop',{exact:true}).selectOption('a');
  await page.getByRole('heading',{name:'Shop eligibility preview',exact:true}).waitFor();
  await page.getByText('New Ocean · v1 (ocean)',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Assign selected versions'}).count(),0);
  const retirement=await transition('Retire');
  await retirement.getByRole('textbox').fill('Preset superseded after review');
  await retirement.getByRole('checkbox').check();
  await retirement.getByRole('button',{name:'Confirm',exact:true}).click();
  await retirement.waitFor({state:'hidden'});
  await page.getByLabel('Status',{exact:true}).selectOption('RETIRED');
  assert.match(await newCard.innerText(),/RETIRED/);
  assert.deepEqual(operations.map(o=>o.kind),['draft','status','status']);
  const writes=requests.filter(r=>r.path.includes('customization-catalog')&&r.method==='POST');
  assert.equal(writes.length,3);assert.deepEqual(writes[0].body.audience,{kind:'DEDICATED',tenantIds:['a']});assert.ok(writes.every(r=>/^[A-Za-z0-9_-]{16,128}$/.test(r.key)&&!r.headers['x-tenant-id']));
  const base=new URL(page.url()).origin;
  const invalid=await page.request.post(base+'/api/backend/platform/customization-catalog',{headers:{Origin:base,'Idempotency-Key':'test-idempotent-12345'},data:{key:'x',kind:'theme',name:'Test',variant:'pharmacy',audience:{kind:'ALL',tenantIds:[]},reason:'Approved reason',actorId:'forged'}});
  assert.equal(invalid.status(),422);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  if(process.env.PLANS_SCREENSHOT_DIR)await page.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/themes-desktop.png',animations:'disabled'});
  await setPlatformLanguage(page,'bn');
  await togglePlatformTheme(page);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  if(process.env.PLANS_SCREENSHOT_DIR)await page.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/themes-mobile.png',animations:'disabled'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS catalog BFF/mock: draft, publish, shop eligibility preview without forced assignment, explicit save keys, input forgery rejection and mobile layout.');
 }
 return {handle,verify};
};
