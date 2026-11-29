/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setPlatformLanguage,togglePlatformTheme}=require('./platform-ui.helpers.cjs');
module.exports=()=>{
 let foreign=false;
 const states=['OPEN','ACKNOWLEDGED','RESOLVED','REJECTED'],kinds=['PAYMENT_REVIEW','PLAN_CHANGE','RENEWAL','NEGOTIATION'];
 const approvePlanId='88888888-8888-4888-8888-888888888888',quoteId='99999999-9999-4999-8999-999999999999';
 const effectiveAt=new Date(Date.now()+30*86400000).toISOString(),nextEnd=new Date(Date.now()+60*86400000).toISOString();
 const proposed={name:'Approved Pharmacy Plan',currency:'BDT',price:'300.00',term:{kind:'MONTHLY',days:null},trialDays:0,graceDays:0,features:Object.fromEntries(['pos','catalog','inventory','purchases','customers','finance','reports','hr','communications','team','customization'].map(key=>[key,true])),limits:{branches:100,seats:100,storageBytes:null}};
 const quote={id:quoteId,targetTenantId:'a',kind:'RENEWAL_CHANGE',planVersionId:approvePlanId,subscriptionRevision:1,plan:proposed,effectiveAt,periodEnd:nextEnd,expiresAt:new Date(Date.now()-86400000).toISOString(),seller:{name:'PharmaCloud',address:'Dhaka',currency:'BDT',taxMode:'NONE',taxBps:0},totals:{grossMinor:30000,discountMinor:0,subtotalMinor:30000,taxMinor:0,totalMinor:30000},usageReviewRequired:false,overdueTerm:false};
 const rows=Array.from({length:23},(_,i)=>({id:'request-'+i,kind:kinds[i%4],status:states[i%4],createdAt:'2026-11-22T01:00:00Z',updatedAt:'2026-11-22T01:00:00Z',shop:i===22?{id:'b',name:'Second Pharmacy',slug:'second'}:{id:'a',name:'Main Pharmacy',slug:'main'}}));
 return {handle(req,res,url){
  if(url.pathname==='/api/v1/platform/shops/a/billing-change-quotes/'+quoteId){
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:quote}));return true;
  }
  if(url.pathname==='/api/v1/platform/shops/a/subscription'){
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{targetTenantId:'a',revision:1,planVersionId:'77777777-7777-4777-8777-777777777777',snapshot:{name:'Current Trial Plan',price:'0.00'},periodEnd:effectiveAt,cancelAtEnd:false,canceledAt:null,scheduledPlanVersionId:null}}));return true;
  }
  if(url.pathname==='/api/v1/platform/shops/a/billing-requests/request-1/approve-plan'&&req.method==='POST'){
   rows[1].status='RESOLVED';
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{request:{id:'request-1',status:'RESOLVED',revision:2},planVersionId:approvePlanId,subscriptionRevision:2,effectiveAt,requiresBilling:true}}));return true;
  }
  const exact=url.pathname.match(new RegExp('^/api/v1/platform/shops/([^/]+)/billing-requests/([^/]+)$'));
  if(exact){
   const row=rows.find(r=>r.id===exact[2]&&r.shop.id===exact[1]);
   if(!row){res.writeHead(404);res.end();return true;}
   const payload=row.kind==='PAYMENT_REVIEW'?{kind:row.kind,note:'Please inspect this payment confirmation.',invoiceId:'99999999-9999-4999-8999-999999999999',method:'BANK',reference:'payment-uat-123',amount:'150.00'}:row.kind==='PLAN_CHANGE'?{kind:row.kind,note:'Please review our new plan.',quoteId:'99999999-9999-4999-8999-999999999999'}:{kind:row.kind,note:'Please discuss my subscription plan.'};
   res.writeHead(200,{'content-type':'application/json'});
   res.end(JSON.stringify({success:true,data:{...row,targetTenantId:row.shop.id,payload,invoiceId:row.kind==='PAYMENT_REVIEW'?payload.invoiceId:null,response:null,revision:1}}));
   return true;
  }
  const ledgerKind=url.pathname.match(/\/billing-ledger\/(invoices|payments|credits|refunds|allocations|reconciliation)$/)?.[1];
  if(ledgerKind){
   const invoices=ledgerKind==='invoices',q=url.searchParams,page=Number(q.get('page')||1);
   const matching=rows.filter(row=>row.shop.name.toLowerCase().includes((q.get('search')||'').toLowerCase()));
   const data=matching.slice((page-1)*20,page*20).map(row=>({
    id:row.id,shop:row.shop,createdAt:row.createdAt,currency:'BDT',
    number:invoices?'INV-'+row.id:null,state:invoices&&row.id==='request-0'?'VOID':({invoices:'PAID',payments:'VERIFIED',credits:'SHOP_CREDIT',refunds:'APPROVED',allocations:'ALLOCATED',reconciliation:'AWAITING_SETTLEMENT'})[ledgerKind],
    amountMinor:invoices&&row.id==='request-0'?30000:15000,balanceMinor:invoices?(row.id==='request-0'?30000:0):5000,settled:invoices?row.id!=='request-0':null
   }));
   res.writeHead(200,{'content-type':'application/json'});
   res.end(JSON.stringify({success:true,data:{data,pagination:{page,pageSize:20,totalItems:matching.length,totalPages:Math.ceil(matching.length/20),hasNextPage:page*20<matching.length,hasPreviousPage:page>1}}}));
   return true;
  }
  if(url.pathname!=='/api/v1/platform/billing-requests')return false;
  const q=url.searchParams,page=Number(q.get('page')||1),filtered=rows.filter(row=>(!q.get('status')||q.get('status')==='PENDING'&&['OPEN','ACKNOWLEDGED'].includes(row.status)||row.status===q.get('status'))&&(!q.get('kind')||row.kind===q.get('kind'))&&(!q.get('search')||row.shop.name.toLowerCase().includes(q.get('search').toLowerCase()))),total=filtered.length;
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{data:filtered.slice((page-1)*20,page*20).map(row=>foreign?{...row,payload:{note:'private'}}:row),pagination:{page,pageSize:20,totalItems:total,totalPages:Math.ceil(total/20),hasNextPage:page<Math.ceil(total/20),hasPreviousPage:page>1}}}));return true;
 },async verify(page,requests,errors,revoke){
  const nav=page.getByRole('navigation',{name:'Platform navigation'});await nav.getByRole('button',{name:'Billing',exact:true}).click();
  const inbox=page.getByRole('region',{name:'All shop billing requests'});await inbox.locator('tbody tr').first().waitFor();assert.equal(await inbox.locator('tbody tr').count(),6);assert(requests.some(r=>r.path.endsWith('/platform/billing-requests')&&r.query.status==='OPEN'));
  await inbox.locator('tbody tr').first().getByRole('button',{name:/Review request/}).click();
  const inline=inbox.getByRole('region',{name:'Review billing request'});
  await inline.getByText('Please inspect this payment confirmation.').waitFor();
  assert(requests.some(r=>r.path==='/api/v1/platform/shops/a/billing-requests/request-0'));
  await inline.getByRole('button',{name:'Close review'}).click();
  await inbox.getByRole('button',{name:'Needs review',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.billing-directory-table tbody tr').length===12);assert(requests.some(r=>r.query.status==='PENDING'));assert.equal(await inbox.getByText('Under review',{exact:true}).count()>0,true);
  await inbox.getByRole('button',{name:'All requests',exact:true}).click();await inbox.locator('tbody tr').nth(19).waitFor();assert.equal(await inbox.locator('tbody tr').count(),20);
  await inbox.getByRole('navigation').first().getByRole('button',{name:'Next',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.billing-directory-results nav span')?.textContent==='2 / 2');assert.equal(await inbox.locator('tbody tr').count(),3);
  await inbox.getByRole('button',{name:'Clear filters',exact:true}).click();await inbox.locator('tbody tr').nth(19).waitFor();
  await inbox.getByRole('button',{name:/^Filters/}).click();const filter=page.locator('.billing-directory-filter');await filter.waitFor({state:'visible'});await inbox.getByRole('heading').click();assert.equal(await filter.isVisible(),false,'outside click dismisses filters');
  await inbox.getByRole('button',{name:/^Filters/}).click();await filter.getByLabel('Request type',{exact:true}).selectOption('RENEWAL');await filter.getByRole('button',{name:'Apply filters',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.billing-directory-table tbody tr').length===6);assert(requests.some(r=>r.query.kind==='RENEWAL'));
  await inbox.getByRole('textbox',{name:'Search billing requests by shop'}).fill('Second');await inbox.getByRole('button',{name:'Search',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.billing-directory-table tbody tr').length===1);await inbox.getByRole('button',{name:'Open billing for Second Pharmacy'}).click();await page.getByRole('region',{name:'Shop details'}).getByRole('heading',{name:'Second Pharmacy',exact:true}).waitFor();
  // Opening a queue row must target that specific shop.
  assert(requests.some(r=>r.path==='/api/v1/platform/shops/b'));await page.getByRole('button',{name:'Close details',exact:true}).click();
  await inbox.getByRole('button',{name:'Clear filters',exact:true}).click();await inbox.locator('tbody tr').nth(19).waitFor();
  await inbox.getByRole('button',{name:/Review request · Plan change request/}).first().click();
  await inline.getByRole('heading',{name:'Plan change process'}).waitFor();
  assert.equal(await inline.getByText('2. Approve & schedule the requested plan',{exact:true}).count(),1);
  await inline.getByRole('button',{name:'Approve & schedule requested plan'}).click();
  await inline.getByText('Approved Pharmacy Plan').waitFor();
  await page.setViewportSize({width:320,height:700});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'expanded plan approval must not overflow at 320px');
  await page.setViewportSize({width:1366,height:768});
  await inline.getByRole('checkbox',{name:'I confirm the requested plan, renewal date and billing condition.'}).check();
  await inline.getByPlaceholder('Explain the plan decision and any payment steps…').fill('Approved this published plan for renewal; paid access requires settlement.');
  await inline.getByRole('button',{name:'Confirm approve & schedule'}).click();
  await page.waitForFunction(()=>!document.querySelector('[aria-label="Review billing request"]'));
  assert(requests.some(r=>r.path==='/api/v1/platform/shops/a/billing-requests/request-1/approve-plan'&&r.method==='POST'),'plan approval must use dedicated atomic endpoint');
  const output=path.resolve('../outputs/saas-ui-20261122');fs.mkdirSync(output,{recursive:true});await page.setViewportSize({width:1366,height:768});await page.screenshot({path:path.join(output,'billing-inbox-desktop.png'),fullPage:true});
  await setPlatformLanguage(page,'bn');await togglePlatformTheme(page);await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(output,'billing-inbox-mobile-bangla-dark.png'),fullPage:true});
  await setPlatformLanguage(page,'en');await page.setViewportSize({width:1366,height:768});
  const billingTabs=page.getByRole('navigation',{name:'Billing directories'});
  await billingTabs.getByRole('button',{name:'All invoices',exact:true}).click();
  const invoices=page.getByRole('region',{name:'All invoices',exact:true});
  const voidInvoice=invoices.locator('tbody tr').first();
  await voidInvoice.getByText('VOID',{exact:true}).waitFor();
  assert.equal(await voidInvoice.locator('td[data-label="Amount due"]').innerText(),'Voided — no payment due');
  assert.equal(await voidInvoice.locator('td[data-label="Amount"]').innerText(),'BDT 300.00');
  await invoices.locator('tbody tr').nth(19).waitFor();
  await invoices.getByRole('button',{name:'Next',exact:true}).click();
  await invoices.getByText('INV-request-22',{exact:true}).waitFor();
  assert(requests.some(r=>r.path.endsWith('/billing-ledger/invoices')&&r.query.page==='2'));
  await invoices.getByRole('searchbox',{name:'Search by shop name or slug'}).fill('Second');
  await invoices.getByRole('button',{name:'Search',exact:true}).click();
  await invoices.getByRole('button',{name:'Open billing for Second Pharmacy'}).click();
  await page.getByRole('region',{name:'Shop details'}).getByRole('heading',{name:'Second Pharmacy',exact:true}).waitFor();
  await page.getByRole('button',{name:'Close details',exact:true}).click();
  await billingTabs.getByRole('button',{name:'All payments',exact:true}).click();
  const payments=page.getByRole('region',{name:'All payments',exact:true});
  await payments.getByText('BDT 50.00',{exact:true}).first().waitFor();
  if(process.env.PLANS_SCREENSHOT_DIR){
    await page.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/billing-payments.png',animations:'disabled'});
    await setPlatformLanguage(page,'bn');
    await page.setViewportSize({width:390,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/billing-payments-mobile.png',animations:'disabled'});
    await page.setViewportSize({width:1366,height:768});
    await setPlatformLanguage(page,'en');
  }
  for(const [title,column,route] of [
   ['All credits','Available credit','credits'],
   ['All refunds','Reserved refund','refunds'],
   ['All allocations','Amount still allocated','allocations'],
  ]){
   await billingTabs.getByRole('button',{name:title,exact:true}).click();
   await page.getByRole('region',{name:title,exact:true}).getByRole('columnheader',{name:column,exact:true}).waitFor();
   assert(requests.some(r=>r.path.endsWith('/billing-ledger/'+route)));
  }
  await billingTabs.getByRole('button',{name:'Reconciliation',exact:true}).click();
  const reconciliation=page.getByRole('region',{name:'Reconciliation',exact:true});
  await reconciliation.getByText('Awaiting settlement',{exact:true}).first().waitFor();
  assert(requests.some(r=>r.path.endsWith('/billing-ledger/reconciliation')));
  if(process.env.PLANS_SCREENSHOT_DIR)await page.screenshot({path:process.env.PLANS_SCREENSHOT_DIR+'/billing-reconciliation.png',animations:'disabled'});
  await billingTabs.getByRole('button',{name:'Billing inbox',exact:true}).click();
  await inbox.locator('tbody tr').first().waitFor();
  foreign=true;await inbox.getByRole('button',{name:'Reload requests'}).click();await inbox.getByRole('alert').getByText('Billing request directory could not be verified.',{exact:true}).waitFor();assert.equal(await inbox.locator('tbody tr').count(),0);
  foreign=false;revoke();await inbox.getByRole('button',{name:'Reload requests'}).click();await inbox.getByRole('alert').waitFor();assert.equal(await inbox.locator('tbody tr').count(),0);assert.deepEqual(errors,[]);
  console.log('PASS global billing inbox actual Next BFF: complete pagination, server search/type/status filters, outside dismiss, shop routing, private-payload rejection, revoked operator, Bangla/dark/mobile.');
 }};
};
