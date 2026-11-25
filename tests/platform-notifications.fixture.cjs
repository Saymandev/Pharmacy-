/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {setPlatformLanguage,togglePlatformTheme,directoryAction}=require('./platform-ui.helpers.cjs');
module.exports=function createFixture(){
 const now='2026-11-23T12:00:00.000Z';
 const record=(id,name,status,stage)=>({id,targetTenantId:id,targetTenant:{name},stage,status,attempts:status==='FAILED'?5:status==='SENT'?1:0,scheduledAt:now,nextAttemptAt:now,lastFailure:status==='FAILED'?'DELIVERY_UNCONFIRMED':null,sentAt:status==='SENT'?now:null,createdAt:now});
 const items=[record('99999999-9999-4999-8999-999999999999','Main Pharmacy','FAILED','RENEWAL_1D'),record('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Second Pharmacy','SENT','INVOICE_ISSUED'),record('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Third Pharmacy','RETRY','GRACE_1D')];
 const caps=['platform:operations:read','platform:operators:read','platform:support:read'],writeCaps=['platform:operations:manage','platform:operators:manage','platform:support:manage'];
 let operatorStatus='ACTIVE',operatorCapabilities=[];
 let supportGrant=null;
 function handle(req,res,url,body){
  const send=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));return true;};
  if(req.method==='GET'&&['/api/v1/platform/roles','/api/v1/platform/operator-invitations'].includes(url.pathname))return send(200,[]);
  const support='/shops/a/support-access';
  if(url.pathname.endsWith(support)&&req.method==='GET')return send(200,{grant:supportGrant});
  if(url.pathname.endsWith(support+'/grant')&&req.method==='POST'){
   if(!body?.reason||body.minutes!==30)return send(422,null,'Invalid support command');
   supportGrant={id:'a4cf8a30-1b21-4b3e-951b-40f2fd28d656',expiresAt:new Date(Date.now()+1800000).toISOString(),status:'ACTIVE'};
   return send(200,{grant:supportGrant});
  }
  if(supportGrant&&url.pathname.endsWith(support+'/'+supportGrant.id+'/diagnostics'))return send(200,{activeBranches:3,inactiveBranches:1,isolationReady:true});
  if(supportGrant&&url.pathname.endsWith(support+'/revoke')&&body?.grantId===supportGrant.id){
   supportGrant={...supportGrant,status:'REVOKED'};
   return send(200,{grant:supportGrant});
  }
  if(url.pathname.endsWith('/operators')&&req.method==='POST'){
   if(body?.username!=='verified.operator'||!body.capabilities?.includes('platform:operations:read')||!body.reason)return send(422,null,'Invalid operator');
   return send(200,{id:'new-operator',capabilities:body.capabilities});
  }
  if(url.pathname.endsWith('/operators')&&req.method==='GET'){
   const first=url.searchParams.get('page')==='1';
   return send(200,{items:[{id:first?'operator':'second-operator',status:first?'ACTIVE':operatorStatus,identityActive:true,capabilities:first?caps:operatorCapabilities,updatedAt:now}],hasNext:first});
  }
  if(url.pathname.endsWith('/operators/second-operator/capabilities')&&req.method==='PATCH'){
   if(!body?.capabilities?.includes('platform:operations:read')||!body.reason||body.expectedUpdatedAt!==now)return send(422,null,'Invalid operator permissions');
   operatorCapabilities=body.capabilities;
   return send(200,{id:'second-operator',capabilities:operatorCapabilities});
  }
  if(url.pathname.endsWith('/operators/second-operator/status')&&req.method==='PATCH'){
   if(body?.status!=='DISABLED'||body?.expectedUpdatedAt!==now||!body?.reason)return send(422,null,'Invalid operator change');
   operatorStatus=body.status;
   return send(200,{id:'second-operator',status:operatorStatus});
  }
  if(!url.pathname.includes('/operations/notifications'))return false;
  const path=url.pathname,method=req.method;
  if(path.endsWith('/announcement-preview')&&method==='POST'){
   if(body.audience!=='ALL'&&!(body.audience==='SELECTED'&&body.shopIds.includes('a')))return send(422,null,'Invalid audience');
   return send(200,{eligible:body.audience==='ALL'?3:1,skipped:0,deliveryEnabled:true,fingerprint:'a'.repeat(64)});
  }
  if(path.endsWith('/announcements')&&method==='POST'){
   if(body.fingerprint!=='a'.repeat(64)||body.audience!=='SELECTED')return send(409,null,'Recipients changed. Preview again.');
   items.unshift(record('dddddddd-dddd-4ddd-8ddd-dddddddddddd','Main Pharmacy','PENDING','ANNOUNCEMENT'));
   return send(200,{queued:1,skipped:0});
  }
  if(path.endsWith('/scan')&&method==='POST'){if(!body?.reason||body.reason.trim().length<5)return send(422,null,'A reason is required');items.unshift(record('cccccccc-cccc-4ccc-8ccc-cccccccccccc','New Pharmacy','PENDING','RENEWAL_7D'));return send(200,{created:1,eligible:1,missingContact:0});}
  if(path.endsWith('/retry')&&method==='POST'){const row=items.find(r=>path.includes('/'+r.id+'/'));if(!row||row.status!=='FAILED')return send(409,null,'Only failed deliveries can be retried');if(!body?.reason||body.reason.trim().length<5)return send(422,null,'A reason is required');row.status='RETRY';row.attempts=0;row.lastFailure=null;return send(200,{id:row.id,status:'RETRY'});}
  if(method==='GET'){
   const status=url.searchParams.get('status'),page=Number(url.searchParams.get('page')||1),limit=Number(url.searchParams.get('limit')||20),filtered=items.filter(item=>!status||item.status===status);
   return send(200,{deliveryEnabled:false,invitationEmail:{enabled:true,counts:{PENDING:2,SENT:4,FAILED:1}},items:filtered.slice((page-1)*limit,page*limit),total:filtered.length,page,limit,statusCounts:Object.fromEntries(['PENDING','RETRY','SENDING','SENT','FAILED','CANCELED'].map(s=>[s,items.filter(item=>item.status===s).length]))});
  }
  return send(404,null,'Not found');
 }
 async function verify(page,requests,errors,recheckReadOnly){
  const outputDir=path.resolve('../outputs');fs.mkdirSync(outputDir,{recursive:true});
  const nav=page.getByRole('navigation',{name:'Platform navigation'});
  await page.getByRole('button',{name:'Open shop Main Pharmacy',exact:true}).click();
  await page.getByRole('button',{name:'Support access',exact:true}).click();
  const support=page.getByRole('region',{name:'Support access',exact:true});
  await support.getByRole('button',{name:'Start support access'}).click();
  const supportDialog=page.getByRole('dialog',{name:'Start support access'});
  await supportDialog.getByLabel('Reason').fill('Investigate branch setup');
  await supportDialog.getByRole('button',{name:'Start support access'}).click();
  await support.getByRole('button',{name:'View setup diagnostics'}).click();
  await support.getByText('Active branches',{exact:true}).waitFor();
  await support.getByRole('button',{name:'Revoke support access'}).click();
  const revoke=page.getByRole('dialog',{name:'Revoke support access'});
  await revoke.getByLabel('Reason').fill('Setup investigation complete');
  await revoke.getByRole('button',{name:'Revoke support access'}).click();
  await support.getByText('REVOKED',{exact:true}).waitFor();
  assert.equal(await support.getByText('Active branches',{exact:true}).count(),0);
  await nav.getByRole('button',{name:'Notifications & operations',exact:true}).click();
  const panel=page.getByRole('region',{name:'Notifications & operations'});await panel.getByRole('heading',{name:'Notifications & operations'}).waitFor();
  await panel.getByText('Third Pharmacy').waitFor();await panel.getByText('Invoice issued',{exact:true}).waitFor();await panel.getByText('Automatic email delivery is off.',{exact:false}).waitFor();assert.equal(await panel.locator('.platform-notifications-list>li').count(),3);
  const invitationSummary=panel.locator('details').filter({hasText:'Invitation email delivery'});
  await invitationSummary.locator('summary').click();
  await invitationSummary.getByText('Automatic invitation email is on.',{exact:true}).waitFor();
  assert.equal(await invitationSummary.locator('dd').allTextContents().then(values=>values.join(',')),'2,0,0,4,1,0');
  await invitationSummary.screenshot({path:path.join(outputDir,'invitation-email-summary.png')});
  await panel.getByRole('button',{name:'Send announcement',exact:true}).click();
  const announcement=page.getByRole('dialog',{name:'Send announcement',exact:true});
  await announcement.getByLabel('Recipients',{exact:true}).selectOption('ALL');
  await announcement.getByLabel('Subject',{exact:true}).fill('Maintenance window');
  await announcement.getByLabel('Message',{exact:true}).fill('Maintenance starts at 10 PM.');
  await announcement.getByRole('button',{name:'Preview recipients'}).click();
  await announcement.getByRole('region',{name:'Recipient preview'}).getByText('3',{exact:true}).waitFor();
  await announcement.getByRole('button',{name:'Edit announcement'}).click();
  await announcement.getByLabel('Recipients',{exact:true}).selectOption('SELECTED');
  await announcement.getByLabel('Find shops').fill('Main');
  await announcement.getByRole('button',{name:'Search',exact:true}).click();
  await announcement.getByRole('checkbox',{name:'Main Pharmacy',exact:true}).check();
  await announcement.getByRole('button',{name:'Preview recipients'}).click();
  await announcement.getByRole('region',{name:'Recipient preview'}).getByText('1',{exact:true}).waitFor();
  await announcement.screenshot({path:path.join(outputDir,'platform-announcement.png')});
  await announcement.getByRole('button',{name:'Queue announcement'}).click();
  await panel.getByRole('status').filter({hasText:'Announcement queued: 1'}).waitFor();
  await panel.getByLabel('Filter notification status').selectOption('FAILED');await panel.getByText('Main Pharmacy',{exact:true}).waitFor();assert.equal(await panel.locator('.platform-notifications-list>li').count(),1);
  await panel.getByRole('button',{name:'Retry failed delivery'}).click();await panel.getByLabel('Retry reason').fill('Provider outage has been reviewed');await panel.getByRole('button',{name:'Confirm retry'}).click();await panel.getByRole('status').filter({hasText:'queued for retry'}).waitFor();assert(requests.some(r=>r.path.endsWith('/retry')&&r.body?.reason==='Provider outage has been reviewed'));
  await panel.getByLabel('Filter notification status').selectOption('');await panel.getByRole('button',{name:'Generate reminders'}).click();await panel.getByLabel('Reason for generating reminders').fill('Daily renewal reminder schedule');await panel.getByRole('button',{name:'Run reminder scan'}).click();await panel.getByText('New Pharmacy',{exact:true}).waitFor();assert(requests.some(r=>r.path.endsWith('/scan')&&r.body?.reason==='Daily renewal reminder schedule'));
  for(const width of [320,390,768,1024]){await page.setViewportSize({width,height:800});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Notification page overflow at ${width}px`);}
  await setPlatformLanguage(page,'bn');await page.getByRole('region',{name:'নোটিফিকেশন ও অপারেশনস'}).getByRole('heading',{name:'নোটিফিকেশন ও অপারেশনস'}).waitFor();await togglePlatformTheme(page);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await setPlatformLanguage(page,'en');
  await page.getByRole('button',{name:'Platform access',exact:true}).first().click();
  const managed=page.getByRole('region',{name:'Platform operators',exact:true});
  await managed.getByRole('button',{name:'Add operator',exact:true}).click();
  const createDialog=page.getByRole('dialog',{name:'Add operator',exact:true});
  await createDialog.getByLabel('Verified account username').fill('verified.operator');
  await createDialog.getByRole('checkbox',{name:'platform:operations:read',exact:true}).check();
  await createDialog.getByLabel('Reason').fill('Assign reminder queue review');
  await createDialog.getByRole('button',{name:'Add operator',exact:true}).click();
  await managed.getByText('Operator added.',{exact:true}).waitFor();
  await managed.getByRole('button',{name:'Next',exact:true}).click();
  await managed.getByRole('button',{name:'Edit operator permissions',exact:true}).click();
  const permissionDialog=page.getByRole('dialog',{name:'Edit operator permissions',exact:true});
  await permissionDialog.getByRole('checkbox',{name:'platform:operations:read',exact:true}).check();
  await permissionDialog.getByLabel('Reason').fill('Review operator permissions');
  await permissionDialog.getByRole('button',{name:'Confirm',exact:true}).click();
  await permissionDialog.waitFor({state:'hidden'});
  await managed.getByRole('button',{name:'Disable operator',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Disable operator',exact:true});
  await dialog.getByLabel('Reason').fill('Operator access reviewed');
  await dialog.getByRole('button',{name:'Confirm',exact:true}).click();
  await managed.getByRole('button',{name:'Enable operator',exact:true}).waitFor();
  recheckReadOnly();await nav.getByRole('button',{name:'Shops'}).click();await directoryAction(page,'Recheck access');await nav.getByRole('button',{name:'Notifications & operations'}).click();await panel.getByRole('heading',{name:'Notifications & operations'}).waitFor();assert.equal(await panel.getByRole('button',{name:'Generate reminders'}).count(),0);
  await page.getByRole('button',{name:'Platform access',exact:true}).first().click();
  const access=page.getByRole('region',{name:'Platform access',exact:true});
  await access.getByRole('heading',{name:'Notifications & operations',exact:true}).waitFor();
  await access.getByRole('listitem').filter({hasText:'platform:operations:manage'}).getByText('Access required',{exact:true}).waitFor();
  const operators=access.getByRole('region',{name:'Platform operators',exact:true});
  await operators.getByText('Your account',{exact:true}).waitFor();
  await operators.getByRole('button',{name:'Next',exact:true}).click();
  await operators.getByText('second-operator',{exact:true}).waitFor();
  await operators.getByRole('button',{name:'Previous',exact:true}).click();
  await operators.getByText('Your account',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS notifications directory, failed retry, reminder scan, mobile 320px-1024px, Bengali dark mode and read-only access.');
 }
 return {caps,writeCaps,handle,verify};
};
