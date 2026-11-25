/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict'),path=require('node:path');
module.exports=({branchId,saleId,lineId,customerId,stockId,accountId})=>{
 let walkIn=false,foreign=false,created=0,completed=0,rejected=0,refunded=0,moved=0,credit=0;const records=new Map(),keys=new Map();
 const source=()=>({id:saleId,tenantId:'a',branchId,customerId,customer:{id:customerId,tenantId:'a',name:walkIn?'Walk-in Customer':'Return customer',phone:'010123',isWalkIn:walkIn},invoiceNumber:'INV-RETURN',type:'pos',status:completed?'returned':'completed',paymentStatus:completed||walkIn?'paid':'partial',createdAt:'2000-01-01T04:00:00Z',totalPrice:'30',discountAmount:'1',taxAmount:'1.45',netPrice:'30.45',paidAmount:walkIn?'30.45':'10',dueAmount:completed||walkIn?'0':'20.45',note:null,returnTotal:completed?'30.45':'0',returnDueReduction:completed&&!walkIn?'20.45':'0',advanceApplied:'0',transactions:[],saleItems:[{id:lineId,tenantId:'a',saleId,branchId,stockId,itemName:'Return medicine',unit:'Pcs',quantity:'2',price:'15',discountAmount:'0',totalPrice:'30'}]});
 const expose=r=>foreign?{...r,tenantId:'b'}:r;
 const fixture={readOnly:false,handle(req,res,url,body,key,tenant){
  if(!url.pathname.startsWith('/api/v1/sales')&&!url.pathname.startsWith('/api/v1/sale-returns'))return false;
  const reply=(status,data,message,meta)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message,...(meta?{meta}:{})}));return true;};
  const page=data=>reply(200,data,undefined,{page:Number(url.searchParams.get('page')||1),pageSize:20,totalItems:data.length,totalPages:data.length?1:0,hasNextPage:false,hasPreviousPage:false});
  if(tenant!=='a')return reply(404,null,'Not found');
  if(req.method==='GET'){
   if(url.pathname.endsWith('/returnable-items')){const all=[...records.values()],pending=all.filter(r=>r.status==='pending').length*2,done=all.filter(r=>r.status==='completed').length*2;return reply(200,{tenantId:'a',branchId,saleId,customerId,isWalkIn:walkIn,status:source().status,items:[{saleItemId:lineId,itemName:'Return medicine',unit:'Pcs',quantity:'2',pendingQuantity:String(pending),completedQuantity:String(done),remainingQuantity:String(2-pending-done)}]});}
   if(url.pathname==='/api/v1/sales')return page([source()]);if(url.pathname.startsWith('/api/v1/sales/'))return reply(200,source());
   if(url.pathname==='/api/v1/sale-returns'){const q=url.searchParams;if(q.has('saleId'))assert.equal(q.get('saleId'),saleId);assert.equal(q.get('branchId'),branchId);return page([...records.values()].filter(r=>(!q.get('status')||r.status===q.get('status'))&&(!q.get('invoiceNumber')||r.invoiceNumber===q.get('invoiceNumber'))&&(!q.get('search')||r.invoiceNumber.includes(q.get('search')))).map(expose));}
   return reply(200,expose(records.get(url.pathname.split('/').at(-1))));
  }
  if(keys.has(key))return reply(200,expose(keys.get(key)));
  if(url.pathname==='/api/v1/sale-returns'){
   created++;const id=`bbbbbbbb-bbbb-4bbb-8bbb-${String(created).padStart(12,'0')}`;
   const row={id,tenantId:'a',branchId,saleId,customerId,customer:source().customer,invoiceNumber:`SRET-${created}`,type:'pos',status:'pending',createdAt:'2026-11-12T00:00:00Z',note:body.note,totalPrice:'30.45',dueReduction:'0',advanceCredit:'0',cashCredit:'0',refundedAmount:'0',refundableCredit:'0',transactions:[],saleReturnItems:body.items.map(i=>({id:lineId,tenantId:'a',branchId,saleReturnId:id,sourceSaleId:saleId,saleItemId:i.saleItemId,stockId,itemName:'Return medicine',unit:'Pcs',quantity:String(i.quantity),totalPrice:'30'}))};records.set(id,row);keys.set(key,row);return reply(503,null,'Return response lost after commit');
  }
  const id=url.pathname.split('/')[4],before=records.get(id);assert.ok(before);let row;
  if(req.method==='PATCH'){assert.equal(before.status,'pending');if(body.status==='completed'){completed++;moved+=2;if(!walkIn)credit+=10;}else rejected++;row={...before,status:body.status,...(body.status==='completed'?{dueReduction:walkIn?'0':'20.45',advanceCredit:walkIn?'0':'10',cashCredit:walkIn?'30.45':'0',refundableCredit:walkIn?'30.45':'0'}:{})};}
  else {assert.equal(body.accountId,accountId);assert.ok(body.amount<=Number(before.refundableCredit));refunded++;row={...before,refundedAmount:String(Number(before.refundedAmount)+body.amount),refundableCredit:String(Number(before.refundableCredit)-body.amount),transactions:[...before.transactions,{id:lineId,tenantId:'a',branchId,saleReturnId:id,accountId,txnId:'REFUND-OUT',amount:String(body.amount),paymentMethod:body.paymentMethod,flowType:'out',createdAt:'2026-11-12T01:00:00Z'}]};}
  records.set(id,row);keys.set(key,row);return reply(503,null,'Return response lost after commit');
 },async verify(page,workspace,upstream,errors){
  const root=new URL(page.url()).origin,proxy=`${root}/api/backend/tenant-workspace/a/sale-returns`;
  const headers={Origin:root,'Content-Type':'application/json','Idempotency-Key':'invalid-return-12345'};
  assert.equal((await page.request.post(proxy,{headers,data:{saleId,note:'',items:[{saleItemId:lineId,quantity:1}],tenantId:'b'}})).status(),422);
  assert.equal((await page.request.patch(`${proxy}/${saleId}/status`,{headers,data:{status:'completed',payments:[]}})).status(),422);
  assert.equal((await page.request.post(`${proxy}/${saleId}/refunds`,{headers:{...headers,Origin:'https://foreign.test'},data:{accountId,amount:1,paymentMethod:'cash',note:''}})).status(),403);
  assert.equal((await page.request.delete(`${proxy}/${saleId}`,{headers})).status(),404);
  await workspace.getByRole('button',{name:'Sales history',exact:true}).click();const manager=page.getByRole('dialog',{name:'Sales history'});
  async function enter(){await manager.getByRole('button',{name:'Open invoice INV-RETURN',exact:true}).click();await manager.getByRole('button',{name:'Sale returns and refunds',exact:true}).click();}
  await enter();const region=manager.getByRole('region',{name:'Sale returns and refunds',exact:true});
  async function create(){
    await region.getByRole('button',{name:'Create sale return',exact:true}).click();
    const modal=page.getByRole('dialog',{name:'Create sale return',exact:true});
    const input=modal.getByRole('textbox',{name:'Return quantity Return medicine',exact:true});
    await input.waitFor();
    assert.ok(await modal.evaluate(node=>{
      const footer=node.querySelector('footer').getBoundingClientRect();
      const body=node.querySelector('.tenant-sale-return-body').getBoundingClientRect();
      return node.matches(':modal')&&footer.top>=body.bottom-1&&footer.bottom<=innerHeight&&node.clientWidth>=node.scrollWidth;
    }));
    await input.fill('3');
    await modal.getByRole('button',{name:'Save pending return',exact:true}).click();
    await modal.getByRole('alert').filter({hasText:'Return quantity exceeds the available allowance.'}).waitFor();
    await input.fill('2');
    await modal.getByRole('button',{name:'Save pending return',exact:true}).click();
    const retry=modal.getByRole('button',{name:'Retry same save',exact:true});
    await retry.waitFor();
    await page.keyboard.press('Escape');
    await retry.click();
    await region.getByRole('button',{name:'Complete sale return',exact:true}).waitFor();
  }
  async function status(name){await region.getByRole('button',{name,exact:true}).click();await region.getByRole('checkbox').check();await region.getByRole('button',{name:'Confirm return status',exact:true}).click();await region.getByRole('button',{name:'Retry same save',exact:true}).click();await region.getByText('Return saved.',{exact:true}).waitFor();await region.getByRole('heading',{name:/SRET-/}).waitFor();}
  await create();await status('Reject sale return');assert.equal(rejected,1);assert.equal(moved,0);const desktop=page.viewportSize();await page.setViewportSize({width:390,height:650});await create();await page.setViewportSize(desktop);await status('Complete sale return');assert.equal(completed,1);assert.equal(moved,2);assert.equal(credit,10);await region.getByText('This credit is in the customer advance ledger. Use Customers → Refund advance to refund available wallet credit.',{exact:true}).waitFor();assert.equal(await region.getByRole('button',{name:'Refund customer',exact:true}).count(),0);
  await region.getByRole('button',{name:'Return filters',exact:true}).click();await manager.locator('.tenant-sales-filter:popover-open select').selectOption('rejected');await manager.locator('.tenant-sales-filter:popover-open').getByRole('button',{name:'Apply filters',exact:true}).click();await region.getByRole('button',{name:/SRET-1/}).waitFor();assert.equal(await region.locator('.sale-return-list li').count(),1);
  await region.getByRole('button',{name:'Back to invoice',exact:true}).click();await manager.getByRole('button',{name:'Close sales history'}).click();walkIn=true;completed=0;records.clear();await workspace.getByRole('button',{name:'Sales history',exact:true}).click();await enter();await create();await status('Complete sale return');await region.getByRole('button',{name:'Refund customer',exact:true}).click();await region.getByLabel('Customer refund account',{exact:true}).selectOption(accountId);await region.getByRole('textbox',{name:'Customer refund amount',exact:true}).fill('31');await region.getByRole('checkbox').check();await region.getByRole('button',{name:'Confirm customer refund',exact:true}).click();await region.getByRole('alert').filter({hasText:'Refund exceeds the current return credit.'}).waitFor();assert.equal(refunded,0);await region.getByRole('button',{name:'Refund full credit',exact:true}).click();await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.resolve('../outputs/tenant-sale-refund-mobile.png')});assert.ok(await manager.evaluate(n=>n.scrollWidth<=n.clientWidth));await region.getByRole('button',{name:'Confirm customer refund',exact:true}).click();await region.getByRole('button',{name:'Retry same save',exact:true}).click();await region.getByText('REFUND-OUT',{exact:true}).waitFor();assert.equal(refunded,1);assert.equal(await region.getByRole('button',{name:'Refund customer',exact:true}).count(),0);
  const mutations=upstream.filter(x=>x.path.startsWith('/api/v1/sale-returns')&&x.method!=='GET');for(let i=0;i<mutations.length;i+=2){assert.equal(mutations[i].key,mutations[i+1].key);assert.deepEqual(mutations[i].body,mutations[i+1].body);}assert.ok(mutations.every(x=>x.tenant==='a'&&x.authorization==='Bearer fixture-http-only'));
  foreign=true;await region.getByRole('button',{name:'Reload returns',exact:true}).click();await region.getByRole('alert').filter({hasText:'Return list could not be verified.'}).waitFor();assert.equal(await region.locator('.sale-return-list li').count(),0);foreign=false;await region.getByRole('button',{name:'Back to invoice',exact:true}).click();await manager.getByRole('button',{name:'Close sales history'}).click();fixture.readOnly=true;await page.evaluate(()=>dispatchEvent(new Event('focus')));await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.getAttribute('aria-busy')==='false');await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await workspace.getByRole('button',{name:'Sales history',exact:true}).click();await enter();await region.getByRole('button',{name:/SRET-3/}).click();await region.getByText('REFUND-OUT',{exact:true}).waitFor();await page.screenshot({path:path.resolve('../outputs/tenant-sale-return-dark-mobile.png')});assert.equal(await region.getByRole('button',{name:'Create sale return',exact:true}).count(),0);assert.deepEqual(errors,[]);
  await region.getByRole('button',{name:'Back to invoice',exact:true}).click();await manager.getByRole('button',{name:'Close sales history'}).click();
  await workspace.getByRole('button',{name:'Returns & refunds',exact:true}).click();const directory=page.getByRole('dialog',{name:'Returns & refunds',exact:true});
  await directory.getByRole('button',{name:'Open return SRET-3',exact:true}).waitFor();await directory.getByRole('button',{name:'Open return SRET-3',exact:true}).click();
  const detail=page.getByRole('dialog',{name:'Invoice details',exact:true});const directReturn=detail.getByRole('region',{name:'Sale returns and refunds',exact:true});
  await directReturn.getByText('REFUND-OUT',{exact:true}).waitFor();assert.ok(await directory.evaluate(n=>n.scrollWidth<=n.clientWidth));
  await directReturn.getByRole('button',{name:'Back to invoice',exact:true}).click();await detail.getByRole('button',{name:'Close invoice details',exact:true}).click();
  await directory.getByRole('button',{name:'Close returns and refunds',exact:true}).click();
  completed=0;records.clear();await workspace.getByRole('button',{name:'Sales history',exact:true}).click();await enter();await region.getByText('No returns for this invoice.',{exact:true}).waitFor();assert.equal(source().status,'completed');assert.equal(await region.getByRole('button',{name:'Create sale return',exact:true}).count(),0);
  console.log('PASS sale returns actual Next BFF: quantity limits, reservation rejection, completion, due-first advance credit, walk-in refund cap, same-key response-loss retries, close protection, scoped filters, foreign responses, read-only and mobile themes.');
 }};return fixture;
};
