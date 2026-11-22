/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setPlatformLanguage,togglePlatformTheme}=require('./platform-ui.helpers.cjs');
module.exports=()=>{
 let foreign=false;
 const states=['OPEN','ACKNOWLEDGED','RESOLVED','REJECTED'],kinds=['PAYMENT_REVIEW','PLAN_CHANGE','RENEWAL','NEGOTIATION'];
 const rows=Array.from({length:23},(_,i)=>({id:'request-'+i,kind:kinds[i%4],status:states[i%4],createdAt:'2026-11-22T01:00:00Z',updatedAt:'2026-11-22T01:00:00Z',shop:i===22?{id:'b',name:'Second Pharmacy',slug:'second'}:{id:'a',name:'Main Pharmacy',slug:'main'}}));
 return {handle(req,res,url){
  if(url.pathname!=='/api/v1/platform/billing-requests')return false;
  const q=url.searchParams,page=Number(q.get('page')||1),filtered=rows.filter(row=>(!q.get('status')||q.get('status')==='PENDING'&&['OPEN','ACKNOWLEDGED'].includes(row.status)||row.status===q.get('status'))&&(!q.get('kind')||row.kind===q.get('kind'))&&(!q.get('search')||row.shop.name.toLowerCase().includes(q.get('search').toLowerCase()))),total=filtered.length;
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{data:filtered.slice((page-1)*20,page*20).map(row=>foreign?{...row,payload:{note:'private'}}:row),pagination:{page,pageSize:20,totalItems:total,totalPages:Math.ceil(total/20),hasNextPage:page<Math.ceil(total/20),hasPreviousPage:page>1}}}));return true;
 },async verify(page,requests,errors,revoke){
  const nav=page.getByRole('navigation',{name:'Platform navigation'});await nav.getByRole('button',{name:'Billing',exact:true}).click();
  const inbox=page.getByRole('region',{name:'All shop billing requests'});await inbox.locator('tbody tr').first().waitFor();assert.equal(await inbox.locator('tbody tr').count(),6);assert(requests.some(r=>r.path.endsWith('/platform/billing-requests')&&r.query.status==='OPEN'));
  await inbox.getByRole('button',{name:'Needs review',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.billing-directory-table tbody tr').length===12);assert(requests.some(r=>r.query.status==='PENDING'));assert.equal(await inbox.getByText('Under review',{exact:true}).count()>0,true);
  await inbox.getByRole('button',{name:'All requests',exact:true}).click();await inbox.locator('tbody tr').nth(19).waitFor();assert.equal(await inbox.locator('tbody tr').count(),20);
  await inbox.getByRole('navigation').first().getByRole('button',{name:'Next',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.billing-directory-results nav span')?.textContent==='2 / 2');assert.equal(await inbox.locator('tbody tr').count(),3);
  await inbox.getByRole('button',{name:'Clear filters',exact:true}).click();await inbox.locator('tbody tr').nth(19).waitFor();
  await inbox.locator('.billing-directory-toolbar button[popoverTarget]').click();const filter=page.locator('.billing-directory-filter');await filter.waitFor({state:'visible'});await inbox.getByRole('heading').click();assert.equal(await filter.isVisible(),false,'outside click dismisses filters');
  await inbox.locator('.billing-directory-toolbar button[popoverTarget]').click();await filter.getByLabel('Request type',{exact:true}).selectOption('RENEWAL');await filter.getByRole('button',{name:'Apply filters',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.billing-directory-table tbody tr').length===6);assert(requests.some(r=>r.query.kind==='RENEWAL'));
  await inbox.getByRole('textbox',{name:'Search billing requests by shop'}).fill('Second');await inbox.getByRole('button',{name:'Search',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.billing-directory-table tbody tr').length===1);await inbox.getByRole('button',{name:'Open billing for Second Pharmacy'}).click();await page.getByRole('region',{name:'Shop details'}).getByRole('heading',{name:'Second Pharmacy',exact:true}).waitFor();
  // Opening a queue row must target that specific shop.
  assert(requests.some(r=>r.path==='/api/v1/platform/shops/b'));await page.getByRole('button',{name:'Close details',exact:true}).click();
  await inbox.getByRole('button',{name:'Clear filters',exact:true}).click();await inbox.locator('tbody tr').nth(19).waitFor();
  const output=path.resolve('../outputs/saas-ui-20261122');fs.mkdirSync(output,{recursive:true});await page.setViewportSize({width:1366,height:768});await page.screenshot({path:path.join(output,'billing-inbox-desktop.png'),fullPage:true});
  await setPlatformLanguage(page,'bn');await togglePlatformTheme(page);await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(output,'billing-inbox-mobile-bangla-dark.png'),fullPage:true});
  await setPlatformLanguage(page,'en');await page.setViewportSize({width:1366,height:768});
  foreign=true;await inbox.getByRole('button',{name:'Reload requests'}).click();await inbox.getByRole('alert').getByText('Billing request directory could not be verified.',{exact:true}).waitFor();assert.equal(await inbox.locator('tbody tr').count(),0);
  foreign=false;revoke();await inbox.getByRole('button',{name:'Reload requests'}).click();await inbox.getByRole('alert').waitFor();assert.equal(await inbox.locator('tbody tr').count(),0);assert.deepEqual(errors,[]);
  console.log('PASS global billing inbox actual Next BFF: complete pagination, server search/type/status filters, outside dismiss, shop routing, private-payload rejection, revoked operator, Bangla/dark/mobile.');
 }};
};
