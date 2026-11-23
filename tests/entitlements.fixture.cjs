/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict');
const {setPlatformLanguage,togglePlatformTheme}=require('./platform-ui.helpers.cjs');
module.exports=()=>{
 const versions=[],grants=[],saved=new Map();let creates=0;
 const features=Object.fromEntries(['pos','catalog','inventory','purchases','customers','finance','reports','hr','communications','team','customization'].map(k=>[k,true]));
 return {handle(req,res,url,body,key){
  const send=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));return true;};
  if(url.pathname==='/api/v1/platform/addons'){
   if(req.method==='GET'){
    const page=Number(url.searchParams.get('page')||1),status=url.searchParams.get('status'),target=url.searchParams.get('targetTenantId');
    const matching=versions.filter(v=>(!status||v.status===status)&&(!target||v.config.audience.kind==='PUBLIC'||v.config.audience.tenantIds.includes(target)));
    return send(200,{data:matching.slice((page-1)*20,page*20),pagination:{page,pageSize:20,totalItems:matching.length,totalPages:Math.ceil(matching.length/20),hasPreviousPage:page>1,hasNextPage:page*20<matching.length}});
   }
   if(saved.has(key))return send(200,saved.get(key));creates++;const v={id:'addon-'+creates,addonKey:body.addonKey,version:creates,revision:1,status:'DRAFT',config:body.config};versions.push(v);saved.set(key,JSON.parse(JSON.stringify(v)));return creates===1?send(503,null,'Add-on response lost'):send(201,v);
  }
  const versionRoute=url.pathname.match(/\/addons\/(addon-\d+)(\/status)?$/);
  if(versionRoute){
   const version=versions.find(v=>v.id===versionRoute[1]);
   if(versionRoute[2])version.status=body.status;
   else version.config=body.config;
   version.revision++;
   return send(200,version);
  }
  if(url.pathname==='/api/v1/platform/shops/a/entitlements')return send(200,{targetTenantId:'a',effective:{targetTenantId:'a',state:'ACTIVE',operable:true,revision:'test-'+grants.length,features,limits:{branches:2+grants.length,seats:2,storageBytes:1000},usage:{branches:1,seats:1,storageBytes:0,reservedStorageBytes:0}},grants});
  if(url.pathname==='/api/v1/platform/shops/a/addons'){const g={id:'grant-1',targetTenantId:'a',revision:1,snapshot:versions[0].config,startsAt:body.startsAt,endsAt:null,paidAt:null,canceledAt:null};grants.push(g);return send(200,g);}
  return false;
 },async verify(page,requests,errors){
  const catalog=page.getByRole('region',{name:'Add-on catalog',exact:true});
  await catalog.getByText('No add-on versions yet.',{exact:true}).waitFor();
  assert(!requests.some(r=>r.path.endsWith('/entitlements')));
  await catalog.getByRole('button',{name:'Create add-on draft',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Create add-on draft',exact:true});
  const confirm=async dialog=>{
   await dialog.getByRole('textbox',{name:'Add-on change reason',exact:true}).fill('Approved extra branch agreement');
   await dialog.getByLabel('I confirm this add-on agreement.',{exact:true}).check();
  };
  await editor.getByRole('textbox',{name:'Add-on key',exact:true}).fill('extra-branch');
  await editor.getByRole('textbox',{name:'Add-on name',exact:true}).fill('Extra branch');
  await editor.getByRole('spinbutton',{name:'Extra branches',exact:true}).fill('1');
  await editor.getByLabel('Audience',{exact:true}).press('ArrowDown');
  await editor.getByRole('listbox',{name:'Audience',exact:true}).getByRole('option',{name:'DEDICATED',exact:true}).click();
  await editor.getByRole('checkbox',{name:'Choose shop: Main Pharmacy',exact:true}).check();
  await confirm(editor);
  if(process.env.PLANS_SCREENSHOT_DIR)await editor.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/addons-editor.png',animations:'disabled'});
  await editor.getByRole('button',{name:'Save add-on draft',exact:true}).click();
  await editor.getByRole('button',{name:'Retry same request',exact:true}).waitFor();
  assert.ok(await editor.getByRole('textbox',{name:'Add-on key',exact:true}).isDisabled());
  await editor.getByRole('button',{name:'Retry same request',exact:true}).click();
  await editor.waitFor({state:'hidden'});
  assert.equal(creates,1);
  const action=async (version,label)=>{
   await catalog.getByRole('button',{name:'Actions: Extra branch · v'+version,exact:true}).click();
   await catalog.getByRole('menuitem',{name:label,exact:true}).click();
  };
  await action(1,'Publish version');
  const publish=page.getByRole('dialog',{name:'Publish version',exact:true});
  await confirm(publish);
  await publish.getByRole('button',{name:'Confirm',exact:true}).click();
  await publish.waitFor({state:'hidden'});
  await action(1,'Clone as new version');
  await editor.getByRole('spinbutton',{name:'Extra branches',exact:true}).fill('2');
  await confirm(editor);
  await editor.getByRole('button',{name:'Save add-on draft',exact:true}).click();
  await editor.waitFor({state:'hidden'});
  await action(2,'Edit draft');
  const edit=page.getByRole('dialog',{name:'Edit draft',exact:true});
  await edit.getByRole('spinbutton',{name:'Extra branches',exact:true}).fill('3');
  await confirm(edit);
  await edit.getByRole('button',{name:'Save add-on draft',exact:true}).click();
  await edit.waitFor({state:'hidden'});
  await catalog.getByLabel('Status',{exact:true}).selectOption('PUBLISHED');
  await catalog.getByText('Extra branch · v1',{exact:true}).waitFor();
  assert(requests.some(r=>r.path==='/api/v1/platform/addons'&&r.query.status==='PUBLISHED'));
  await page.getByRole('button',{name:'Choose a shop for usage',exact:true}).click();
  await page.getByRole('button',{name:'Open shop Main Pharmacy',exact:true}).click();
  const panel=page.getByRole('region',{name:'Features and capacity',exact:true});
  await panel.getByText('1 / 2',{exact:true}).first().waitFor();
  await panel.getByRole('textbox',{name:'Add-on change reason',exact:true}).fill('Approved extra branch agreement');
  await panel.getByLabel('I confirm this add-on agreement and selected shop.',{exact:true}).check();
  await panel.locator('select').last().selectOption('addon-1');
  await panel.getByRole('button',{name:'Assign add-on',exact:true}).click();
  await panel.getByText('1 / 3',{exact:true}).waitFor();
  assert(requests.some(r=>r.path==='/api/v1/platform/addons'&&r.query.targetTenantId==='a'));
  await page.getByRole('button',{name:'Back to add-on catalog',exact:true}).click();
  await action(1,'Retire version');
  const retirement=page.getByRole('dialog',{name:'Retire version',exact:true});
  await confirm(retirement);
  await retirement.getByRole('button',{name:'Confirm',exact:true}).click();
  await catalog.getByText('RETIRED · BDT 0.00 · DEDICATED',{exact:true}).waitFor();
  const writes=requests.filter(r=>r.path==='/api/v1/platform/addons'&&r.method==='POST');
  assert.equal(writes.length,3);
  assert.equal(writes[0].key,writes[1].key);
  assert.deepEqual(writes[0].body,writes[1].body);
  assert.deepEqual(writes[0].body.config.audience,{kind:'DEDICATED',tenantIds:['a']});
  assert.ok(requests.every(r=>!r.headers['x-tenant-id']));
  assert.deepEqual(errors,[]);
  if(process.env.PLANS_SCREENSHOT_DIR)await page.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/addons-desktop.png',animations:'disabled'});
  await setPlatformLanguage(page,'bn');
  await page.setViewportSize({width:390,height:844});
  await togglePlatformTheme(page);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.PLANS_SCREENSHOT_DIR)await page.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/addons-mobile.png',animations:'disabled'});
  console.log('PASS entitlement actual Next BFF: standalone catalog, dedicated draft, exact-key retry, publication, clone/edit, status query, scoped assignment, retirement and mobile theme.');
 }};
};
