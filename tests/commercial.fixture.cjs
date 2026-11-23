const assert=require('node:assert/strict');module.exports=()=>{let plans=[],sub=null,commits=0;const saved=new Map(),events=[];return {directory(){return {asOf:new Date().toISOString(),data:[require('./subscription-directory.fixture.cjs').directoryRow({id:'a',name:'Main Pharmacy',slug:'main',status:'ACTIVE'},sub)],pagination:{page:1,pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false}};},handle(req,res,url,body,key){if(!url.pathname.startsWith('/api/v1/platform/plans')&&!url.pathname.includes('/subscription'))return false;const send=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));return true;};if(req.method==='GET'){if(url.pathname.includes('/plans'))return send(200,{items:plans.filter(p=>!url.searchParams.get('status')||p.status===url.searchParams.get('status')),page:1,hasMore:false});if(url.pathname.endsWith('/events'))return send(200,{items:events});return send(200,sub);}if(saved.has(key))return send(200,saved.get(key));let result;if(url.pathname.endsWith('/plans')){result={id:'plan-version-'+(plans.length+1),planKey:body.planKey,version:plans.filter(p=>p.planKey===body.planKey).length+1,revision:1,status:'DRAFT',config:body.config};plans.unshift(result);}else if(url.pathname.endsWith('/status')||req.method==='PATCH'){
const id=url.pathname.split('/')[5], source=plans.find(p=>p.id===id);
if(!source||source.revision!==body.revision)return send(409,null,'Plan version changed');
result={...source,revision:source.revision+1,...(req.method==='PATCH'?{config:body.config}:{status:body.status})};
plans=plans.map(p=>p.id===id?result:p);}else if(url.pathname.endsWith('/subscription')){commits++;const now=new Date();result={id:'contract-1',targetTenantId:'a',planVersionId:body.planVersionId,snapshot:plans.find(p=>p.id===body.planVersionId).config,revision:1,state:'TRIALING',periodStart:now.toISOString(),periodEnd:new Date(now.getTime()+7*86400000).toISOString(),trialEnd:new Date(now.getTime()+7*86400000).toISOString(),graceEnd:new Date(now.getTime()+10*86400000).toISOString(),cancelAtEnd:false,canceledAt:null,scheduledPlanVersionId:null};sub=result;events.push({id:'event1',targetTenantId:'a',kind:'SUBSCRIPTION_ASSIGN',reason:body.reason,createdAt:now.toISOString()});saved.set(key,result);return send(503,null,'Commit response lost');}else{result={...sub,revision:sub.revision+1,cancelAtEnd:true};sub=result;}saved.set(key,result);return send(req.method==='POST'?201:200,result);},async verify(page,requests,errors){const catalog=page.getByRole('region',{name:'Plans and versions'});await catalog.getByRole('button',{name:'Create plan draft',exact:true}).click();await catalog.getByLabel('Plan key',{exact:true}).fill('pharmacy-trial');await catalog.getByLabel('Plan name',{exact:true}).fill('Standard pharmacy');await catalog.getByLabel('Trial days',{exact:true}).fill('7');await catalog.getByLabel('Storage (MB)',{exact:true}).fill('256.5');await catalog.getByRole('checkbox',{name:'Point of sale',exact:true}).check();await catalog.getByLabel('Commercial change reason',{exact:true}).fill('Reviewed pharmacy trial agreement');await catalog.getByRole('button',{name:'Save draft',exact:true}).click();await catalog.getByText('pharmacy-trial · DRAFT · PUBLIC',{exact:true}).waitFor();assert.equal(requests.find(r=>r.method==='POST'&&r.path.endsWith('/plans')).body.config.limits.storageBytes,268959744);assert.equal(requests.find(r=>r.method==='POST'&&r.path.endsWith('/plans')).body.config.features.pos,true);await catalog.getByRole('button',{name:'Actions: Standard pharmacy · v1',exact:true}).click();await catalog.getByRole('menuitem',{name:'Publish version',exact:true}).click();const publication=page.getByRole('dialog',{name:'Publish version',exact:true});await publication.getByLabel('Commercial change reason',{exact:true}).fill('Reviewed published terms');await publication.getByRole('button',{name:'Confirm',exact:true}).click();await catalog.getByText('pharmacy-trial · PUBLISHED · PUBLIC',{exact:true}).waitFor();
await catalog.getByLabel('Status',{exact:true}).selectOption('RETIRED');
await catalog.getByText('No plan versions yet.',{exact:true}).waitFor();
assert.ok(requests.some(r=>r.method==='GET'&&r.query.status==='RETIRED'));
await catalog.getByLabel('Status',{exact:true}).selectOption('');
const action=async (version,label)=>{
  await catalog.getByRole('button',{name:'Actions: Standard pharmacy · v'+version,exact:true}).click();
  await catalog.getByRole('menuitem',{name:label,exact:true}).click();
};
await action(1,'Clone as new version');
await catalog.getByLabel('Audience',{exact:true}).press('ArrowDown');
await catalog.getByRole('listbox',{name:'Audience',exact:true}).getByRole('option',{name:'DEDICATED',exact:true}).click();
await catalog.getByRole('checkbox',{name:'Choose shop: Main Pharmacy',exact:true}).check();
await catalog.getByLabel('Commercial change reason',{exact:true}).fill('Dedicated agreement for Main Pharmacy');
await catalog.getByRole('button',{name:'Save draft',exact:true}).click();
await catalog.getByText('pharmacy-trial · DRAFT · DEDICATED',{exact:true}).waitFor();
const clone=requests.filter(r=>r.method==='POST'&&r.path.endsWith('/plans')).at(-1);
assert.equal(clone.body.cloneFromId,'plan-version-1');
assert.deepEqual(clone.body.config.audience,{kind:'DEDICATED',tenantIds:['a']});
await action(2,'Edit draft');
await catalog.getByLabel('Grace days',{exact:true}).fill('4');
await catalog.getByLabel('Commercial change reason',{exact:true}).fill('Adjusted dedicated agreement grace period');
await catalog.getByRole('button',{name:'Save draft',exact:true}).click();
await catalog.getByRole('dialog',{name:'Edit draft',exact:true}).waitFor({state:'hidden'});
await action(2,'Publish version');
await publication.getByText('Eligible shops',{exact:true}).waitFor();
assert.equal(await publication.getByText('Grace days',{exact:true}).evaluate(node=>node.nextElementSibling.textContent),'4');
if(process.env.PLANS_SCREENSHOT_DIR)await publication.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/plans-publish.png',animations:'disabled'});
await publication.getByLabel('Commercial change reason',{exact:true}).fill('Approved dedicated agreement');
await publication.getByRole('button',{name:'Confirm',exact:true}).click();
await catalog.getByText('pharmacy-trial · PUBLISHED · DEDICATED',{exact:true}).waitFor();
await action(2,'Retire version');
const retirement=page.getByRole('dialog',{name:'Retire version',exact:true});
await retirement.getByLabel('Commercial change reason',{exact:true}).fill('Dedicated agreement superseded');
await retirement.getByRole('button',{name:'Confirm',exact:true}).click();
await catalog.getByText('pharmacy-trial · RETIRED · DEDICATED',{exact:true}).waitFor();
const screenshots=process.env.PLANS_SCREENSHOT_DIR;
if(screenshots){
  const {setPlatformLanguage,togglePlatformTheme}=require('./platform-ui.helpers.cjs');
  await page.setViewportSize({width:1280,height:800});
  await page.screenshot({path:screenshots+'/plans-desktop.png',animations:'disabled'});
  await setPlatformLanguage(page,'bn');
  await togglePlatformTheme(page);
  for(const width of [320,390,768,1024]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390||width===768)await page.screenshot({path:screenshots+'/plans-'+width+'.png',animations:'disabled'});
  }
  await setPlatformLanguage(page,'en');
  await togglePlatformTheme(page);
  await page.setViewportSize({width:1280,height:800});
}
await page.getByRole('navigation',{name:'Platform navigation'}).getByRole('button',{name:'Subscriptions',exact:true}).click();await page.getByRole('button',{name:'Open subscription: Main Pharmacy',exact:true}).click();const section=page.getByRole('region',{name:'Shop subscription',exact:true});await section.getByText('No base subscription assigned.',{exact:true}).waitFor();await section.locator('select').first().selectOption('plan-version-1');await section.getByLabel('Start with the configured trial',{exact:true}).check();await section.getByLabel('Subscription change reason',{exact:true}).fill('Assign approved pharmacy trial');await section.getByRole('button',{name:'Assign subscription',exact:true}).click();await section.getByRole('button',{name:'Retry same request',exact:true}).waitFor();assert.ok(await section.getByLabel('Subscription change reason',{exact:true}).isDisabled());await section.getByRole('button',{name:'Retry same request',exact:true}).click();await section.getByText('Standard pharmacy · TRIALING',{exact:true}).waitFor();assert.equal(commits,1);await section.getByLabel('Subscription change reason',{exact:true}).fill('Cancel at agreed trial end');await section.getByRole('button',{name:'Cancel at period end',exact:true}).click();await section.getByText('Cancellation scheduled for period end.',{exact:true}).waitFor();await page.getByRole('button',{name:'Close subscription details',exact:true}).click();await page.locator('.platform-subscription-table').getByText('Cancellation scheduled',{exact:true}).waitFor();const assignments=requests.filter(r=>r.method==='POST'&&r.path.endsWith('/subscription'));assert.equal(assignments.length,2);assert.equal(assignments[0].key,assignments[1].key);assert.deepEqual(assignments[0].body,assignments[1].body);await page.getByRole('button',{name:'Open subscription: Main Pharmacy',exact:true}).click();
const billingResponse=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/backend/platform/shops/a/billing');
await section.getByRole('button',{name:'Review shop billing',exact:true}).click();
await page.getByRole('region',{name:'Shop billing',exact:true}).waitFor();
await billingResponse;
assert.ok(requests.some(r=>r.method==='GET'&&r.path.startsWith('/api/v1/platform/shops/a/billing')));
await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);console.log('PASS commercial actual Next BFF: create, filter, dedicated clone/edit, publish and retire, trial assignment, exact-key retry after response loss, immutable request, one assignment, period-end cancellation and mobile.');}};};
