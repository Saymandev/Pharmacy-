/* eslint @typescript-eslint/no-require-imports: "off" */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process');
const a1='11111111-1111-4111-8111-111111111111',a2='22222222-2222-4222-8222-222222222222',b1='33333333-3333-4333-8333-333333333333';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function listen(server){await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return server.address().port;}
(async()=>{
 const notificationMode=process.env.TENANT_NOTIFICATION_TEST==='1';let notificationRead=false,notificationVersion=1,foreignNotification=false,notificationOutageOnce=false;
 const profileMode=process.env.TENANT_SHOP_PROFILE_TEST==='1';
 let shopProfile={revision:0,name:'Main Pharmacy',address:'',phone:'',logoMediaId:null},profileCommits=0;const profileReceipts=new Map();
 const financeMode=process.env.TENANT_FINANCE_TEST==='1';let financePosts=0,financeAccount=null,movementPosts=0;
 const catalogMode=process.env.TENANT_CATALOG_TEST==='1';
 const teamFixture=process.env.TENANT_HR_TEST==='1'?require('./tenant-hr.fixture.cjs')({branchId:a1,secondBranch:b1}):process.env.TENANT_TEAM_INVITATIONS_TEST==='1'?require('./team-invitations.fixture.cjs')({branchId:a1,secondBranch:a2}):process.env.TENANT_TEAM_TEST==='1'?require('./tenant-team.fixture.cjs')({branchId:a1,secondBranch:a2}):null;
 const mediaFixture=process.env.TENANT_MEDIA_TEST==='1'?require('./tenant-media.fixture.cjs')({branchId:a1}):null;
 let billingCutoff=0;
 const billingFixture=process.env.TENANT_BILLING_PORTAL_TEST==='1'?require('./billing-portal.fixture.cjs')():null;
 const customizationFixture=process.env.TENANT_CUSTOMIZATION_TEST==='1'?require('./customization-editor.fixture.cjs')():null;
 const registerMode=process.env.TENANT_REGISTER_TEST==='1';let register=null,registerWrites=0,foreignRegister=false;const registers=[];
 let posRegisterClosed=false;
 const draftMode=process.env.TENANT_DRAFT_TEST==='1';let draftCompletionAccess=false;
 const posCreditMode=process.env.TENANT_POS_CREDIT_TEST==='1';const posMode=process.env.TENANT_POS_TEST==='1'||posCreditMode||draftMode;let posWrites=0,posConflict=!posCreditMode&&!draftMode,foreignPosReply=false;
 let customerBalance=20,customerReads=0,foreignPosCustomers=false,noAdvancePermission=false;
 const posCustomerId='66666666-6666-4666-8666-666666666666';
 const customerMode=process.env.TENANT_CUSTOMER_TEST==='1';let customerRow=null,customerCreates=0,customerEdits=0,customerReceived=0,customerRefunded=0,profileConflict=true,foreignLedger=false,foreignCustomerSale=false,customerReadOnly=false;const customerEvents=[];
 const pendingMode=process.env.TENANT_PENDING_TEST==='1';let pendingInitialized=false,pendingConflict=!draftMode,pendingCompletes=0,pendingRejects=0,holdPendingList=false;
 const saleReturnMode=process.env.TENANT_SALE_RETURN_TEST==='1';
 const reportMode=process.env.TENANT_REPORT_TEST==='1';
 const salesMode=process.env.TENANT_SALES_TEST==='1'||pendingMode||draftMode||saleReturnMode;let historySale=null,historyWrites=0,historyReads=0,historyMakeStale=false,foreignHistorySale=false,historyReadOnly=false;
 const bulkMode=process.env.TENANT_BULK_TEST==='1';let bulkImports=0,priceWrites=0,batchCost=10,batchMrp=20,priceConflict=false;
 let masterName='',masterBangla='',deleteConflict=true;
 let supplierRow=null,supplierCreates=0,supplierDeleteConflict=true;
 let purchaseCreates=0,purchaseReceived=0;
 const purchaseRecords=new Map();let statusWrites=0,foreignPurchases=false,denyPurchases=false;
 let paymentWrites=0,paymentOut=0,cashRegisterOpen=false,foreignPaymentAccounts=false;
 const bankAccountId='88888888-8888-4888-8888-888888888888',cashAccountId='99999999-9999-4999-8999-999999999999';
 const returnRecords=new Map();let returnCreates=0,returnStatusWrites=0,returnMoved=0,refundWrites=0,refundIn=0,foreignReturns=false;
 const formMode=process.env.TENANT_MEDICINE_FORM_TEST==='1';
 const stockMode=process.env.TENANT_STOCK_FORM_TEST==='1',stockIdA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',freshMedicineId='77777777-7777-4777-8777-777777777777';
 const transferMode=process.env.TENANT_TRANSFER_TEST==='1';let targetQuantity=0,transferWrites=0,forceTransferConflict=false,foreignHistory=false,denyHistory=false;const transferMovements=[];
 let stockQuantityA=5,openingCreates=0,adjustmentWrites=0,forceStockConflict=false;const openingRows=[];
 const referenceId='55555555-5555-4555-8555-555555555555',medicineId='44444444-4444-4444-8444-444444444444';
 const saleReturnFixture=saleReturnMode?require('./tenant-sale-returns.fixture.cjs')({branchId:a1,saleId:referenceId,lineId:medicineId,customerId:posCustomerId,stockId:stockIdA,accountId:cashAccountId}):null;
 const reportFixture=reportMode?require('./tenant-reports.fixture.cjs')({branchId:a1,secondBranch:a2,foreignBranch:b1}):null;
 let savedName='',savedVersion='2026-11-10T00:00:00.000Z',forceConflict=false,creates=0,updates=0;const savedKeys=new Map();
 let browser,child,logs='',revoked=false,late=false,release,releaseCatalog,denyCatalog=false,foreignCatalog=false;const upstream=[];
 const shop=id=>({tenant:{id,name:id==='a'?'Main Pharmacy':'Second Pharmacy',slug:id},membershipId:'member-'+id,userId:'u',role:{id:'role-'+id,name:id==='a'?'Manager':'Cashier'},permissions:id==='a'?['sale:read','report:read','stock:read',...(reportMode&&!reportFixture.readOnly?['report:export']:[]),...(saleReturnMode?['sale-return:read',...(saleReturnFixture.readOnly?[]:['sale-return:create','sale-return:update'])]:[]),...(catalogMode?['medicine:read']:[]),...(stockMode||transferMode?['stock:create','stock:update']:[]),...(bulkMode?['medicine-category:create','medicine-category:update','medicine-category:delete']:[]),...(formMode||bulkMode?['medicine:create','medicine:update',...['category','generic','group','manufacturer','unit'].map(name=>`medicine-${name}:read`)]:[])]:['stock:read'],allBranches:id==='a',branchIds:id==='a'?[]:[b1],homeBranchId:id==='a'?a1:null});
 const row=(tenant,id,name)=>({id,tenantId:tenant,name,isActive:true});
 const supplierContext=id=>{const value=shop(id);if(profileMode&&id==='a'){value.role.name='Shop owner';value.permissions.push('settings:read','settings:update','media:create');}if(notificationMode)value.permissions.push('notification:read','notification:update');if(financeMode)value.permissions.push('account:read','transaction:read','account:create','account:update','transaction:transfer','transaction:withdraw','expense:create','expense-category:read');if(process.env.TENANT_HR_TEST==='1'&&id==='a')value.permissions.push(...teamFixture.hrCaps);if(teamFixture&&id==='a')value.permissions.push('user:read','role:read',...(teamFixture.readOnly?[]:['user:update','user:delete','role:create','role:update','role:delete']));if(mediaFixture&&id==='a')value.permissions.push('media:read',...(mediaFixture.readOnly?[]:['media:create','media:update','media:delete']));if(salesMode&&id==='a'&&!historyReadOnly&&(!draftMode||draftCompletionAccess))value.permissions.push('sale:update','account:read','cash-register:read');if(customerMode&&id==='a')value.permissions.push('customer:read',...(customerReadOnly?[]:['customer:create','customer:update','account:read','cash-register:read']));if(posCreditMode&&id==='a')value.permissions.push('customer:create');if((posCreditMode||pendingMode)&&id==='a')value.permissions.push('customer:read',...(noAdvancePermission?[]:['customer:update']));if(posMode&&id==='a')value.permissions.push('medicine:read','medicine-category:read','medicine-group:read','sale:create',...(!draftMode?['account:read','cash-register:read']:[]));if(registerMode&&id==='a')value.permissions.push('cash-register:read','cash-register:create','cash-register:update');if(bulkMode&&id==='a')value.permissions.push('supplier:read','supplier:create','supplier:update','supplier:delete','purchase:create','purchase:read','purchase:update','account:read');if(customizationFixture&&id==='a')value.permissions.push('settings:read','settings:update');return value;};
 const branches={a:[row('a',a1,'Main counter'),row('a',a2,'Rear counter')],b:[row('b',b1,'Second counter')]};
 const stub=http.createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const raw=Buffer.concat(chunks),multipart=String(req.headers['content-type']??'').startsWith('multipart/form-data'),body=raw.length&&!multipart&&String(req.headers['content-type']??'').includes('application/json')?JSON.parse(raw.toString()):undefined;
  const url=new URL(req.url,'http://fixture'),tenant=req.headers['x-tenant-id'],key=req.headers['idempotency-key'];upstream.push({path:url.pathname,query:Object.fromEntries(url.searchParams),tenant,authorization:req.headers.authorization,method:req.method,body,key});
  if(profileMode&&url.pathname==='/api/v1/settings/shop-profile'){
   if(req.method==='PATCH'){
    if(!profileReceipts.has(key)){
     shopProfile={...body,revision:body.revision+1};profileCommits++;profileReceipts.set(key,shopProfile);
     res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Save committed but response lost'}));return;
    }
    assert.deepEqual(profileReceipts.get(key),shopProfile,'retry must not change the committed profile');
   }
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:shopProfile}));return;
  }
  if(profileMode&&url.pathname==='/api/v1/media/upload-multiple'){
   assert.equal(url.searchParams.get('purpose'),'branding');assert.equal(url.searchParams.has('branchId'),false);
   res.writeHead(201,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:[{id:referenceId,tenantId:tenant,branchId:null,purpose:'branding',type:'image',state:'READY'}]}));return;
  }
  if(notificationMode&&url.pathname==='/api/v1/auth/socket-ticket'){
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{ticket:'fixture-notifications-ticket',namespace:'/tenant'}}));return;
  }
  if(notificationMode&&url.pathname.startsWith('/api/v1/communication/notifications')){
   if(notificationOutageOnce){notificationOutageOnce=false;res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Temporary notification outage'}));return;}
   const row={id:referenceId,tenantId:foreignNotification?'b':tenant,userId:'u',branchId:a1,title:`Shop notice ${notificationVersion}`,message:'Fixture message',createdAt:'2026-11-24T00:00:00Z',isRead:notificationRead};
   const rows=notificationRead&&url.searchParams.get('isRead')==='false'?[]:[row];
   if(req.method==='PATCH')notificationRead=true;
   const data=req.method==='PATCH'?{count:1}:{data:rows,unreadCount:notificationRead?0:1,pagination:{page:1,pageSize:20,totalItems:rows.length,totalPages:rows.length,hasPreviousPage:false,hasNextPage:false}};
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data}));return;
  }
  if(financeMode&&['/api/v1/finance/expenses','/api/v1/finance/expenses/categories','/api/v1/finance/accounts/payment-options'].includes(url.pathname)){
   const posting=req.method==='POST';
   const data=posting?{...body,id:referenceId,tenantId:tenant,status:'posted',transactions:[{txnType:'expense',flowType:'out',amount:body.amount,paymentMethod:body.paymentMethod}]}:
    url.pathname.endsWith('categories')?[{id:referenceId,tenantId:tenant,parentId:null,name:'Operating expenses'}]:[{id:cashAccountId,tenantId:tenant,name:'Till',type:'cash'}];
   if(posting&&++financePosts===1){res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Response lost'}));return;}
   res.writeHead(posting?201:200,{'content-type':'application/json'});
   res.end(JSON.stringify({success:true,data,...(posting?{}:{meta:{page:1,pageSize:20,totalItems:1,totalPages:1,hasPreviousPage:false,hasNextPage:false}})}));return;
  }
  if(financeMode&&url.pathname.startsWith('/api/v1/finance/accounts')&&['POST','PATCH'].includes(req.method)){
   financeAccount={...financeAccount,...body,id:referenceId,tenantId:tenant,currentBalance:body.openingBalance??financeAccount?.currentBalance??0};
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:financeAccount}));return;
  }
  if(financeMode&&req.method==='POST'&&url.pathname.startsWith('/api/v1/finance/transactions/')){
   const base={id:referenceId,tenantId:tenant,branchId:body.branchId,amount:body.amount};
   const transfer=url.pathname.endsWith('/transfer');
   const data=transfer?{transferId:referenceId,transferOut:{...base,accountId:body.fromAccountId,flowType:'out',txnType:'transfer',transferId:referenceId},transferIn:{...base,id:cashAccountId,accountId:body.toAccountId,flowType:'in',txnType:'transfer',transferId:referenceId}}:
    {...base,txnType:'withdraw',flowType:'out',accountId:body.accountId,paymentMethod:body.paymentMethod};
   if(++movementPosts===1){res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Response lost'}));return;}
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data}));return;
  }
  if(financeMode&&url.pathname==='/api/v1/finance/accounts'&&url.searchParams.get('isActive')==='true'){
   const data=[{id:referenceId,tenantId:tenant,name:'Bank',type:'bank',isActive:true,currentBalance:'100.00'},{id:cashAccountId,tenantId:tenant,name:'Till',type:'cash',isActive:true,currentBalance:'50.00'}];
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data,meta:{page:1,pageSize:20,totalItems:2,totalPages:1,hasPreviousPage:false,hasNextPage:false}}));return;
  }
  if(financeMode&&['/api/v1/finance/accounts','/api/v1/finance/transactions'].includes(url.pathname)){
   const kind=url.searchParams.get('txnType');
   const data=url.pathname.endsWith('accounts')?[financeAccount??{id:referenceId,tenantId:tenant,name:'Shop bank',type:'bank',currentBalance:'350.00'}]:[{id:referenceId,tenantId:tenant,branchId:url.searchParams.get('branchId'),txnId:kind==='income'?'IN-1':kind==='expense'?'OUT-1':'TX-1',txnType:kind??'sale',flowType:kind==='expense'?'out':'in',note:'Fixture movement',amount:'30.00',createdAt:'2026-11-01T10:00:00Z'}];
   res.writeHead(200,{'content-type':'application/json'});
   res.end(JSON.stringify({success:true,data,meta:{page:1,pageSize:20,totalItems:1,totalPages:1,hasPreviousPage:false,hasNextPage:false}}));return;
  }
  const posCatalog=url.pathname==='/api/v1/pos/medicines';
  if(posCatalog)url.pathname='/api/v1/pharmacy/medicines';
  if(saleReturnFixture&&saleReturnFixture.handle(req,res,url,body,key,tenant))return;
  if(customizationFixture&&customizationFixture.handle(req,res,url,body,tenant))return;
  if(billingFixture&&url.pathname==='/api/v1/workspace/entitlement-ticket'){
   res.writeHead(200,{'content-type':'application/json'});
   res.end(JSON.stringify({success:true,data:{ticket:'fixture-entitlements-ticket',namespace:'/tenant'}}));
   return;
  }
  if(billingFixture&&billingFixture.handle(req,res,url,body,key,tenant,raw))return;
  if(mediaFixture&&await mediaFixture.handle(req,res,url,body,key,tenant,raw))return;
  if(teamFixture&&teamFixture.handle(req,res,url,body,key,tenant))return;
  if(reportFixture&&reportFixture.handle(req,res,url,tenant))return;
  if(url.pathname==='/api/v1/settings/customization/active'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{configs:{current:{theme:{palette:tenant==='a'?'ocean':'violet',density:'compact'}}}}}));return;}
  if(customerMode&&url.pathname.startsWith('/api/v1/sales')&&req.method==='GET'){
   const personId=customerRow?.id??posCustomerId,customer={id:personId,tenantId:tenant,name:customerRow?.name??'Customer',phone:customerRow?.phone??'010123',isWalkIn:false};
   const invoice={id:referenceId,tenantId:tenant,branchId:a1,customerId:foreignCustomerSale?'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb':personId,customer,invoiceNumber:'INV-CUSTOMER-1',type:'pos',status:'completed',paymentStatus:'partial',createdAt:'2026-11-11T04:00:00Z',totalPrice:'30',discountAmount:'0',taxAmount:'0',netPrice:'30',paidAmount:'20',dueAmount:'10',note:'Customer invoice',returnTotal:'0',returnDueReduction:'0',advanceApplied:'0',transactions:[],saleItems:[{id:medicineId,tenantId:tenant,branchId:a1,saleId:referenceId,stockId:stockIdA,itemName:'Customer medicine',unit:'Pcs',quantity:'2',price:'15',discountAmount:'0',totalPrice:'30'}]};
   const q=url.searchParams,search=(q.get('search')??'').toLowerCase(),matching=!!customerRow&&q.get('branchId')===a1&&q.get('customerId')===personId&&(!q.get('status')||q.get('status')===invoice.status)&&(!search||invoice.invoiceNumber.toLowerCase().includes(search));
   const data=url.pathname==='/api/v1/sales'?(matching?[invoice]:[]):invoice;
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data,...(Array.isArray(data)?{meta:{page:Number(q.get('page')||1),pageSize:20,totalItems:data.length,totalPages:data.length?1:0,hasNextPage:false,hasPreviousPage:false}}:{})}));return;
  }
  if(salesMode&&url.pathname.startsWith('/api/v1/sales')&&!(draftMode&&url.pathname==='/api/v1/sales'&&req.method==='POST')){
   const respond=(status,data,message,meta)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message,...(meta?{meta}:{})}));};
   if(pendingMode&&holdPendingList&&req.method==='GET'&&url.pathname==='/api/v1/sales'){holdPendingList=false;release=()=>respond(503,null,'Background list unavailable');return;}
   historySale??={id:referenceId,tenantId:'a',branchId:a1,customerId:posCustomerId,customer:{id:posCustomerId,tenantId:'a',name:'History customer',phone:'010654321',isWalkIn:false},invoiceNumber:'INV-HISTORY-1',type:'pos',status:'completed',paymentStatus:'partial',createdAt:'2000-01-01T04:00:00Z',totalPrice:'30',discountAmount:'1',taxAmount:'1.45',netPrice:'30.45',paidAmount:'10',dueAmount:'20.45',note:null,returnTotal:'0',returnDueReduction:'0',advanceApplied:'0',transactions:[],saleItems:[{id:medicineId,tenantId:'a',saleId:referenceId,branchId:a1,stockId:stockIdA,itemName:'History medicine',unit:'Pcs',quantity:'2',price:'15',discountAmount:'0',totalPrice:'30',batchNumber:'PRIVATE-BATCH'}]};
   if(pendingMode&&!pendingInitialized){pendingInitialized=true;historySale={...historySale,status:'pending',paymentStatus:'due',paidAmount:'0',dueAmount:historySale.netPrice};}
   const exposed=value=>foreignHistorySale?{...value,branchId:b1}:value;
   if(req.method==='PATCH'){if(savedKeys.has(key)){respond(200,exposed(savedKeys.get(key)));return;}if(historySale.status!=='pending'){respond(409,null,'Sale status is final');return;}if(body.status==='completed'&&pendingConflict){pendingConflict=false;respond(409,null,'Insufficient unreserved stock');return;}const paid=body.payments.reduce((n,p)=>n+p.amount,body.advanceAmount),due=Math.round((Number(historySale.netPrice)-paid)*100)/100;if(body.status==='completed'){pendingCompletes++;stockQuantityA-=2;customerBalance-=body.advanceAmount;}else pendingRejects++;historySale={...historySale,status:body.status,paidAmount:String(paid),dueAmount:String(due),advanceApplied:String(body.advanceAmount),paymentStatus:due===0?'paid':paid>0?'partial':'due',transactions:body.payments.map(p=>({...p,id:'dddddddd-dddd-4ddd-8ddd-000000000001',tenantId:'a',branchId:a1,saleId:referenceId,txnId:'PENDING-PAY',flowType:'in',createdAt:'2026-11-11T06:00:00Z'}))};savedKeys.set(key,historySale);respond(503,null,'Pending response lost after commit');return;}
   if(req.method==='POST'){if(savedKeys.has(key)){respond(200,exposed(savedKeys.get(key)));return;}if(body.amount>Number(historySale.dueAmount)){respond(409,null,'Payment exceeds completed invoice due');return;}historyWrites++;const paid=Number(historySale.paidAmount)+body.amount,due=Math.round((Number(historySale.dueAmount)-body.amount)*100)/100;historySale={...historySale,paidAmount:String(paid),dueAmount:String(due),paymentStatus:due===0?'paid':'partial',transactions:[...historySale.transactions,{id:'dddddddd-dddd-4ddd-8ddd-000000000001',tenantId:'a',branchId:a1,saleId:referenceId,accountId:body.accountId,txnId:'COLLECT-1',amount:String(body.amount),paymentMethod:body.paymentMethod,flowType:'in',createdAt:'2026-11-11T06:00:00Z'}]};savedKeys.set(key,historySale);respond(503,null,'Collection response lost after commit');return;}
   if(url.pathname==='/api/v1/sales'){const q=url.searchParams,search=(q.get('search')??'').toLowerCase();const data=[historySale].filter(r=>r.branchId===q.get('branchId')&&(!q.get('status')||q.get('status')===r.status)&&(!q.get('paymentStatus')||q.get('paymentStatus')===r.paymentStatus)&&(!q.get('hasDue')||(q.get('hasDue')==='true')===(Number(r.dueAmount)>0))&&(!q.get('customerId')||q.get('customerId')===r.customerId)&&(!q.get('invoiceNumber')||q.get('invoiceNumber')===r.invoiceNumber)&&(!search||[r.invoiceNumber,r.customer.name,r.customer.phone].some(v=>v.toLowerCase().includes(search)))).map(exposed);respond(200,data,undefined,{page:Number(q.get('page')||1),pageSize:20,totalItems:data.length,totalPages:data.length?1:0,hasNextPage:false,hasPreviousPage:false});return;}
   historyReads++;if(historyMakeStale){historyMakeStale=false;historySale={...historySale,paidAmount:'15',dueAmount:'15.45',transactions:[...historySale.transactions,{id:'cccccccc-cccc-4ccc-8ccc-000000000001',tenantId:'a',branchId:a1,saleId:referenceId,accountId:bankAccountId,txnId:'OTHER-PAYMENT',amount:'5',paymentMethod:'card',flowType:'in',createdAt:'2026-11-11T05:00:00Z'}]};}respond(200,exposed(historySale));return;
  }
  if((customerMode||posCreditMode&&req.method==='POST')&&url.pathname.startsWith('/api/v1/customers')){
   const respond=(status,data,message,meta)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message,...(meta?{meta}:{})}));};
   if(req.method==='POST'||req.method==='PATCH'){
    if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}
    if(req.method==='POST'&&url.pathname==='/api/v1/customers'){customerCreates++;customerRow={...body,id:posCustomerId,tenantId:tenant,customerNumber:'CUS-CUSTOMER',isWalkIn:false,balance:'0',updatedAt:'2026-11-11T01:00:00Z'};savedKeys.set(key,customerRow);respond(503,null,'Customer response lost after commit');return;}
    if(req.method==='PATCH'){if(profileConflict||body.expectedUpdatedAt!==customerRow.updatedAt){profileConflict=false;customerRow={...customerRow,updatedAt:'2026-11-11T02:00:00Z'};respond(409,null,'Customer was changed. Reload before editing.');return;}customerEdits++;const {expectedUpdatedAt,...fields}=body;void expectedUpdatedAt;customerRow={...customerRow,...fields,updatedAt:'2026-11-11T03:00:00Z'};savedKeys.set(key,customerRow);respond(503,null,'Profile response lost after commit');return;}
    const kind=url.pathname.endsWith('/advance-refunds')?'refunded':'received';if(kind==='refunded'&&body.amount>Number(customerRow.balance)){respond(409,null,'Insufficient customer advance');return;}
    if(kind==='received')customerReceived++;else customerRefunded++;customerRow={...customerRow,balance:String(Number(customerRow.balance)+(kind==='received'?body.amount:-body.amount))};
    const sequence=customerEvents.length+1,result={id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(sequence).padStart(12,'0')}`,tenantId:tenant,customerId:customerRow.id,branchId:body.branchId,kind,sequence,amount:String(body.amount),balanceAfter:customerRow.balance,createdAt:'2026-11-11T06:00:00Z',createdById:'u',accountId:body.accountId,transactionId:referenceId,paymentMethod:body.paymentMethod,note:body.note,saleId:null,saleReturnId:null};customerEvents.unshift(result);savedKeys.set(key,result);respond(503,null,'Advance response lost after commit');return;
   }
   if(url.pathname.endsWith('/ledger')){const data=customerEvents.filter(e=>e.branchId===url.searchParams.get('branchId')&&(!url.searchParams.get('kind')||e.kind===url.searchParams.get('kind'))),page=Number(url.searchParams.get('page')||1);respond(200,{tenantId:foreignLedger?'b':tenant,customerId:posCustomerId,branchId:url.searchParams.get('branchId'),balance:customerRow.balance,data,pagination:{page,pageSize:20,totalItems:data.length,totalPages:data.length?1:0,hasNextPage:false,hasPreviousPage:false}});return;}
   if(url.pathname==='/api/v1/customers'){const q=url.searchParams;let data=customerRow?[customerRow].filter(r=>!q.get('search')||r.name.includes(q.get('search'))||r.phone.includes(q.get('search'))):[];if(q.has('hasAdvance')){assert.ok(['true','false'].includes(q.get('hasAdvance')));data=data.filter(r=>q.get('hasAdvance')==='true'?Number(r.balance)>0:Number(r.balance)===0);}respond(200,data,undefined,{page:Number(q.get('page')||1),pageSize:20,totalItems:data.length,totalPages:data.length?1:0,hasNextPage:false,hasPreviousPage:false});return;}
   respond(customerRow?200:404,customerRow);return;
  }
  if((posCreditMode||pendingMode)&&url.pathname.startsWith('/api/v1/customers')&&req.method==='GET'){
   const person={id:posCustomerId,tenantId:foreignPosCustomers?'b':tenant,name:'Registered customer',phone:'010123456',customerNumber:'CUS-REGISTERED',balance:String(customerBalance),isWalkIn:false};let data=person,meta;
   if(url.pathname==='/api/v1/customers'){data=[person];meta={page:Number(url.searchParams.get('page')||1),pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false};}else customerReads++;
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data,...(meta?{meta}:{})}));return;
  }
  if(posMode&&url.pathname==='/api/v1/sales'&&req.method==='POST'){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(savedKeys.has(key)){const result=savedKeys.get(key);respond(200,foreignPosReply?{...result,userId:'other'}:result);return;}
   if(posConflict){posConflict=false;respond(409,null,'Insufficient unreserved stock');return;}
   posWrites++;const gross=body.saleItems.reduce((n,l)=>n+l.price*l.quantity,0),tax=Math.round((gross-body.discountAmount)*body.taxPercentage)/100,net=gross-body.discountAmount+tax;
   const paid=body.payments.reduce((n,p)=>n+p.amount,body.advanceAmount),due=Math.round((net-paid)*100)/100;
   const result={id:referenceId,tenantId:tenant,branchId:body.branchId,customerId:body.customerId??referenceId,userId:'u',invoiceNumber:'INV-TENANT-1',type:'pos',status:body.status,paymentStatus:due===0&&body.status!=='pending'?'paid':paid>0?'partial':'due',totalPrice:String(gross),discountAmount:String(body.discountAmount),taxAmount:String(tax),netPrice:String(net),paidAmount:String(paid),dueAmount:String(due),createdAt:'2026-11-11T06:00:00Z',note:body.note,returnTotal:'0',returnDueReduction:'0',advanceApplied:String(body.advanceAmount),transactions:[],customer:{id:body.customerId??referenceId,tenantId:tenant,name:body.customerId?'Registered customer':'Walk-in Customer',phone:'0000000000',isWalkIn:!body.customerId},saleItems:body.saleItems.map(l=>({...l,id:medicineId,saleId:referenceId,tenantId:tenant,branchId:body.branchId,itemName:'Main medicine',unit:'Pcs',quantity:String(l.quantity),price:String(l.price),discountAmount:'0',totalPrice:String(l.price*l.quantity),batchNumber:'SHOULD-NOT-BE-ON-RECEIPT'}))};
   if(body.status==='completed')result.receiptSnapshot={schemaVersion:1,tenantId:tenant,branchId:body.branchId,name:'Main Pharmacy',branchName:'DO-NOT-PRINT-BRANCH',address:'',phone:'',footer:'',brandingRevision:1,template:'standard',templateVersion:1,issuedBy:{userId:'u',username:'verified.cashier',name:'Nusrat Akter'}};
   savedKeys.set(key,result);if(draftMode)historySale=result;customerBalance-=body.advanceAmount;if(body.status==='completed')stockQuantityA-=body.saleItems.reduce((n,l)=>n+l.quantity,0);respond(503,null,'Sale response lost after commit');return;
  }
  if((posMode||customerMode||salesMode)&&url.pathname.endsWith('/cash-register/active')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{tenantId:tenant,branchId:url.searchParams.get('branchId'),userId:'u',session:posRegisterClosed?null:{id:referenceId,tenantId:tenant,branchId:url.searchParams.get('branchId'),userId:'u',status:'open',openingBalance:'100',closingBalance:'100',actualBalance:null,difference:null,openingNote:null,closingNote:null,openedAt:'2026-11-11T00:00:00Z',closedAt:'2026-11-11T00:00:00Z'}}}));return;}
  if(registerMode&&url.pathname.startsWith('/api/v1/pharmacy/cash-register')){
   const respond=(status,data,meta)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,...(meta?{meta}:{}),message:status>=400?'Response lost after commit':undefined}));};
   const meta={page:1,pageSize:20,totalItems:registers.length,totalPages:registers.length?1:0,hasNextPage:false,hasPreviousPage:false};
   if(req.method==='POST'){if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}registerWrites++;if(url.pathname.endsWith('/open')){register={id:referenceId,tenantId:tenant,branchId:body.branchId,userId:'u',status:'open',openingBalance:body.openingBalance,closingBalance:body.openingBalance,actualBalance:null,difference:null,openingNote:body.openingNote,closingNote:null,openedAt:'2026-11-11T01:00:00Z',closedAt:'2026-11-11T01:00:00Z'};registers.unshift(register);}else{register={...register,status:'closed',actualBalance:body.actualBalance,difference:body.actualBalance-register.closingBalance,closingNote:body.closingNote};registers[0]=register;}savedKeys.set(key,register);respond(503,null);return;}
   if(url.pathname.endsWith('/active')){respond(200,{tenantId:tenant,branchId:url.searchParams.get('branchId'),userId:'u',session:foreignRegister?{...register,userId:'other'}:register?.status==='open'?register:null});return;}
   if(url.pathname.endsWith('/movements')){respond(200,[],{...meta,totalItems:0,totalPages:0});return;}
   respond(200,registers,meta);return;
  }
  if(bulkMode&&url.pathname.endsWith('/returnable-items')){
   const purchase=purchaseRecords.get(url.pathname.split('/')[5]);const items=purchase.purchaseItems.map(item=>{const returns=[...returnRecords.values()].filter(row=>row.purchaseId===purchase.id),completed=returns.filter(row=>row.status==='completed').flatMap(row=>row.purchaseReturnItems).filter(row=>row.purchaseItemId===item.id).reduce((sum,row)=>sum+Number(row.quantity),0),reserved=returns.filter(row=>row.status==='pending').flatMap(row=>row.purchaseReturnItems).filter(row=>row.purchaseItemId===item.id).reduce((sum,row)=>sum+Number(row.quantity),0);return {...item,quantity:String(item.quantity),stockId:stockIdA,availableStock:Number(item.quantity)-completed,remainingAllowance:Number(item.quantity)-completed-reserved};});res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:{purchaseId:purchase.id,branchId:purchase.branchId,supplierId:purchase.supplierId,items}}));return;
  }
  if(bulkMode&&url.pathname.startsWith('/api/v1/pharmacy/purchase-returns')){
   const respond=(status,data,message,meta)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message,...(meta?{meta}:{})}));};
   if(tenant!=='a'){respond(403,null,'Return access denied');return;}const id=url.pathname.split('/')[5],action=url.pathname.split('/')[6];
   if(req.method==='GET'){if(id){const record=returnRecords.get(id);respond(200,foreignReturns?{...record,tenantId:'b'}:record);return;}const page=Number(url.searchParams.get('page')||1),rows=[...returnRecords.values()].filter(row=>row.purchaseId===url.searchParams.get('purchaseId')&&row.branchId===url.searchParams.get('branchId')&&(!url.searchParams.get('status')||row.status===url.searchParams.get('status')));respond(200,foreignReturns?rows.map(row=>({...row,tenantId:'b'})):rows,undefined,{page,pageSize:20,totalItems:rows.length,totalPages:rows.length?1:0,hasNextPage:false,hasPreviousPage:page>1});return;}
   if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}
   if(!id){const purchase=purchaseRecords.get(body.purchaseId);returnCreates++;const returnId=`66666666-6666-4666-8666-${String(returnCreates).padStart(12,'0')}`,net=Number(purchase.totalPrice)-Number(purchase.discountAmount),items=body.items.map(input=>{const source=purchase.purchaseItems.find(item=>item.id===input.purchaseItemId);return {id:`55555555-5555-4555-8555-${String(returnCreates).padStart(12,'0')}`,tenantId:tenant,purchaseReturnId:returnId,purchaseItemId:source.id,sourcePurchaseId:purchase.id,medicineId:source.medicineId,itemName:source.itemName,unit:source.unit,batchNumber:source.batchNumber,quantity:String(input.quantity),totalPrice:Number(source.totalPrice)*input.quantity/Number(source.quantity)};});const total=items.reduce((sum,item)=>sum+net*Number(item.quantity)/Number(purchase.purchaseItems.find(source=>source.id===item.purchaseItemId).quantity),0);
    const result={id:returnId,tenantId:tenant,purchaseId:purchase.id,branchId:purchase.branchId,supplierId:purchase.supplierId,poNumber:purchase.poNumber,status:'pending',reason:body.reason,note:body.note,createdAt:'2026-11-11T06:00:00Z',totalPrice:total,dueReduction:0,supplierCredit:0,refundedAmount:0,refundableCredit:0,purchaseReturnItems:items,transactions:[]};returnRecords.set(returnId,result);savedKeys.set(key,result);respond(503,null,'Return response lost');return;}
   const before=returnRecords.get(id);
   if(action==='status'){if(before.status!=='pending'){respond(409,null,'Return status is final');return;}returnStatusWrites++;let result={...before,status:body.status};if(body.status==='completed'){const purchase=purchaseRecords.get(before.purchaseId),reduction=Math.min(Number(purchase.dueAmount),Number(before.totalPrice)),due=Number(purchase.dueAmount)-reduction,credit=Number(before.totalPrice)-reduction;purchaseRecords.set(purchase.id,{...purchase,dueAmount:due,paymentStatus:due===0?'paid':Number(purchase.paidAmount)>0?'partial':'due'});returnMoved+=before.purchaseReturnItems.reduce((sum,item)=>sum+Number(item.quantity),0);result={...result,dueReduction:reduction,supplierCredit:credit,refundableCredit:credit};}returnRecords.set(id,result);savedKeys.set(key,result);respond(503,null,'Return status response lost');return;}
   if(action==='refunds'){if(before.status!=='completed'||body.amount>Number(before.refundableCredit)){respond(409,null,'Refund exceeds completed supplier credit');return;}refundWrites++;refundIn+=body.amount;const transaction={id:`44444444-4444-4444-8444-${String(refundWrites).padStart(12,'0')}`,txnId:`REF-FIX-${refundWrites}`,accountId:body.accountId,amount:body.amount,paymentMethod:body.paymentMethod,flowType:'in',createdAt:'2026-11-11T07:00:00Z'},result={...before,refundedAmount:Number(before.refundedAmount)+body.amount,refundableCredit:Number(before.refundableCredit)-body.amount,transactions:[...before.transactions,transaction]};returnRecords.set(id,result);savedKeys.set(key,result);respond(503,null,'Refund response lost');return;}
  }
  if((bulkMode||posMode||customerMode||salesMode)&&url.pathname==='/api/v1/finance/accounts/payment-options'){
   const type=url.searchParams.get('type');res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data:[{id:type==='cash'?cashAccountId:bankAccountId,tenantId:foreignPaymentAccounts?'b':tenant,name:type==='cash'?'Branch cash':'Payment bank',type,group:null}],meta:{page:1,pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false}}));return;
  }
  if(bulkMode&&url.pathname.endsWith('/payments')&&url.pathname.startsWith('/api/v1/pharmacy/purchases/')&&req.method==='POST'){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}const id=url.pathname.split('/')[5],before=purchaseRecords.get(id);
   if(tenant!=='a'||!before||before.status!=='completed'||body.amount>Number(before.dueAmount)){respond(409,null,'Payment exceeds remaining due');return;}
   if(body.paymentMethod==='cash'&&!cashRegisterOpen){respond(409,null,'Exactly one open cash register is required');return;}
   paymentWrites++;paymentOut+=body.amount;const due=Number(before.dueAmount)-body.amount,transaction={id:`99999999-9999-4999-8999-${String(paymentWrites).padStart(12,'0')}`,txnId:`PAY-FIX-${paymentWrites}`,accountId:body.accountId,amount:body.amount,flowType:'out',paymentMethod:body.paymentMethod,createdAt:'2026-11-11T05:00:00Z'};
   const result={...before,paidAmount:Number(before.paidAmount)+body.amount,dueAmount:due,paymentStatus:due===0?'paid':'partial',transactions:[...before.transactions,transaction]};purchaseRecords.set(id,result);savedKeys.set(key,result);respond(503,null,'Payment response lost');return;
  }
  if(bulkMode&&url.pathname==='/api/v1/pharmacy/purchases'&&req.method==='POST'){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(tenant!=='a'||body.branchId!==a1){respond(403,null,'Invalid purchase branch');return;}
   if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}
   purchaseCreates++;if(body.status==='completed')purchaseReceived+=body.purchaseItems.reduce((sum,row)=>sum+row.quantity,0);
   const subtotal=body.purchaseItems.reduce((sum,row)=>sum+Math.round(row.price*100)*row.quantity-Math.round(row.discountAmount*100),0)/100;
   const id=purchaseCreates===1?freshMedicineId:stockIdA;
   const result={...body,id,tenantId:tenant,createdAt:'2026-11-11T04:00:00Z',poNumber:`PUR-${purchaseCreates}`,totalPrice:subtotal,dueAmount:subtotal-body.discountAmount,paidAmount:0,paymentStatus:'due',transactions:[],purchaseItems:body.purchaseItems.map((row,index)=>({...row,id:`${String(index).padStart(8,'0')}-1111-4111-8111-111111111111`,itemName:'Main medicine',quantity:String(row.quantity),totalPrice:row.price*row.quantity-row.discountAmount,tenantId:tenant,purchaseId:id}))};purchaseRecords.set(id,result);savedKeys.set(key,result);respond(503,null,'Purchase response lost');return;
  }
  if(bulkMode&&url.pathname.startsWith('/api/v1/pharmacy/purchases')){
   const respond=(status,data,message,meta)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message,...(meta?{meta}:{})}));};
   if(tenant!=='a'||denyPurchases){respond(403,null,'Purchase access denied');return;}
   const id=url.pathname.split('/')[5];
   if(req.method==='PATCH'){if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}const before=purchaseRecords.get(id);if(!before||before.status!=='pending'){respond(409,null,'Purchase status is final');return;}const result={...before,status:body.status};purchaseRecords.set(id,result);statusWrites++;if(body.status==='completed')purchaseReceived+=before.purchaseItems.reduce((sum,item)=>sum+Number(item.quantity),0);savedKeys.set(key,result);respond(503,null,'Status response lost');return;}
   if(id){respond(200,purchaseRecords.get(id));return;}
   const page=Number(url.searchParams.get('page')||1),filtered=!!url.searchParams.get('status');let list=[...purchaseRecords.values()].filter(row=>(!filtered||row.status===url.searchParams.get('status'))&&row.branchId===url.searchParams.get('branchId'));
   const total=filtered?list.length:21;if(page===2)list=[{...list[0],id:referenceId,poNumber:'PUR-OLDER'}];if(foreignPurchases)list=list.map(row=>({...row,tenantId:'b'}));respond(200,list,undefined,{page,pageSize:20,totalItems:total,totalPages:Math.ceil(total/20),hasNextPage:page<Math.ceil(total/20),hasPreviousPage:page>1});return;
  }
  if(bulkMode&&url.pathname.startsWith('/api/v1/pharmacy/suppliers')){
   const respond=(status,data,message,meta)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message,...(meta?{meta}:{})}));};
   if(tenant!=='a'){respond(403,null,'Insufficient tenant permissions');return;}
   if(req.method==='GET'){if(url.pathname.includes('/suppliers/')){respond(200,supplierRow??{id:referenceId,tenantId:tenant,name:'Purchase supplier',address:'Dhaka',phone:'00123'});return;}const list=supplierRow?[supplierRow]:[];respond(200,list,undefined,{page:1,pageSize:20,totalItems:list.length,totalPages:list.length?1:0,hasNextPage:false,hasPreviousPage:false});return;}
   if(req.method==='POST'&&savedKeys.has(key)){respond(200,savedKeys.get(key));return;}
   if(req.method==='DELETE'){if(supplierDeleteConflict){supplierDeleteConflict=false;respond(409,null,'Suppliers linked to purchases cannot be deleted.');return;}supplierRow=null;respond(200,{message:'Supplier deleted'});return;}
   supplierRow={...body,id:referenceId,tenantId:tenant};if(req.method==='POST'){supplierCreates++;savedKeys.set(key,supplierRow);respond(503,null,'Create response lost');return;}respond(200,supplierRow);return;
  }
  if(bulkMode&&url.pathname.startsWith('/api/v1/pharmacy/categories')&&req.method!=='GET'){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(tenant!=='a'){respond(403,null,'Insufficient tenant permissions');return;}
   if(req.method==='DELETE'){if(deleteConflict){deleteConflict=false;respond(409,null,'Linked medicines prevent deletion');return;}masterName='';respond(200,{message:'Deleted'});return;}
   masterName=body.name;masterBangla=body.nameBangla;respond(200,{id:referenceId,tenantId:tenant,name:masterName,nameBangla:masterBangla});return;
  }
  if(bulkMode&&url.pathname.endsWith('/medicines/import-preview')&&req.method==='POST'){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(!multipart||raw.length>1024*1024||raw.includes(Buffer.from('invalid.csv'))){respond(422,null,'Invalid import upload');return;}
   const xlsx=raw.includes(Buffer.from('preview.xlsx'));respond(200,{rows:[{name:xlsx?'Preview XLSX':'Imported test',barcode:'00123',salePrice:12.5}]});return;
  }
  if(bulkMode&&(url.pathname.endsWith('/medicines/import')||url.pathname.endsWith('/bulk-price-update'))&&['POST','PATCH'].includes(req.method)){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(tenant!=='a'){respond(403,null,'Insufficient tenant permissions');return;}
   if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}
   if(req.method==='POST'){bulkImports++;const result={total:body.rows.length,success:body.rows.length,failed:0,ids:body.rows.map(()=>freshMedicineId)};savedKeys.set(key,result);respond(503,null,'Import response uncertain.');return;}
   if(priceConflict||body[0].expectedUnitPrice!==batchCost){priceConflict=false;batchCost=11;respond(409,null,'Prices changed. Reload the batch before updating.');return;}
   batchCost=body[0].unitPrice;batchMrp=body[0].mrp;priceWrites++;const result={updated:1,stocks:[{id:stockIdA,sku:stockIdA,tenantId:tenant,medicineId,branchId:a1,quantity:stockQuantityA,batchNumber:'a-BATCH',unit:'Pcs',unitPrice:batchCost,mrp:batchMrp,expiryDate:'2030-01-01T00:00:00Z'}]};savedKeys.set(key,result);respond(503,null,'Price response uncertain.');return;
  }
  if(req.method==='POST'&&url.pathname.startsWith('/api/v1/pharmacy/stocks/')){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(tenant!=='a'){respond(403,null,'Insufficient tenant permissions');return;}
   if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}
   if(url.pathname.endsWith('/opening')){
    if(openingRows.some(row=>row.medicineId===body.medicineId&&row.branchId===body.branchId&&row.batchNumber===body.batchNumber)){respond(409,null,'Batch already exists');return;}
    const result={...body,id:'99999999-9999-4999-8999-999999999999',tenantId:tenant};openingRows.push(result);openingCreates++;savedKeys.set(key,result);respond(503,null,'Stock save uncertain in test. Retry the same details.');return;
   }
   if(url.pathname.endsWith('/transfer')){
    if(body.toBranchId!==a2){respond(403,null,'Destination branch is unavailable');return;}
    if(forceTransferConflict||body.expectedQuantity!==stockQuantityA){forceTransferConflict=false;stockQuantityA=6;respond(409,null,'Stock changed. Reload the batch before transferring.');return;}
    stockQuantityA-=body.quantity;targetQuantity+=body.quantity;transferWrites++;
    const sourceStock={id:stockIdA,tenantId:tenant,medicineId,branchId:a1,quantity:stockQuantityA,batchNumber:'a-BATCH',unit:'Pcs',mrp:'20.00',unitPrice:'10.00',expiryDate:'2030-01-01T00:00:00Z'};
    const targetStock={...sourceStock,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',branchId:a2,quantity:targetQuantity};
    transferMovements.push({id:'transfer-out',branchId:a1,stockId:stockIdA,targetBranchId:a2,type:'out',quantity:body.quantity},{id:'transfer-in',branchId:a2,stockId:targetStock.id,targetBranchId:a1,type:'in',quantity:body.quantity});
    const result={sourceStock,targetStock,quantity:body.quantity};savedKeys.set(key,result);respond(503,null,'Transfer save uncertain in test. Retry the same details.');return;
   }
   if(url.pathname.endsWith('/adjust')){
    if(body.stockId!==stockIdA){respond(404,null,'Stock not found');return;}
    if(forceStockConflict||body.expectedQuantity!==stockQuantityA){forceStockConflict=false;stockQuantityA=6;respond(409,null,'Stock changed. Reload the batch before adjusting.');return;}
    stockQuantityA+=body.type==='increase'?body.quantity:-body.quantity;adjustmentWrites++;
    const result={id:stockIdA,tenantId:tenant,medicineId,branchId:a1,quantity:stockQuantityA,batchNumber:'a-BATCH',unit:'Pcs',mrp:'20.00',unitPrice:'10.00',expiryDate:'2030-01-01T00:00:00Z'};savedKeys.set(key,result);respond(503,null,'Stock save uncertain in test. Retry the same details.');return;
   }
  }
  if(req.method==='POST'||req.method==='PATCH'){
   const respond=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));};
   if(savedKeys.has(key)){respond(200,savedKeys.get(key));return;}
   if(req.method==='PATCH'&&(forceConflict||body.expectedUpdatedAt!==savedVersion)){forceConflict=false;savedVersion='2026-11-10T00:00:01.000Z';respond(409,null,'Medicine was changed by another user. Reload before editing.');return;}
   const result={...body,id:medicineId,tenantId:tenant,updatedAt:'2026-11-10T00:00:02.000Z'};savedKeys.set(key,result);
   if(req.method==='POST'){creates++;respond(503,null,'Save status uncertain in test. Retry the same details.');return;}
   updates++;savedName=body.name;savedVersion=result.updatedAt;respond(200,result);return;
  }
  function respond(){
   if(res.writableEnded||res.destroyed)return;
   if(revoked&&tenant==='b'){res.writeHead(403,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Tenant access denied'}));return;}
   let data,meta;
   if(url.pathname==='/api/v1/workspace/bootstrap'&&billingFixture&&!billingCutoff)billingCutoff=Date.now()+4000;
   const grace=!!billingFixture&&Date.now()<billingCutoff;
   if(url.pathname==='/api/v1/workspace/bootstrap')data={...supplierContext(tenant),billingAccess:!!billingFixture&&billingFixture.isOwner&&tenant==='a',billingCapabilities:billingFixture&&tenant==='a'?billingFixture.capabilities:[],entitlements:{targetTenantId:tenant,state:grace?'GRACE':billingFixture?'EXPIRED':'ACTIVE',operable:grace||!billingFixture,revision:'test',...(billingFixture?{periodEnd:'2026-11-01T00:00:00.000Z',graceEnd:new Date(billingCutoff).toISOString(),nextTransitionAt:grace?new Date(billingCutoff).toISOString():null}:{}),features:Object.fromEntries(['pos','catalog','inventory','purchases','customers','finance','reports','hr','communications','team','customization'].map(k=>[k,!billingFixture])),limits:{branches:null,seats:null,storageBytes:null},usage:{branches:1,seats:1,storageBytes:0,reservedStorageBytes:0}},branches:{items:(branches[tenant]??[]).filter(row=>row.name.toLowerCase().includes((url.searchParams.get('search')??'').toLowerCase())),nextCursor:null}};
   else if(url.pathname.startsWith('/api/v1/workspace/branches/'))data=(branches[tenant]??[]).find(item=>item.id===url.pathname.split('/').at(-1));
   else if(['/api/v1/pharmacy/categories','/api/v1/pharmacy/generics','/api/v1/pharmacy/groups','/api/v1/pharmacy/manufacturers','/api/v1/pharmacy/units'].includes(url.pathname)){
    data=[{id:referenceId,tenantId:tenant,name:masterName|| (url.searchParams.get('search')==='Own reference'?'Own reference':url.searchParams.get('search')?'Server reference':'Own reference'),nameBangla:masterBangla}];meta={page:Number(url.searchParams.get('page')||1),pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false};
   }
   else if(url.pathname==='/api/v1/pharmacy/stocks/summary')data={tenantId:tenant,branchId:url.searchParams.get('branchId'),threshold:10,lowStock:tenant==='b'?2:url.searchParams.get('branchId')===a2?4:1};
   else if(url.pathname.startsWith('/api/v1/pharmacy/')){
    if(denyCatalog){res.writeHead(403,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Insufficient tenant permissions'}));return;}
    const branchId=url.searchParams.get('branchId'),page=Number(url.searchParams.get('page')||1),medicineId='44444444-4444-4444-8444-444444444444';
    const stock={id:branchId===a2?'cccccccc-cccc-4ccc-8ccc-cccccccccccc':tenant==='a'?stockIdA:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',tenantId:tenant,medicineId,branchId,quantity:branchId===a1?stockQuantityA:branchId===a2&&transferMode?targetQuantity:5,batchNumber:tenant+'-BATCH',unit:'Pcs',sku:stockIdA,unitPrice:String(batchCost),mrp:String(batchMrp),expiryDate:'2030-01-01T00:00:00Z',rackNumber:'R1'};
    const medicine={id:medicineId,tenantId:foreignCatalog?'foreign':tenant,name:page===2?'Next medicine':branchId===a2?'Rear medicine':tenant==='a'?(savedName||'Main medicine'):'Second medicine',genericName:'Sample generic',barcode:'00123',unit:'Pcs',salePrice:'15.00',isActive:true,stocks:[stock],nameBangla:null,genericNameBangla:null,dosageForm:null,strength:null,purchasePrice:'10.00',mrp:'20.00',reorderLevel:10,categoryId:null,genericId:null,groupId:null,medicineUnitId:null,medicineManufacturerId:null,updatedAt:savedVersion};
    const fresh={...medicine,id:freshMedicineId,name:'Fresh medicine',stocks:openingRows.filter(row=>row.medicineId===freshMedicineId&&row.branchId===branchId)};
    if(url.pathname==='/api/v1/pharmacy/medicines'){data=url.searchParams.get('search')==='none'?[]:[medicine];
    if(posCatalog&&process.env.TENANT_POS_TEST==='1'&&!url.searchParams.get('search')&&!url.searchParams.get('barcode'))data.push({...medicine,id:freshMedicineId,name:'Another medicine',barcode:'00456'});}
    else if(url.pathname.startsWith('/api/v1/pharmacy/medicines/'))data=url.pathname.endsWith(freshMedicineId)?fresh:medicine;
    else if(url.pathname==='/api/v1/pharmacy/stocks')data=catalogMode?[{...stock,medicine:{id:medicineId,tenantId:tenant,name:medicine.name},branch:{id:branchId,tenantId:tenant,name:'Working counter'}},...openingRows.filter(row=>row.branchId===branchId&&row.tenantId===tenant).map(row=>({...row,medicine:{id:row.medicineId,tenantId:tenant,name:'Fresh medicine'},branch:{id:branchId,tenantId:tenant,name:'Working counter'}}))]:[];
    else if(url.pathname==='/api/v1/pharmacy/stocks/history'){
     if(denyHistory){res.writeHead(403,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Stock history access denied'}));return;}
     const events=[{id:'opening',branchId:a1,stockId:stockIdA,type:'in',quantity:5,targetBranchId:null,stockChangeType:'opening-stock'},...transferMovements.map(row=>({...row,stockChangeType:'transfer'}))];
     data=events.filter(row=>row.branchId===branchId&&(!url.searchParams.get('stockId')||row.stockId===url.searchParams.get('stockId'))&&(!url.searchParams.get('type')||row.type===url.searchParams.get('type'))&&(!url.searchParams.get('stockChangeType')||row.stockChangeType===url.searchParams.get('stockChangeType'))).map(row=>({...row,tenantId:tenant,medicineId,createdAt:'2026-11-10T04:00:00Z',note:'Branch allocation',medicine:{id:medicineId,tenantId:tenant,name:medicine.name},stock:{...stock,id:row.stockId,tenantId:foreignHistory?'foreign':tenant,quantity:777}}));
     if(page===2)data=[{...data[0],id:'older',quantity:1}];
    }
    else if(url.pathname.startsWith('/api/v1/pharmacy/stocks/'))data=url.pathname.endsWith(stock.id)?{...stock,medicine:{id:medicineId,tenantId:tenant,name:medicine.name},branch:{id:branchId,tenantId:tenant,name:'Working counter'}}:undefined;
    meta={page,pageSize:20,totalItems:Array.isArray(data)&&!data.length?0:url.pathname.endsWith('/medicines')?21:1,totalPages:Array.isArray(data)&&!data.length?0:url.pathname.endsWith('/medicines')?2:1,hasNextPage:url.pathname.endsWith('/medicines')&&page===1&&Array.isArray(data)&&data.length>0,hasPreviousPage:page>1};
    if(url.searchParams.get('registeredOnly')==='false'){data=url.searchParams.get('search')?[fresh]:[medicine,fresh];meta={page,pageSize:20,totalItems:data.length,totalPages:1,hasNextPage:false,hasPreviousPage:false};}
    if(url.pathname==='/api/v1/pharmacy/stocks'){meta.totalItems=data.length;meta.totalPages=data.length?1:0;}
    if(url.pathname==='/api/v1/pharmacy/stocks/history'){const filtered=!!url.searchParams.get('type');meta={page,pageSize:20,totalItems:filtered?data.length:21,totalPages:filtered?(data.length?1:0):2,hasNextPage:!filtered&&page===1,hasPreviousPage:page>1};}
   }
   if(!data){res.writeHead(404,{'content-type':'application/json'});res.end(JSON.stringify({success:false,message:'Branch not available'}));return;}
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({success:true,data,...(meta?{meta}:{})}));
  }
  if(late&&tenant==='a'&&url.pathname.endsWith('/bootstrap')){release=respond;return;}
  if(url.searchParams.get('search')==='slow'){releaseCatalog=respond;return;}respond();
 });
 try{
  const upstreamPort=await listen(stub),probe=http.createServer(),port=await listen(probe);await new Promise(resolve=>probe.close(resolve));
  const base=`http://localhost:${port}`;
  child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--port',String(port)],{cwd:path.resolve(__dirname,'..'),windowsHide:true,env:{...process.env,TENANT_SESSION_PREVIEW_ENABLED:'true',TENANT_WORKSPACE_PREVIEW_ENABLED:'true',TENANT_CATALOG_WRITES_ENABLED:profileMode||financeMode||teamFixture||mediaFixture||billingFixture||customizationFixture||salesMode||customerMode||posMode||registerMode||formMode||stockMode||transferMode||bulkMode?'true':'false',MEMBER_INVITATION_PREVIEW_ENABLED:'true',MEMBER_INVITATION_BACKEND_API_URL:`http://127.0.0.1:${upstreamPort}/api/v1/member-invitations`,TENANT_BACKEND_API_URL:`http://127.0.0.1:${upstreamPort}/api/v1`},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',value=>{logs=(logs+value).slice(-5000);});child.stderr.on('data',value=>{logs=(logs+value).slice(-5000);});
  let ready=false;for(let i=0;i<90;i++){if(child.exitCode!==null)throw new Error('Next exited: '+logs);try{if((await fetch(base+'/shops',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}await sleep(1000);}assert.ok(ready,'Staging fixture did not start: '+logs);
  browser=await chromium.launch({headless:true,executablePath:process.env.TENANT_TEST_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':chromium.executablePath())});
  const context=await browser.newContext();await context.addCookies([{name:'pharmacy_access',value:'fixture-http-only',domain:'localhost',path:'/api/backend',httpOnly:true,sameSite:'Lax'}]);
  await context.route('**/api/backend/**',async route=>{
   const ep=new URL(route.request().url()).pathname.replace('/api/backend','');
   if(ep.startsWith('/tenant-workspace')||ep.startsWith('/member-invitations'))return route.continue();
   let data;if(ep==='/auth/me')data={id:'u',fullName:'Cashier',role:{name:'Legacy Super Admin',permissions:[{key:'*'}]}};
   else if(ep==='/tenant-session/memberships')data={items:['a','b'].map(id=>supplierContext(id)),nextCursor:null};
   else if(ep.startsWith('/tenant-session/memberships/'))data=supplierContext(ep.split('/').at(-1));
   else throw new Error('Unexpected legacy business request '+ep);
   return route.fulfill({json:{success:true,data}});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  let entitlementSocket;
  if(billingFixture||notificationMode)await page.routeWebSocket(/\/socket\.io\//,ws=>{
   ws.send('0{"sid":"expiry-fixture","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
   ws.onMessage(message=>{
    if(typeof message==='string'&&message.startsWith('40/tenant,')&&(message.includes('fixture-entitlements-ticket')||message.includes('fixture-notifications-ticket'))){
     ws.send('40/tenant,{"sid":"entitlement-fixture"}');
     entitlementSocket=ws;
    }
   });
  });
  await page.goto(base+'/shops');await page.getByRole('button',{name:/Main Pharmacy/}).click();
  const workspace=page.getByRole('region',{name:'Shop workspace'});
  await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.getAttribute('aria-busy')==='false');
  assert.equal(await workspace.getByText('Working branch',{exact:true}).count(),0);
  assert.equal(await workspace.getByRole('combobox',{name:'Language',exact:true}).count(),0);
  await workspace.getByRole('button',{name:'Profile',exact:true}).click();
  assert.equal(await workspace.getByRole('combobox',{name:'Language',exact:true}).count(),1);
  assert.equal(await workspace.getByRole('button',{name:'Switch to dark mode',exact:true}).count(),1);
  await page.keyboard.press('Escape');
  const lowStock=workspace.locator('.inventory-stat').filter({hasText:'Low stock'});
  if(!billingFixture){
   await lowStock.getByText('1',{exact:true}).waitFor();
   await workspace.getByText('Subscription active',{exact:true}).waitFor();
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   await page.screenshot({path:path.resolve('../outputs/tenant-dashboard-shell-desktop.png')});
   await workspace.getByRole('region',{name:'Shop dashboard'}).screenshot({path:path.resolve('../outputs/tenant-dashboard-home-desktop.png')});
  }
  const go=async label=>{const sidebar=workspace.getByRole('navigation',{name:'Shop navigation'});if(!(await sidebar.isVisible()))await workspace.getByRole('button',{name:'Menu',exact:true}).click();await sidebar.getByRole('button',{name:`Go to ${label}`,exact:true}).click();};
  await workspace.getByRole('button',{name:'Search shop pages',exact:true}).click();
  const quickNav=page.getByRole('dialog',{name:'Search shop pages'}),quickInput=quickNav.getByPlaceholder('Search pages…');
  await quickInput.press('ArrowDown');
  assert.equal(await quickNav.locator('.shop-command-results button[data-active]').count(),1);
  await quickInput.fill('Invent');
  const hasInventoryAccess=await workspace.getByRole('button',{name:'Go to Inventory',exact:true}).count()===1;
  assert.equal(await quickNav.locator('.shop-command-results button').count(),hasInventoryAccess?1:0,'quick navigation must respect module permissions');
  if(hasInventoryAccess)assert.equal(await quickNav.locator('.shop-command-results button').first().innerText().then(s=>s.includes('Inventory')),true);
  else assert.equal(await quickNav.getByText('No matching pages',{exact:true}).count(),1);
  assert.equal(await quickInput.evaluate(el=>getComputedStyle(el).outlineStyle),'none','quick navigation input should not have a second focus outline');
  await quickNav.screenshot({path:path.resolve('../outputs/tenant-quick-navigation-desktop.png')});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await quickNav.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true,'quick navigation stays inside the mobile viewport');
  await quickNav.screenshot({path:path.resolve('../outputs/tenant-quick-navigation-mobile.png')});
  await page.setViewportSize({width:1280,height:900});
  await page.keyboard.press('Escape');await quickNav.waitFor({state:'hidden'});
  if(profileMode){
   await go('Settings');
   await workspace.getByRole('heading',{name:'Workspace & access',exact:true}).waitFor();
   await workspace.getByRole('navigation',{name:'Settings sections',exact:true}).getByRole('link',{name:'Shop profile',exact:true}).waitFor();
   const settingsPanel=workspace.locator('.tenant-settings-view');
   assert.equal(await settingsPanel.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true,'settings layout must not overflow');
   const profile=workspace.getByRole('region',{name:'Shop profile',exact:true});
   await profile.getByLabel('Shop name').fill('Renamed Pharmacy');
   await profile.getByLabel('Phone').fill('01700112233');
   await profile.getByLabel('Address').fill('Dhaka');
   await profile.getByLabel('Upload shop logo').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')});
   await profile.getByRole('button',{name:'Save shop profile'}).click();
   await profile.getByRole('button',{name:'Retry same request',exact:true}).waitFor();
   assert.equal(await profile.getByLabel('Shop name').isDisabled(),true,'uncertain profile save must freeze editing');
   await profile.getByRole('button',{name:'Retry same request',exact:true}).click();
   await profile.getByText('Shop profile saved.').waitFor();
   assert.equal(profileCommits,1,'lost response must not create a second profile mutation');
   const saves=upstream.filter(row=>row.path==='/api/v1/settings/shop-profile'&&row.method==='PATCH');
   assert.equal(saves.length,2);assert.equal(saves[0].key,saves[1].key);assert.deepEqual(saves[0].body,saves[1].body);
   assert.equal(shopProfile.logoMediaId,referenceId);
   assert.equal(shopProfile.name,'Renamed Pharmacy');
   assert.equal(shopProfile.address,'Dhaka');
   await workspace.getByRole('button',{name:'Switch shop'}).getByText('Renamed Pharmacy').waitFor();
   assert.deepEqual(errors,[]);
   console.log('PASS shop profile: owner Settings form, private branding upload, revisioned save and workspace name refresh.');
   return;
  }
  if(notificationMode){
   await go('Notifications');
   const inbox=workspace.getByRole('region',{name:'Notifications',exact:true});
   await inbox.getByText('Shop notice 1',{exact:true}).waitFor();
   assert.ok(entitlementSocket);
   notificationVersion=2;
   entitlementSocket.send('42/tenant,["notification:updated",{"scope":"notifications"}]');
   await inbox.getByText('Shop notice 2',{exact:true}).waitFor();
   notificationOutageOnce=true;
   await inbox.getByRole('button',{name:'Refresh',exact:true}).click();
   await inbox.getByRole('alert').getByText('Temporary notification outage').waitFor();
   assert.equal(await inbox.getByText('Shop notice 2',{exact:true}).count(),1,'a transient refresh failure must retain the verified inbox');
   await inbox.getByRole('button',{name:'Refresh',exact:true}).click();
   await inbox.getByText('Shop notice 2',{exact:true}).waitFor();
   await inbox.getByRole('checkbox',{name:'Unread only'}).check();
   await inbox.getByRole('button',{name:'Mark as read',exact:true}).click();
   await inbox.getByText('No notifications found.',{exact:true}).waitFor();
   await inbox.getByRole('checkbox',{name:'Unread only'}).uncheck();
   foreignNotification=true;
   await inbox.getByRole('button',{name:'Refresh',exact:true}).click();
   await inbox.getByRole('alert').getByText('Notifications could not be verified.',{exact:true}).waitFor();
   assert.equal(await inbox.getByText('Shop notice 2',{exact:true}).count(),0);
   foreignNotification=false;
   await inbox.getByRole('button',{name:'Refresh',exact:true}).click();
   await inbox.getByText('Shop notice 2',{exact:true}).waitFor();
   await page.setViewportSize({width:390,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log('PASS shop notifications: socket hint, durable refresh, unread filter, mark read, foreign-row rejection and mobile width.');
   return;
  }
  if(financeMode){
   await go('Finance');
   const finance=workspace.getByRole('region',{name:'Finance',exact:true});
   await finance.getByRole('cell',{name:'Shop bank'}).waitFor();
   await finance.getByRole('button',{name:'Add account'}).click();
   const accountForm=page.getByRole('dialog',{name:'Add account'});
   await accountForm.getByLabel('Account name').fill('Day bank');
   await accountForm.getByLabel('Opening balance').fill('350');
   await accountForm.getByRole('button',{name:'Save',exact:true}).click();
   await finance.getByRole('button',{name:'Edit account Day bank'}).click();
   const editAccount=page.getByRole('dialog',{name:'Edit account'});
   await editAccount.getByRole('checkbox',{name:'Active'}).uncheck();
   await editAccount.getByRole('button',{name:'Save',exact:true}).click();
   await finance.getByText('Inactive',{exact:false}).waitFor();
   assert.equal(financeAccount.currentBalance,350);
   await finance.getByRole('button',{name:'Transfer funds'}).click();
   const transfer=page.getByRole('dialog',{name:'Transfer funds'});
   await transfer.getByLabel('From account').selectOption(referenceId);
   await transfer.getByLabel('To account').selectOption(cashAccountId);
   await transfer.getByLabel('Amount').fill('150');await transfer.getByText('Amount exceeds the available source balance.').waitFor();assert.ok(await transfer.getByRole('button',{name:'Save',exact:true}).isDisabled());assert.equal(upstream.filter(record=>record.path.endsWith('/transactions/transfer')).length,0);
   await transfer.getByLabel('Amount').fill('25.50');
   await transfer.getByLabel('Note').fill('Fund till');
   await transfer.getByRole('button',{name:'Save',exact:true}).click();
   await transfer.getByRole('button',{name:'Retry same request'}).click();
   await finance.getByText('Finance entry recorded.').waitFor();
   const sent=upstream.filter(record=>record.path.endsWith('/transactions/transfer'));
   assert.equal(sent.length,2);assert.equal(sent[0].key,sent[1].key);assert.deepEqual(sent[0].body,sent[1].body);
   await finance.getByRole('button',{name:'Withdraw funds'}).click();
   const withdraw=page.getByRole('dialog',{name:'Withdraw funds'});
   await withdraw.getByLabel('From account').selectOption(cashAccountId);
   await withdraw.getByLabel('Amount').fill('12.50');
   await withdraw.getByLabel('Note').fill('Cash collected');
   await withdraw.getByRole('button',{name:'Save',exact:true}).click();
   await finance.getByText('Finance entry recorded.').waitFor();
   assert.ok(upstream.some(record=>record.path.endsWith('/transactions/withdraw')&&record.body.branchId===a1));


   await finance.getByRole('button',{name:'Ledger',exact:true}).click();
   assert.equal(await finance.getByRole('button',{name:'Ledger',exact:true}).getAttribute('aria-pressed'),'true');
   await finance.getByRole('cell',{name:'TX-1'}).waitFor();
   await finance.getByRole('button',{name:'Filters',exact:true}).click();
   const ledgerFilters=finance.getByRole('region',{name:'Filters',exact:true});
   await ledgerFilters.getByLabel('From date').fill('2026-11-01');
   await ledgerFilters.getByLabel('To date').fill('2026-10-01');await ledgerFilters.getByRole('button',{name:'Apply filters'}).click();await ledgerFilters.getByRole('alert').getByText('Start date must be on or before end date').waitFor();assert.ok(!upstream.some(record=>record.path.endsWith('/transactions')&&record.query.startDate==='2026-11-01'&&record.query.endDate==='2026-10-01'));
   await ledgerFilters.getByLabel('To date').fill('2026-11-26');
   await ledgerFilters.getByRole('button',{name:'Apply filters'}).click();
   await finance.getByRole('cell',{name:'TX-1'}).waitFor();
   assert.ok(upstream.some(record=>record.path.endsWith('/transactions')&&record.query.startDate==='2026-11-01'));

   await finance.getByRole('button',{name:'Income',exact:true}).click();
   await finance.getByRole('cell',{name:'IN-1'}).waitFor();
   await finance.getByRole('button',{name:'Expenses',exact:true}).click();
   await finance.getByRole('cell',{name:'OUT-1'}).waitFor();
   await finance.getByRole('button',{name:'Record expense'}).click();
   const posting=page.getByRole('dialog',{name:'Record expense'});
   await posting.getByLabel('Category',{exact:true}).selectOption(referenceId);
   await posting.getByLabel('Payment account',{exact:true}).selectOption(cashAccountId);
   await posting.getByLabel('Amount',{exact:true}).fill('12.50');
   await posting.getByRole('button',{name:'Save',exact:true}).click();
   await posting.getByRole('button',{name:'Retry same request'}).click();
   await finance.getByText('Finance entry recorded.').waitFor();
   const posted=upstream.filter(record=>record.path.endsWith('/expenses')&&record.method==='POST');
   assert.equal(posted.length,2);assert.equal(posted[0].key,posted[1].key);assert.deepEqual(posted[0].body,posted[1].body);

   assert.ok(upstream.some(record=>record.path.endsWith('/transactions')&&record.query.branchId===a1&&record.query.txnType==='expense'));
   await page.setViewportSize({width:390,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const financeCards=finance.locator('.tenant-finance-responsive-table tbody tr');
   await financeCards.first().waitFor({state:'visible'});
   assert.equal(await financeCards.first().locator('td[data-label="Reference"]').count(),1);
   assert.equal(await financeCards.first().locator('td[data-label="Amount"]').count(),1);
   assert.equal(await finance.locator('.tenant-finance-responsive-table').evaluate(node=>getComputedStyle(node).overflowX),'visible');
   assert.equal(await financeCards.first().evaluate(node=>getComputedStyle(node).display),'block');
   assert.equal(await finance.locator('.tenant-finance-search').evaluate(node=>node.scrollWidth<=node.clientWidth),true);
   assert.deepEqual(errors,[]);
   console.log('PASS tenant finance: account balances, branch ledger, income and expense filters, responsive cards without nested horizontal scrolling.');
   return;
  }
  if(saleReturnFixture||salesMode&&!draftMode||pendingMode)await go('Sales history');
  else if(billingFixture){
   await workspace.getByText('The subscription is in its grace period.',{exact:true}).waitFor();
   await workspace.getByText('Subscription expired. Authorized records are read-only.',{exact:true}).waitFor();
   await workspace.locator('time[datetime="2026-11-01T00:00:00.000Z"]').waitFor();
   const desktop=page.viewportSize();
   await page.setViewportSize({width:390,height:844});
   const banner=workspace.locator('.tenant-expiry-notice');
   await banner.screenshot({path:path.resolve('../outputs/shop-expiry-banner-mobile.png')});
   assert.ok(await banner.evaluate(node=>node.scrollWidth<=node.clientWidth));
   await page.setViewportSize(desktop);
   assert.ok(entitlementSocket,'Entitlement socket received its BFF ticket');
   const refreshed=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/workspace/bootstrap'));
   entitlementSocket.send('42/tenant,["entitlements:changed",{"scope":"entitlements"}]');
   assert.equal((await refreshed).status(),200);
   await go('Subscription & billing');
  }
  else if(mediaFixture)await go('Media library');
  else if(teamFixture)await go(process.env.TENANT_HR_TEST==='1'?'HR & attendance':'Team access');
  else if(posMode)await go('Point of sale');
  else if(customerMode)await go('Customers');
  else if(registerMode)await go('Cash register');
  else if(catalogMode)await go('Medicine catalog');
  if(saleReturnFixture){await saleReturnFixture.verify(page,workspace,upstream,errors);return;}
  if(reportFixture){await reportFixture.verify(page,workspace,upstream,errors);return;}
  if(billingFixture){await billingFixture.verify(page,workspace,upstream,errors);return;}
  if(mediaFixture){await mediaFixture.verify(page,workspace,upstream,errors);return;}
  if(teamFixture){await teamFixture.verify(page,workspace,upstream,errors);return;}
  if(posMode){
   const cashier=page.getByRole('dialog',{name:'Tenant point of sale'});
   await cashier.getByRole('region',{name:'POS medicines'}).locator('button.pos-product-card').filter({hasText:'Main medicine'}).first().waitFor({timeout:12000});
   assert.equal(await cashier.isVisible(),true,'POS opens full screen by default');
   assert.equal(await cashier.evaluate(node=>node.classList.contains('tenant-pos-fullscreen')),true);
   assert.equal(await cashier.locator('.tenant-pos-medicines.cards').count(),1);
   if(process.env.TENANT_POS_TEST==='1'){
    const backgrounds=()=>cashier.locator('.pos-card-cell').evaluateAll(cards=>cards.map(card=>getComputedStyle(card).backgroundColor));
    const light=await backgrounds();assert.equal(light.length,2);assert.equal(new Set(light).size,2);
    await page.screenshot({path:path.resolve('../outputs/tenant-pos-cards-desktop.png')});
    const originalTheme=await workspace.getAttribute('data-theme'),originalRootTheme=await page.locator('html').getAttribute('data-theme');
    await page.evaluate(()=>{document.documentElement.dataset.theme='dark';document.querySelector('.tenant-workspace').dataset.theme='dark';});
    const dark=await backgrounds();assert.equal(new Set(dark).size,2);assert.notDeepEqual(dark,light);
    await page.evaluate(([theme,rootTheme])=>{const n=document.querySelector('.tenant-workspace');if(theme===null)delete n.dataset.theme;else n.dataset.theme=theme;if(rootTheme===null)delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=rootTheme;},[originalTheme,originalRootTheme]);
    await cashier.getByRole('button',{name:'List mode',exact:true}).click();
    const listTints=await cashier.locator('.pos-list-row').evaluateAll(cards=>cards.map(card=>getComputedStyle(card).backgroundImage));
    assert.equal(new Set(listTints).size,2);await cashier.getByRole('button',{name:'Card mode',exact:true}).click();
     // The public Shop route must render the approved layout, not the legacy /pos workspace.
     assert.equal(await cashier.getByRole('complementary',{name:'Current sale'}).isVisible(),true,'desktop cashier cart must remain visible');
     await cashier.getByRole('region',{name:'POS medicines'}).locator('button.pos-product-card').filter({hasText:'Main medicine'}).first().click();
     await cashier.locator('.pos-live-added').first().waitFor();
     assert.match(await cashier.locator('.pos-live-added').first().innerText(),/In cart.*1/);
     await cashier.getByRole('button',{name:/Quick Cash Checkout/}).click();
     await cashier.getByRole('heading',{name:'Review & pay'}).waitFor();
     const collect=cashier.getByRole('spinbutton',{name:'Collect now',exact:true});
     const discountField=cashier.getByLabel('Discount amount',{exact:true}),vatField=cashier.getByLabel('VAT (%)',{exact:true});
     const originalTotal=Number(await collect.inputValue());assert.ok(originalTotal>1,'quick cash fills the sale total');
     await discountField.fill('1');assert.equal(Number(await collect.inputValue()),originalTotal-1,'discount updates quick cash collection');
     await discountField.fill('0');assert.equal(Number(await collect.inputValue()),originalTotal,'removing discount restores collection');
     await vatField.fill('10');assert.equal(Number(await collect.inputValue()),Number((originalTotal*1.10).toFixed(2)),'VAT updates automatic collection');
     await vatField.fill('0');
     const itemDiscount=cashier.getByRole('spinbutton',{name:'Item discount Main medicine',exact:true});
     const itemMode=cashier.getByLabel('Discount type Main medicine',{exact:true});
     await itemDiscount.fill('2');assert.equal(Number(await collect.inputValue()),originalTotal-2,'line discount updates auto collection');
     await itemMode.selectOption('percent');await itemDiscount.fill('10');assert.equal(Number(await collect.inputValue()),Number((originalTotal*.9).toFixed(2)));
     await itemDiscount.fill('101');assert.equal(await cashier.getByRole('button',{name:'Complete sale',exact:true}).isDisabled(),true);
     await itemDiscount.fill('0');assert.equal(Number(await collect.inputValue()),originalTotal);
     await collect.fill('5');await discountField.fill('1');assert.equal(await collect.inputValue(),'5','manual partial payment is preserved');
     await discountField.fill('0');await collect.fill('');
     await cashier.getByRole('button',{name:'Back to cart',exact:true}).click();
     await cashier.getByRole('button',{name:'Remove Main medicine',exact:true}).click();
   }
  }
  if(draftMode){
   const pos=page.getByRole('dialog',{name:'Tenant point of sale'});await pos.getByRole('region',{name:'POS medicines'}).locator('button.pos-product-card').filter({hasText:'Main medicine'}).first().click();await pos.getByRole('spinbutton',{name:'Quantity Main medicine'}).fill('2');await pos.getByRole('button',{name:'Proceed to checkout',exact:true}).click();await pos.getByLabel('Discount amount',{exact:true}).fill('1');await pos.getByLabel('VAT (%)',{exact:true}).fill('5');await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).fill('10');await pos.getByRole('button',{name:'Exit POS',exact:true}).click();const warning=pos.getByRole('dialog',{name:'Leave POS without saving?'});await warning.getByText('If you leave now, your unsaved cart will be cleared.').waitFor();await warning.getByRole('button',{name:'Keep working'}).click();await pos.getByRole('button',{name:'Save pending',exact:true}).click();await pos.getByRole('button',{name:'Retry same request',exact:true}).waitFor();assert.equal(await pos.getByRole('button',{name:'Exit POS',exact:true}).isDisabled(),true);assert.equal(stockQuantityA,5);assert.equal(posWrites,1);foreignPosReply=true;await pos.getByRole('button',{name:'Retry same request',exact:true}).click();await pos.getByRole('alert').getByText('Draft response could not be verified.',{exact:true}).waitFor();foreignPosReply=false;await pos.getByRole('button',{name:'Retry same request',exact:true}).click();const saved=pos.getByRole('region',{name:'Draft saved',exact:true});await saved.waitFor();assert.equal(stockQuantityA,5);assert.equal(posWrites,1);assert.equal(await pos.getByRole('button',{name:'Print receipt'}).count(),0);assert.equal(upstream.filter(x=>x.path.includes('payment-options')||x.path.includes('cash-register/active')).length,0);
   const writes=upstream.filter(x=>x.path==='/api/v1/sales'&&x.method==='POST');assert.equal(writes.length,3);assert.equal(writes[0].key,writes[2].key);assert.deepEqual(writes[0].body,writes[2].body);assert.equal(writes[0].body.status,'pending');assert.deepEqual(writes[0].body.payments,[]);assert.deepEqual(writes[0].body.advanceAmount,0);await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.resolve('../outputs/tenant-pos-draft-saved-mobile.png')});assert.ok(await pos.evaluate(n=>n.scrollWidth<=n.clientWidth));await saved.getByRole('button',{name:'Exit POS',exact:true}).click();draftCompletionAccess=true;await page.evaluate(()=>dispatchEvent(new Event('focus')));await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.getAttribute('aria-busy')==='false');await workspace.getByRole('button',{name:'Resume pending sale',exact:true}).click();const manager=page.getByRole('dialog',{name:'Pending sales'});await manager.getByRole('button',{name:'Open invoice INV-TENANT-1',exact:true}).click();assert.ok(upstream.some(x=>x.path==='/api/v1/sales'&&x.query.status==='pending'));await manager.getByRole('button',{name:'Complete pending sale',exact:true}).click();await manager.locator('select').filter({has:page.locator(`option[value="${cashAccountId}"]`)}).selectOption(cashAccountId);await manager.getByRole('checkbox').check();await manager.getByRole('button',{name:'Confirm completion',exact:true}).click();await manager.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.getByText('Pending sale completed.',{exact:true}).waitFor();assert.equal(stockQuantityA,3);assert.equal(pendingCompletes,1);assert.equal(historySale.dueAmount,'0');assert.deepEqual(errors,[]);
   console.log('PASS POS draft actual Next BFF: save without account/register access, entered funding omitted, guarded discard, foreign acknowledgement rejection, stable retry once, no stock movement, mobile confirmation and resume from POS.');return;
  }
  if(pendingMode){
   await workspace.getByRole('button',{name:'Sales history',exact:true}).click();const manager=page.getByRole('dialog',{name:'Sales history'});await manager.getByRole('button',{name:'Open invoice INV-HISTORY-1',exact:true}).click();assert.equal(await manager.getByRole('button',{name:'View receipt',exact:true}).isDisabled(),true);holdPendingList=true;await manager.getByRole('button',{name:'Reload sales',exact:true}).click();for(let i=0;i<50&&!release;i++)await sleep(20);assert.ok(release);await manager.getByRole('button',{name:'Complete pending sale',exact:true}).click();await manager.getByRole('spinbutton',{name:'Collect now',exact:true}).fill('10');await manager.getByRole('spinbutton',{name:'Advance to apply',exact:true}).fill('5');await manager.locator('select').filter({has:page.locator(`option[value="${cashAccountId}"]`)}).selectOption(cashAccountId);await manager.getByRole('checkbox').check();await manager.getByRole('button',{name:'Confirm completion',exact:true}).click();await manager.getByRole('alert').getByText('Insufficient unreserved stock',{exact:true}).waitFor();assert.equal(stockQuantityA,5);assert.equal(pendingCompletes,0);
   await manager.getByRole('button',{name:'Confirm completion',exact:true}).click();await manager.getByRole('button',{name:'Retry same request',exact:true}).waitFor();const releaseList=release;release=null;releaseList();await manager.getByRole('alert').filter({hasText:'Background list unavailable'}).waitFor();assert.equal(await manager.getByRole('button',{name:'Close sales history'}).isDisabled(),true);foreignHistorySale=true;await manager.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.getByRole('alert').getByText('Pending sale response could not be verified.',{exact:true}).waitFor();foreignHistorySale=false;await manager.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.getByText('Pending sale completed.',{exact:true}).waitFor();await manager.getByRole('button',{name:'View receipt',exact:true}).waitFor();assert.equal(pendingCompletes,1);assert.equal(stockQuantityA,3);assert.equal(historySale.paidAmount,'15');assert.equal(historySale.dueAmount,'15.45');assert.equal(customerBalance,15);
   const writes=upstream.filter(x=>x.method==='PATCH'&&x.path.endsWith('/status'));assert.equal(writes.length,4);assert.notEqual(writes[0].key,writes[1].key);assert.equal(writes[1].key,writes[3].key);assert.deepEqual(writes[1].body,writes[3].body);
   await manager.getByRole('button',{name:'Close sales history'}).click();historySale={...historySale,status:'pending',paymentStatus:'due',paidAmount:'0',dueAmount:historySale.netPrice,advanceApplied:'0',transactions:[]};await workspace.getByRole('button',{name:'Sales history',exact:true}).click();await manager.getByRole('button',{name:'Open invoice INV-HISTORY-1',exact:true}).click();const accountReads=upstream.filter(x=>x.path.includes('payment-options')||x.path.includes('cash-register/active')).length;await manager.getByRole('button',{name:'Reject pending sale',exact:true}).click();await manager.getByRole('checkbox').check();await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.resolve('../outputs/tenant-pending-rejection-mobile.png')});await manager.getByRole('button',{name:'Confirm rejection',exact:true}).click();await manager.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.getByText('Pending sale rejected.',{exact:true}).waitFor();assert.equal(pendingRejects,1);assert.equal(stockQuantityA,3);assert.equal(upstream.filter(x=>x.path.includes('payment-options')||x.path.includes('cash-register/active')).length,accountReads);assert.deepEqual(upstream.filter(x=>x.method==='PATCH').at(-1).body,{status:'rejected',payments:[],advanceAmount:0});assert.equal(await manager.getByRole('button',{name:'View receipt',exact:true}).isDisabled(),true);assert.deepEqual(errors,[]);
   console.log('PASS pending sale actual Next BFF: stock conflict, partial completion once, frozen replay and foreign result rejection, terminal controls, rejection without money/register calls, mobile.');return;
  }
  if(customizationFixture){await customizationFixture.verify(page,workspace,upstream);return;}
  if(salesMode){
   await workspace.getByRole('button',{name:'Sales history',exact:true}).click();let manager=page.getByRole('dialog',{name:'Sales history'});await manager.getByRole('button',{name:'Open invoice INV-HISTORY-1',exact:true}).waitFor();await manager.getByRole('textbox',{name:'Search invoice, customer or phone'}).fill('010654');await manager.getByRole('button',{name:'Search',exact:true}).click();await page.waitForResponse(r=>r.url().includes('/sales?')&&r.url().includes('010654'));
   await manager.getByRole('button',{name:'Filters',exact:true}).click();const salesFilters=page.getByRole('dialog',{name:'Sales filters'});await salesFilters.locator('input[type=date]').first().fill('2000-01-01');await salesFilters.locator('input[type=date]').last().fill('2000-01-01');await salesFilters.getByRole('button',{name:'Apply filters',exact:true}).click();await salesFilters.waitFor({state:'hidden'});await manager.getByRole('button',{name:'Open invoice INV-HISTORY-1',exact:true}).click();const details=page.getByRole('dialog',{name:'Invoice details'});await details.getByText('History customer · 010654321',{exact:true}).waitFor();await details.getByRole('button',{name:'View receipt',exact:true}).click();await details.locator('.pos-due-stamp').waitFor();assert.equal(await details.getByText('PRIVATE-BATCH').count(),0);assert.equal(await details.getByRole('button',{name:'Collect outstanding due',exact:true}).count(),0);await details.getByRole('button',{name:'Back to invoice',exact:true}).click();await details.getByRole('button',{name:'Close invoice details'}).click();await manager.getByRole('button',{name:'Close sales history'}).click();
   await workspace.getByRole('button',{name:'Collect due',exact:true}).click();manager=page.getByRole('dialog',{name:'Collect due',exact:true});await manager.getByRole('button',{name:'Open invoice INV-HISTORY-1',exact:true}).click();const full=details.getByRole('button',{name:'Pay full due',exact:true});await full.waitFor();assert.equal(await full.evaluate(n=>n===document.activeElement),true);assert.equal(await details.getByRole('spinbutton',{name:'Collect amount',exact:true}).inputValue(),'20.45');await details.locator('select').filter({has:page.locator(`option[value="${cashAccountId}"]`)}).selectOption(cashAccountId);
   historyMakeStale=true;await details.getByRole('button',{name:'Collect payment',exact:true}).click();await details.getByRole('alert').getByText('Due changed. Check the current invoice before collecting.',{exact:true}).waitFor();assert.equal(historyWrites,0);await full.click();assert.equal(await details.getByRole('spinbutton',{name:'Collect amount',exact:true}).inputValue(),'15.45');await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.resolve('../outputs/tenant-due-collection-mobile.png')});assert.ok(await details.evaluate(n=>n.scrollWidth<=n.clientWidth));
   await details.getByRole('button',{name:'Collect payment',exact:true}).click();await details.getByRole('button',{name:'Retry same request',exact:true}).waitFor();const reads=historyReads;assert.equal(await manager.getByRole('button',{name:'Close sales history'}).isDisabled(),true);foreignHistorySale=true;await details.getByRole('button',{name:'Retry same request',exact:true}).click();await details.getByRole('alert').getByText('Collection response could not be verified.',{exact:true}).waitFor();foreignHistorySale=false;await details.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.getByText('Payment collected.',{exact:true}).waitFor();await details.getByRole('button',{name:'View receipt',exact:true}).waitFor();assert.equal(historyWrites,1);assert.equal(stockQuantityA,5);assert.equal(historySale.createdAt,'2000-01-01T04:00:00Z');assert.equal(historySale.dueAmount,'0');assert.equal(historyReads,reads+1);
   const writes=upstream.filter(x=>x.path.endsWith('/payments')&&x.path.startsWith('/api/v1/sales/'));assert.equal(writes.length,3);assert.equal(writes[0].key,writes[2].key);assert.deepEqual(writes[0].body,writes[2].body);assert.equal(writes[0].body.amount,15.45);assert.ok(writes.every(x=>x.tenant==='a'&&x.authorization==='Bearer fixture-http-only'));
   await details.getByRole('button',{name:'View receipt',exact:true}).click();assert.equal(await details.locator('.pos-due-stamp').count(),0);assert.equal(await details.getByRole('button',{name:'Collect payment'}).count(),0);await details.getByRole('button',{name:'Back to invoice',exact:true}).click();await details.getByRole('button',{name:'Close invoice details'}).click();await manager.getByRole('button',{name:'Close sales history'}).click();await workspace.getByRole('button',{name:'Collect due',exact:true}).click();await manager.getByText('No invoices found.',{exact:true}).waitFor();await manager.getByRole('button',{name:'Close sales history'}).click();
   await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await workspace.getByRole('button',{name:'Sales history',exact:true}).click();manager=page.getByRole('dialog',{name:'Sales history'});await manager.getByRole('button',{name:'Open invoice INV-HISTORY-1',exact:true}).click();await details.getByRole('button',{name:'View receipt',exact:true}).waitFor();await page.screenshot({path:path.resolve('../outputs/tenant-sales-history-dark-mobile.png')});assert.ok(await details.evaluate(n=>n.scrollWidth<=n.clientWidth));await details.getByRole('button',{name:'Close invoice details'}).click();foreignHistorySale=true;await manager.getByRole('button',{name:'Reload sales',exact:true}).click();await manager.getByRole('alert').filter({hasText:'Sales list could not be verified.'}).waitFor();assert.equal(await manager.locator('.tenant-sales-list li').count(),0);foreignHistorySale=false;await manager.getByRole('button',{name:'Close sales history'}).click();historyReadOnly=true;historySale={...historySale,paidAmount:'0',dueAmount:historySale.netPrice,paymentStatus:'due',transactions:[]};await page.evaluate(()=>dispatchEvent(new Event('focus')));await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.getAttribute('aria-busy')==='false'&&!document.querySelector('[aria-label="Go to Cash register"]'));await workspace.getByRole('button',{name:'Sales history',exact:true}).click();await manager.getByRole('button',{name:'Open invoice INV-HISTORY-1',exact:true}).click();await details.getByRole('button',{name:'View receipt',exact:true}).waitFor();assert.equal(await details.getByRole('button',{name:'Collect outstanding due',exact:true}).count(),0);assert.deepEqual(errors,[]);
   console.log('PASS sales actual Next BFF: server invoice/customer/date filters, clickable rows, quick due focus, stale due prevention, exact-key collection retry once, foreign response rejection, original invoice date, no stock movement, receipt separation, read-only and mobile themes.');return;
  }
  if(customerMode){
   await workspace.getByRole('button',{name:'Customers & advance',exact:true}).click();const manager=page.getByRole('dialog',{name:/^(Customers & advance|Customer detail)$/});
   await manager.getByRole('button',{name:'Add customer',exact:true}).click();const createCustomer=page.getByRole('dialog',{name:'Add customer',exact:true});await createCustomer.waitFor();assert.ok((await createCustomer.boundingBox()).width>=690,'Add Customer uses a comfortable modal width');assert.ok(await page.locator('dialog[aria-label="Customers & advance"] section[aria-label="Customer list"]').isVisible(),'customer list remains mounted below the create modal');await createCustomer.getByRole('button',{name:'Cancel',exact:true}).click();await createCustomer.waitFor({state:'hidden'});assert.ok(await manager.getByRole('button',{name:'Add customer',exact:true}).evaluate(node=>document.activeElement===node),'cancel restores focus to Add customer');await manager.getByRole('button',{name:'Add customer',exact:true}).click();await createCustomer.getByRole('textbox',{name:'Customer name',exact:true}).fill('Ledger customer');await createCustomer.getByRole('textbox',{name:'Phone',exact:true}).fill('010123');await page.setViewportSize({width:390,height:844});assert.ok(await createCustomer.evaluate(node=>node.scrollWidth<=node.clientWidth),'Add Customer modal does not overflow on mobile');await page.screenshot({path:path.resolve('../outputs/tenant-customer-create-mobile.png')});await page.setViewportSize({width:1280,height:720});await createCustomer.getByRole('button',{name:'Save customer',exact:true}).click();await createCustomer.getByRole('button',{name:'Retry same request',exact:true}).waitFor();assert.equal(await page.locator('dialog[aria-label="Customers & advance"] button[aria-label="Close customers"]').isDisabled(),true);await page.keyboard.press('Escape');assert.equal(await createCustomer.isVisible(),true,'cannot dismiss an uncertain write');await createCustomer.getByRole('button',{name:'Retry same request',exact:true}).click();await createCustomer.waitFor({state:'hidden'});await manager.getByRole('button',{name:'Edit customer',exact:true}).waitFor();assert.equal(customerCreates,1);
   const customerSales=manager.getByRole('tabpanel',{name:'Sales history'});
   await customerSales.getByRole('button',{name:'Open invoice INV-CUSTOMER-1',exact:true}).waitFor();assert.ok(upstream.some(call=>call.path==='/api/v1/sales'&&call.query.customerId===posCustomerId&&call.query.branchId===a1));
   await customerSales.getByRole('button',{name:'Open invoice INV-CUSTOMER-1',exact:true}).click();const customerInvoice=page.getByRole('dialog',{name:'Invoice details'});await customerInvoice.getByText('Customer medicine',{exact:true}).waitFor();await customerInvoice.getByText('BDT 10.00',{exact:true}).waitFor();await customerInvoice.getByRole('button',{name:'Close invoice details'}).click();
   foreignCustomerSale=true;await customerSales.getByRole('button',{name:'Open invoice INV-CUSTOMER-1',exact:true}).click();await customerInvoice.getByRole('alert').getByText('Customer invoice could not be verified.').waitFor();assert.equal(await customerInvoice.getByText('Customer medicine',{exact:true}).count(),0);await customerInvoice.getByRole('button',{name:'Close invoice details'}).click();foreignCustomerSale=false;
   await customerSales.getByRole('button',{name:'Filters',exact:true}).click();const customerSalesFilters=page.getByRole('dialog',{name:'Customer sales filters',exact:true});assert.ok(await customerSalesFilters.evaluate(node=>node.getBoundingClientRect().width>=700&&getComputedStyle(node.querySelector('.filter-modal-fields')).gridTemplateColumns.split(' ').length===3));await customerSalesFilters.getByLabel('From date',{exact:true}).fill('2026-11-02');await customerSalesFilters.getByLabel('To date',{exact:true}).fill('2026-11-01');await customerSalesFilters.getByRole('button',{name:'Apply filters',exact:true}).click();await customerSales.getByRole('alert').getByText('Start date must be on or before end date.').waitFor();assert.equal(await customerSalesFilters.isVisible(),true);await customerSalesFilters.getByLabel('To date',{exact:true}).fill('2026-11-30');await customerSalesFilters.getByLabel('Status',{exact:true}).selectOption('completed');await customerSalesFilters.getByRole('button',{name:'Apply filters',exact:true}).click();assert.ok((await customerSales.getByRole('button',{name:/^Filters/}).innerText()).includes('3'));await customerSales.getByRole('button',{name:'Open invoice INV-CUSTOMER-1',exact:true}).waitFor();assert.ok(upstream.some(call=>call.path==='/api/v1/sales'&&call.query.customerId===posCustomerId&&call.query.status==='completed'&&call.query.startDate==='2026-11-02'&&call.query.endDate==='2026-11-30'));
   await customerSales.getByRole('button',{name:/^Filters/}).click();await customerSalesFilters.getByLabel('Status',{exact:true}).selectOption('pending');await customerSalesFilters.getByRole('button',{name:'Close filters',exact:true}).click();
   await customerSales.getByRole('searchbox',{name:'Invoice search'}).fill('NONMATCHING');await customerSales.getByRole('button',{name:'Search',exact:true}).click();await customerSales.getByText('No sales found for this customer in the selected branch.').waitFor();assert.equal(upstream.filter(call=>call.path==='/api/v1/sales'&&call.query.search==='NONMATCHING').at(-1)?.query.status,'completed','cancelled modal edits must not leak into search');await customerSales.getByRole('button',{name:'Clear',exact:true}).click();await customerSales.getByRole('button',{name:'Open invoice INV-CUSTOMER-1',exact:true}).waitFor();
   await page.setViewportSize({width:390,height:844});await customerSales.getByRole('button',{name:'Filters',exact:true}).click();assert.equal(await customerSalesFilters.evaluate(node=>getComputedStyle(node.querySelector('.filter-modal-fields')).gridTemplateColumns.split(' ').length),1);await customerSalesFilters.getByRole('button',{name:'Close filters',exact:true}).click();assert.ok(await customerSales.evaluate(node=>node.scrollWidth<=node.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-customer-sales-mobile.png')});await page.setViewportSize({width:1280,height:720});
   await manager.getByRole('button',{name:'Edit customer',exact:true}).click();await manager.getByRole('textbox',{name:'Customer name',exact:true}).fill('Edited customer');await manager.getByRole('button',{name:'Save customer',exact:true}).click();await manager.getByRole('alert').getByText('Customer was changed. Reload before editing.',{exact:true}).waitFor();await manager.getByRole('button',{name:'Reload customer',exact:true}).click();await manager.getByRole('button',{name:'Edit customer',exact:true}).click();await manager.getByRole('textbox',{name:'Customer name',exact:true}).fill('Edited customer');await manager.getByRole('button',{name:'Save customer',exact:true}).click();await manager.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.getByRole('heading',{name:'Edited customer',exact:true}).waitFor();assert.equal(customerEdits,1);
   await manager.getByRole('button',{name:'Receive advance',exact:true}).click();await manager.getByRole('spinbutton',{name:'Amount',exact:true}).fill('30');await manager.locator('select').filter({has:page.locator(`option[value="${cashAccountId}"]`)}).selectOption(cashAccountId);await manager.getByRole('checkbox').check();await manager.getByRole('button',{name:'Confirm receive advance',exact:true}).click();await manager.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.locator('.customer-wallet').getByText('BDT 30.00',{exact:true}).waitFor();assert.equal(customerReceived,1);
   await manager.getByRole('tab',{name:'Advance ledger',exact:true}).click();
   const ledgerFiltersButton=manager.getByRole('region',{name:'Customer detail'}).getByRole('button',{name:/^Filters/});
   const ledgerFilterModal=page.getByRole('dialog',{name:'Ledger filters',exact:true});
   await ledgerFiltersButton.click();assert.ok(await ledgerFilterModal.evaluate(node=>node.getBoundingClientRect().width>=700&&getComputedStyle(node.querySelector('.tenant-filter-body form')).gridTemplateColumns.split(' ').length>=3),'customer ledger filters use the roomy multi-column layout');await ledgerFilterModal.locator('select').selectOption('refunded');await ledgerFilterModal.getByRole('button',{name:'Apply filters',exact:true}).click();await ledgerFilterModal.waitFor({state:'hidden'});await manager.getByText('No advance activity for these filters.',{exact:true}).waitFor();await manager.locator('.customer-wallet').getByText('BDT 30.00',{exact:true}).waitFor();
   await manager.getByRole('button',{name:'Refund advance',exact:true}).click();await manager.getByRole('spinbutton',{name:'Amount',exact:true}).fill('31');await manager.locator('select').filter({has:page.locator(`option[value="${cashAccountId}"]`)}).selectOption(cashAccountId);await manager.getByRole('checkbox').check();await manager.getByRole('button',{name:'Confirm refund advance',exact:true}).click();await manager.getByRole('alert').getByText('Refund exceeds the current advance balance.',{exact:true}).waitFor();assert.equal(customerRefunded,0);await manager.getByRole('spinbutton',{name:'Amount',exact:true}).fill('5');await manager.getByRole('button',{name:'Confirm refund advance',exact:true}).click();await manager.getByRole('button',{name:'Retry same request',exact:true}).click();await manager.locator('.customer-wallet').getByText('BDT 25.00',{exact:true}).waitFor();assert.equal(customerRefunded,1);assert.equal(await manager.locator('.customer-ledger-events li').count(),1);await manager.locator('.wallet-debit').getByText('− BDT 5.00',{exact:true}).waitFor();await manager.locator('.customer-ledger-direction').getByText('Out',{exact:true}).waitFor();await manager.getByText('Transaction reference',{exact:true}).waitFor();
   await ledgerFiltersButton.click();const box=await ledgerFilterModal.boundingBox();await page.mouse.click(Math.max(4,box.x-12),Math.max(4,box.y-12));await ledgerFilterModal.waitFor({state:'hidden'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.resolve('../outputs/tenant-customer-ledger-mobile.png')});assert.ok(await manager.evaluateAll(dialogs=>dialogs.every(n=>n.scrollWidth<=n.clientWidth)));
   foreignLedger=true;await manager.getByRole('button',{name:'Reload ledger',exact:true}).click();await manager.getByRole('alert').getByText('Advance ledger could not be verified.',{exact:true}).waitFor();assert.equal(await manager.locator('.customer-ledger-events').count(),0);foreignLedger=false;await manager.getByRole('button',{name:'Close customer details',exact:true}).click();
   await manager.getByRole('button',{name:/^Filters/}).click();const balanceFilters=page.getByRole('dialog',{name:'Filters',exact:true});await balanceFilters.locator('select').selectOption('has');await balanceFilters.getByRole('button',{name:'Apply filters',exact:true}).click();await manager.getByRole('button',{name:'Open customer Edited customer',exact:true}).waitFor();assert.ok(upstream.some(call=>call.path==='/api/v1/customers'&&call.query.hasAdvance==='true'));
   await manager.getByRole('button',{name:/^Filters/}).click();await balanceFilters.locator('select').selectOption('none');await balanceFilters.getByRole('button',{name:'Apply filters',exact:true}).click();await manager.getByText('No customers found.',{exact:true}).waitFor();assert.ok(upstream.some(call=>call.path==='/api/v1/customers'&&call.query.hasAdvance==='false'));
   await manager.getByRole('button',{name:/^Filters/}).click();await balanceFilters.getByRole('button',{name:'Clear filters',exact:true}).click();await manager.getByRole('button',{name:'Open customer Edited customer',exact:true}).waitFor();assert.equal(await manager.locator('.tenant-customer-list').evaluate(node=>getComputedStyle(node).overflowY),'visible');await page.screenshot({path:path.resolve('../outputs/tenant-customer-list-mobile.png')});
   await manager.getByRole('button',{name:'Close customers',exact:true}).click();await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await workspace.getByRole('button',{name:'Customers & advance',exact:true}).click();await manager.getByRole('button',{name:'Open customer Edited customer',exact:true}).click();await manager.locator('.customer-wallet').getByText('BDT 25.00',{exact:true}).waitFor();await manager.getByRole('tab',{name:'Advance ledger',exact:true}).click();await page.screenshot({path:path.resolve('../outputs/tenant-customer-ledger-dark-mobile.png')});assert.ok(await manager.evaluateAll(dialogs=>dialogs.every(n=>n.scrollWidth<=n.clientWidth)));
   await manager.getByRole('button',{name:'Close customer details',exact:true}).click();await manager.getByRole('button',{name:'Close customers',exact:true}).click();customerReadOnly=true;await page.evaluate(()=>dispatchEvent(new Event('focus')));await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.getAttribute('aria-busy')==='false');
   // Quiet focus refresh keeps aria-busy=false. Wait for refreshed permissions before reopening.
   // Otherwise the keyed customer workspace can remount and close the modal mid-test.
   await page.getByRole('dialog',{name:'Customer workspace'}).getByRole('button',{name:'Add customer',exact:true}).waitFor({state:'hidden'});
   await workspace.getByRole('button',{name:'Customers & advance',exact:true}).click();assert.equal(await manager.getByRole('button',{name:'Add customer',exact:true}).count(),0);await manager.getByRole('button',{name:'Open customer Edited customer',exact:true}).click();await manager.getByRole('heading',{name:'Edited customer',exact:true}).waitFor();assert.equal(await manager.getByRole('button',{name:'Edit customer',exact:true}).count(),0);assert.equal(await manager.getByRole('button',{name:'Receive advance',exact:true}).count(),0);assert.deepEqual(errors,[]);
   console.log('PASS customer actual Next BFF: create/edit response-loss retry, stale edit reload, advance receive/refund once, refund cap, scoped ledger filters with shop balance, foreign ledger rejection, popover outside dismissal, read-only access and mobile light/dark.');return;
  }
  if(posCreditMode){
   const pos=page.getByRole('dialog',{name:'Tenant point of sale'});
   await pos.locator('.tenant-pos-more-tools > summary').click();await pos.getByRole('checkbox',{name:'Auto-print receipt'}).uncheck();await pos.locator('.tenant-pos-more-tools > summary').click();assert.equal(await workspace.locator('.tenant-module-heading').count(),0);
   async function addAndCheckout(quantity){await pos.getByRole('region',{name:'POS medicines'}).locator('button.pos-product-card').filter({hasText:'Main medicine'}).first().click();await pos.getByRole('spinbutton',{name:'Quantity Main medicine'}).fill(String(quantity));await pos.getByRole('button',{name:'Proceed to checkout',exact:true}).click();await pos.getByRole('heading',{name:'Review & pay'}).waitFor();}
   async function selectCustomer(){await pos.locator('select[aria-label="Sale customer"]').selectOption(posCustomerId);await pos.locator('.pos-customer-summary').getByText('Registered customer',{exact:true}).waitFor();}
   await addAndCheckout(2);await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).fill('10');
   await pos.locator('.pos-funding-summary').getByText('BDT 20.00',{exact:true}).waitFor();
   assert.equal(await pos.locator('.pos-funding-summary').getByText('BDT 10.00',{exact:true}).count(),1);
   assert.equal(await pos.getByRole('button',{name:'Complete sale',exact:true}).isDisabled(),true);
   await pos.locator('.pos-checkout-save-actions').getByRole('button',{name:'Select customer',exact:true}).click();
   assert.ok(await pos.locator('select[aria-label="Sale customer"]').evaluate(node=>document.activeElement===node));
   const search=pos.getByRole('textbox',{name:'Search customers by name or phone'});await search.fill('010');const response=page.waitForResponse(r=>r.url().includes('/customers?')&&r.url().includes('010'));await search.press('Enter');await response;await selectCustomer();
   assert.equal(await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).inputValue(),'10');
   await pos.getByLabel('Discount amount',{exact:true}).fill('1');await pos.getByLabel('VAT (%)',{exact:true}).fill('5');await pos.getByLabel('Advance to apply',{exact:true}).fill('15');await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).fill('5');await pos.locator('select').filter({has:page.locator(`option[value="${cashAccountId}"]`)}).selectOption(cashAccountId);
   customerBalance=5;await pos.getByRole('button',{name:'Complete sale',exact:true}).click();await pos.getByRole('alert').getByText('Advance exceeds the available balance or permission.',{exact:true}).first().waitFor();assert.equal(posWrites,0);assert.equal(upstream.filter(x=>x.path==='/api/v1/sales').length,0);
   await pos.getByLabel('Advance to apply',{exact:true}).fill('5');await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).fill('10');assert.equal(await pos.locator('.tenant-pos-checkout').getAttribute('data-due'),'true');await pos.locator('.pos-funding-summary').getByText('BDT 15.45',{exact:true}).waitFor();await page.screenshot({path:path.resolve('../outputs/tenant-pos-partial-checkout.png')});
   await pos.getByRole('button',{name:'Complete sale',exact:true}).click();await pos.getByRole('button',{name:'Retry same request',exact:true}).waitFor();const reads=customerReads;assert.equal(await pos.getByLabel('Advance to apply',{exact:true}).isDisabled(),true);await pos.getByRole('button',{name:'Retry same request',exact:true}).click();await pos.getByRole('button',{name:'New sale',exact:true}).waitFor();assert.equal(customerReads,reads);assert.equal(posWrites,1);assert.equal(customerBalance,0);assert.equal(stockQuantityA,3);
   await pos.locator('.pos-due-stamp').getByText('DUE',{exact:true}).waitFor();await pos.locator('.pos-receipt-due').getByText('BDT 15.45',{exact:true}).waitFor();await pos.getByText('Paid incl. advance',{exact:true}).waitFor();await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.resolve('../outputs/tenant-pos-partial-receipt-mobile.png')});assert.ok(await pos.evaluate(n=>n.scrollWidth<=n.clientWidth));
   const attempts=upstream.filter(x=>x.path==='/api/v1/sales');assert.equal(attempts.length,2);assert.equal(attempts[0].key,attempts[1].key);assert.deepEqual(attempts[0].body,attempts[1].body);assert.equal(attempts[0].body.customerId,posCustomerId);assert.equal(attempts[0].body.advanceAmount,5);assert.equal(attempts[0].body.payments[0].amount,10);
   await pos.locator('.tenant-pos-receipt-modal').getByRole('button',{name:'Close',exact:true}).click();await pos.getByRole('region',{name:'POS medicines'}).waitFor();assert.equal(await pos.locator('.tenant-pos-receipt-modal').count(),0);await addAndCheckout(1);await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).fill('0');assert.equal(await pos.getByRole('button',{name:'Complete sale',exact:true}).isDisabled(),true);await selectCustomer();assert.equal(await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).inputValue(),'0');assert.equal(await pos.getByRole('button',{name:'Complete sale',exact:true}).isEnabled(),true);await pos.getByRole('button',{name:'Complete sale',exact:true}).click();await pos.getByRole('button',{name:'Retry same request',exact:true}).click();await pos.getByRole('button',{name:'New sale',exact:true}).waitFor();await pos.getByText('Unpaid',{exact:false}).waitFor();await pos.locator('.pos-receipt-due').getByText('BDT 15.00',{exact:true}).waitFor();assert.equal(customerBalance,0);assert.equal(posWrites,2);assert.deepEqual(upstream.filter(x=>x.path==='/api/v1/sales').at(-1).body.payments,[]);
   await pos.getByRole('button',{name:'New sale',exact:true}).click();await addAndCheckout(1);foreignPosCustomers=true;await pos.getByRole('textbox',{name:'Search customers by name or phone'}).fill('foreign');await pos.getByRole('button',{name:'Search customers',exact:true}).click();await pos.getByRole('alert').getByText('Customers could not be verified.',{exact:true}).waitFor();assert.equal(await pos.locator(`select[aria-label="Sale customer"] option[value="${posCustomerId}"]`).count(),0);foreignPosCustomers=false;
   await pos.getByRole('button',{name:'Exit POS',exact:true}).click();await pos.getByRole('button',{name:'Discard and exit',exact:true}).click();assert.equal(await workspace.locator('.tenant-pos-inline .tenant-pos-cart-lines article').count(),0);noAdvancePermission=true;await page.evaluate(()=>dispatchEvent(new Event('focus')));await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.getAttribute('aria-busy')==='false');await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await workspace.getByRole('button',{name:'Open tenant POS',exact:true}).click();await addAndCheckout(1);await selectCustomer();assert.equal(await pos.getByLabel('Advance to apply',{exact:true}).isDisabled(),true);await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).fill('0');assert.ok(await pos.evaluate(node=>{
    const fields=node.querySelector('.tenant-pos-checkout fieldset'),footer=node.querySelector('.tenant-pos-checkout footer');
    return fields.scrollHeight>fields.clientHeight&&fields.getBoundingClientRect().bottom<=footer.getBoundingClientRect().top;
   }));await page.screenshot({path:path.resolve('../outputs/tenant-pos-due-checkout-dark-mobile.png')});assert.ok(await pos.evaluate(n=>n.scrollWidth<=n.clientWidth));assert.deepEqual(errors,[]);
   await pos.getByRole('button',{name:'Add customer',exact:true}).click();
   const addCustomer=page.getByRole('dialog',{name:'Add customer',exact:true});
   await addCustomer.getByLabel('Customer name').fill('Quick customer');
   await addCustomer.getByLabel('Phone',{exact:true}).fill('01700001122');
   await addCustomer.getByRole('button',{name:'Save customer'}).click();
   await addCustomer.getByRole('button',{name:'Retry same request'}).click();
   await pos.locator('.pos-customer-summary').getByText('Quick customer',{exact:true}).waitFor();
   assert.equal(customerCreates,1);
   console.log('PASS registered POS actual Next BFF: server customer search/detail, stale wallet refresh before save, partial cash+advance, full due without account, frozen retry without another wallet read, exact due receipt/stamp, foreign customer rejection, no-advance permission, mobile light/dark.');return;
  }
  if(posMode){
   const pos=page.getByRole('dialog',{name:'Tenant point of sale'}),search=pos.getByRole('textbox',{name:'Search POS medicines'});
   const moreTools=pos.locator('.tenant-pos-more-tools > summary');
   await pos.locator('.tenant-pos-medicines.cards .pos-card-cell').first().waitFor();
   assert.equal(await pos.locator('header small kbd').count(),0,'the shortcut legend belongs in the modal, not the POS title bar');
   const toolbarLayout=await pos.locator('.tenant-pos-search').evaluate(bar=>({wrap:getComputedStyle(bar).flexWrap,overflow:bar.scrollWidth>bar.clientWidth+1,centers:['.pos-search-field','.tenant-pos-search-submit','.pos-filter-toggle','.tenant-pos-sort','.tenant-pos-view-switch','.tenant-pos-header-actions'].map(selector=>{const rect=bar.querySelector(selector).getBoundingClientRect();return Math.round(rect.top+rect.height/2);})}));
   assert.equal(toolbarLayout.wrap,'nowrap','desktop POS search toolbar must not wrap');
   assert.equal(toolbarLayout.overflow,false,'desktop POS search toolbar must fit the viewport');
   assert.ok(Math.max(...toolbarLayout.centers)-Math.min(...toolbarLayout.centers)<=4,`desktop POS controls must share a row: ${JSON.stringify(toolbarLayout)}`);
   assert.equal(await pos.locator('.tenant-pos-medicines.cards .pos-card-cell').first().evaluate(cell=>{const footer=cell.querySelector('.pos-product-footer');const outer=cell.getBoundingClientRect(),inside=footer.getBoundingClientRect();return inside.bottom<=outer.bottom+1&&inside.top>=outer.top;}),true,'View details is inside its tinted product card');
   await page.screenshot({path:path.resolve('../outputs/tenant-pos-compact-toolbar-desktop.png')});
   await moreTools.click();
   await pos.getByRole('checkbox',{name:'Auto-print receipt'}).check();
   await moreTools.click();
   await page.evaluate(()=>{
    window.receiptPrints=[];window.receiptPrintFrame=null;
    const append=document.body.append.bind(document.body);
    document.body.append=(...nodes)=>{
     append(...nodes);
     for(const node of nodes){
      if(!(node instanceof HTMLIFrameElement)||node.title!=='Receipt print document')continue;
      const frameWindow=node.contentWindow;
      frameWindow.print=()=>{
       window.receiptPrints.push(node.contentDocument.body.innerText);
       window.receiptPrintFrame=frameWindow; // Simulate print dialog cancel after receipt assertions.
      };
     }
    };
   });
   const filters=pos.locator('button.pos-filter-toggle');
   await filters.click();
   const filterPanel=page.getByRole('dialog',{name:'Filters',exact:true});
   assert.ok(await filterPanel.evaluate(node=>node.getBoundingClientRect().width>=700&&getComputedStyle(node.querySelector('.pos-catalog-filters')).gridTemplateColumns.split(' ').length>=3),'POS filters use the wide three-column layout');
   assert.equal(await filterPanel.getByLabel('Exact barcode',{exact:true}).isVisible(),true,'commonly used barcode filter stays visible without expanding advanced fields');
   assert.deepEqual(await pos.evaluate(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    return [x,y,width,height];
   }),[0,0,page.viewportSize().width,page.viewportSize().height]);
   const category=filterPanel.getByRole('button',{name:'Category',exact:true});
   assert.match(await category.innerText(),/Category/);
   await category.click();
   const picker=pos.locator('.tenant-reference-anchored:popover-open');
   await picker.getByRole('option',{name:'Own reference'}).waitFor();
   const anchor=await category.boundingBox(),popup=await picker.boundingBox();
   assert.ok(anchor&&popup&&Math.abs(anchor.x+anchor.width-popup.x-popup.width)<16);
   assert.ok(Math.abs(popup.y-anchor.y-anchor.height)<16||Math.abs(anchor.y-popup.y-popup.height)<16);
   await page.keyboard.press('Escape');
   await picker.waitFor({state:'hidden'});
   assert.ok(await filterPanel.isVisible());

   await filterPanel.getByText('More filters',{exact:true}).click();
   await filterPanel.getByRole('textbox',{name:'Dosage form'}).fill('Tablet');
   await filterPanel.getByRole('textbox',{name:'Exact barcode'}).fill('00123');
   await page.screenshot({path:path.resolve('../outputs/tenant-pos-filters-desktop.png')});
   await Promise.all([
    page.waitForResponse(r=>r.ok()&&r.url().includes('/pos/medicines?')&&r.url().includes('dosageForm=Tablet')&&r.url().includes('barcode=00123')),
    filterPanel.getByRole('button',{name:'Apply filters'}).click(),
   ]);
   assert.equal(await filters.getAttribute('aria-expanded'),'false');
   await filters.click();
   await page.keyboard.press('Escape');
   assert.equal(await filters.getAttribute('aria-expanded'),'false');
   assert.equal(await pos.isVisible(),true);
   await pos.getByRole('button',{name:'Clear filters'}).click();
   await Promise.all([page.waitForResponse(r=>r.ok()&&r.url().includes('/pos/medicines?')&&r.url().includes('sortBy=name')&&r.url().includes('sortOrder=asc')),pos.getByLabel('Sort POS medicines').selectOption('name:asc')]);
   assert.ok(upstream.some(call=>call.path==='/api/v1/pos/medicines'&&call.query.sortBy==='name'&&call.query.sortOrder==='asc'));
   await pos.getByLabel('Sort POS medicines').selectOption('createdAt:desc');
   await pos.getByRole('region',{name:'POS medicines'}).locator('button.pos-product-card').filter({hasText:'Main medicine'}).first().waitFor();await search.fill('00123');await Promise.all([page.waitForResponse(r=>r.url().includes('/pos/medicines?')&&r.url().includes('00123')),search.press('Enter')]);
   await search.press('ArrowDown');await page.keyboard.press('Enter');const qty=pos.getByRole('spinbutton',{name:'Quantity Main medicine'});await qty.waitFor();await qty.fill('2');await qty.press('Enter');assert.equal(await pos.getByRole('complementary',{name:'Current sale'}).count(),1,'desktop cart remains visible after editing quantity');
   await pos.getByRole('button',{name:'Barcode search'}).click();
   const scan=pos.getByRole('textbox',{name:'Scan barcode'});
   await scan.fill('00123');
   await Promise.all([page.waitForResponse(r=>r.ok()&&r.url().includes('barcode=00123')),scan.press('Enter')]);
   await pos.getByRole('button',{name:'Close barcode scanner'}).click();
   assert.equal(await pos.getByRole('region',{name:'Quick quantity'}).count(),0);
   await page.keyboard.press('F8');
   assert.equal(await qty.inputValue(),'3');
   await qty.fill('2');
   await moreTools.click();await pos.getByRole('button',{name:'Hold cart',exact:true}).click();
   await moreTools.click();await pos.getByRole('button',{name:'Held carts (1)',exact:true}).click();
   await pos.getByRole('button',{name:'Resume cart',exact:true}).click();
   assert.equal(await qty.inputValue(),'2');
   await qty.press('Enter');
   await page.keyboard.press('F8');await qty.waitFor();assert.equal(await qty.inputValue(),'2');await page.keyboard.press('F8');await page.screenshot({path:path.resolve('../outputs/tenant-pos-redesign-card-desktop.png')});await pos.getByRole('button',{name:'List mode',exact:true}).click();assert.equal(await pos.locator('.tenant-pos-medicines.list').count(),1);
    assert.equal(await pos.locator('.pos-list-add').count(),0,'compact list removes the duplicate Add button');
    const compactRowBox=await pos.locator('.pos-list-cell').first().boundingBox();
    assert.ok(compactRowBox&&compactRowBox.height<=62&&compactRowBox.height>=40,'compact desktop row must stay within 40–62px');
    assert.equal(await pos.getByRole('button',{name:'View details Main medicine'}).locator('svg').count(),1,'details uses an eye icon only');
    const desktopSize=page.viewportSize();
    await page.setViewportSize({width:390,height:760});await page.keyboard.press('F8');
    const cartPanel=await pos.locator('.tenant-pos-cart').boundingBox(),quickCashButton=await pos.locator('.tenant-pos-cart .pos-quick-cash').boundingBox();
    assert.ok(cartPanel&&quickCashButton&&quickCashButton.width>=cartPanel.width-50,'mobile quick cash fills cart footer width');
    assert.ok(await pos.evaluate(node=>node.scrollWidth<=node.clientWidth),'mobile cashier has no horizontal overflow');
    await page.keyboard.press('F8');if(desktopSize)await page.setViewportSize(desktopSize);
   assert.equal(await pos.getByRole('button',{name:'List mode',exact:true}).getAttribute('aria-pressed'),'true');
   assert.equal(await pos.getByRole('button',{name:'Card mode',exact:true}).getAttribute('aria-pressed'),'false');
   assert.equal(await page.evaluate(()=>localStorage.getItem('pharmacy.pos.view:a:u:11111111-1111-4111-8111-111111111111')),'list');
   await page.screenshot({path:path.resolve('../outputs/tenant-pos-redesign-list-desktop.png')});
   await page.evaluate(()=>dispatchEvent(new Event('focus')));assert.equal(await pos.count(),1);await pos.getByRole('button',{name:'Proceed to checkout',exact:true}).click();await pos.getByRole('heading',{name:'Review & pay'}).waitFor();await pos.getByLabel('Discount amount',{exact:true}).fill('1');await pos.getByLabel('VAT (%)',{exact:true}).fill('5');assert.equal(await pos.getByRole('spinbutton',{name:'Collect now',exact:true}).inputValue(),'30.45','regular checkout updates automatic collection');
   const paymentMethod=pos.getByLabel('Payment method',{exact:true});
   await paymentMethod.selectOption('Bank Transfer');
   await pos.locator(`option[value="${bankAccountId}"]`).waitFor({state:'attached'});
   assert.equal(await pos.locator(`option[value="${cashAccountId}"]`).count(),0);
   posRegisterClosed=true;
   await paymentMethod.selectOption('cash');
   await pos.locator('.tenant-pos-register-banner').getByText('Open your cash register in this branch before checkout.').waitFor();
   await pos.locator(`option[value="${cashAccountId}"]`).waitFor({state:'attached'});
   assert.ok(await pos.getByRole('button',{name:'Complete sale',exact:true}).isDisabled());
   posRegisterClosed=false;
   await pos.getByRole('button',{name:'Recheck checkout'}).click();
   await pos.getByText('Register verified for this branch.').waitFor();

   await pos.locator('select').filter({has:page.locator(`option[value="${cashAccountId}"]`)}).selectOption(cashAccountId);
   await pos.getByRole('button',{name:'Calculator',exact:true}).click();await page.getByRole('dialog',{name:'Calculator',exact:true}).getByRole('button',{name:'Close calculator'}).click();
   await pos.getByRole('button',{name:'Complete sale',exact:true}).click();await pos.getByRole('alert').getByText('Insufficient unreserved stock',{exact:true}).waitFor();assert.equal(posWrites,0);await pos.getByRole('button',{name:'Complete sale',exact:true}).click();await pos.getByRole('button',{name:'Retry same request',exact:true}).waitFor();assert.equal(posWrites,1);assert.equal(await pos.getByRole('button',{name:'Exit POS'}).isDisabled(),true);
   foreignPosReply=true;await pos.getByRole('button',{name:'Retry same request',exact:true}).click();await pos.getByRole('alert').getByText('Sale response could not be verified.',{exact:true}).waitFor();assert.equal(await pos.getByRole('button',{name:'New sale'}).count(),0);foreignPosReply=false;await pos.getByRole('button',{name:'Retry same request',exact:true}).click();await pos.getByRole('button',{name:'New sale',exact:true}).waitFor();assert.equal(await pos.locator('.tenant-pos-receipt-modal').evaluate(node=>node.matches(':modal')),true,'receipt opens as a native modal');assert.equal(await pos.locator('.tenant-pos-catalog').count(),1,'cashier stays mounted behind receipt');assert.equal(posWrites,1);assert.equal(stockQuantityA,3);assert.equal(await pos.getByText('SHOULD-NOT-BE-ON-RECEIPT').count(),0);await pos.getByText('BDT 30.45',{exact:true}).first().waitFor();
   await page.waitForFunction(()=>window.receiptPrints.length===1);
   const printed=await page.evaluate(()=>window.receiptPrints[0]);
   assert.match(printed,/Main medicine/);
   assert.match(printed,/BDT 30\.45/);
   assert.match(printed,/Main Pharmacy/,'printed receipt must use the shop name');
   assert.match(printed,/Issued by: Nusrat Akter/,'printed receipt must show the recorded invoice issuer');
   assert.doesNotMatch(printed,/DO-NOT-PRINT-BRANCH/,'branch name must never be printed');
   assert.equal(await pos.getByRole('button',{name:'Print receipt',exact:true}).isVisible(),true);
   const writes=upstream.filter(x=>x.path==='/api/v1/sales');assert.equal(writes.length,4);assert.notEqual(writes[0].key,writes[1].key);assert.equal(writes[1].key,writes[2].key);assert.deepEqual(writes[1].body,writes[3].body);assert.ok(writes.every(x=>x.tenant==='a'&&x.authorization==='Bearer fixture-http-only'));
   await page.setViewportSize({width:390,height:844});assert.ok(await pos.evaluate(n=>n.scrollWidth<=n.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-pos-receipt-mobile.png')});await page.evaluate(()=>window.receiptPrintFrame.dispatchEvent(new Event('afterprint')));await pos.getByRole('region',{name:'POS medicines'}).waitFor();assert.equal(await pos.locator('.tenant-pos-receipt').count(),0,'print/cancel returns to cashier automatically');await page.waitForFunction(()=>document.activeElement instanceof HTMLInputElement&&document.activeElement.placeholder.includes('Search medicine'));await pos.getByRole('button',{name:'Exit POS',exact:true}).click();await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await workspace.getByRole('button',{name:'Open tenant POS',exact:true}).click();await pos.getByRole('region',{name:'POS medicines'}).locator('button.pos-product-card').filter({hasText:'Main medicine'}).first().waitFor();const mobileRow=pos.getByRole('region',{name:'POS medicines'}).locator('button.pos-list-row').first();const mobileName=await mobileRow.locator('.pos-list-title strong').boundingBox();const mobileBounds=await mobileRow.boundingBox();await page.screenshot({path:path.resolve('../outputs/tenant-pos-dark-mobile.png')});const mobileLayout=await mobileRow.evaluate(node=>({row:node.getBoundingClientRect().toJSON(),main:node.querySelector('.pos-list-main')?.getBoundingClientRect().toJSON(),right:node.querySelector('.pos-list-right')?.getBoundingClientRect().toJSON(),scrollWidth:node.scrollWidth,clientWidth:node.clientWidth,scrollLeft:node.closest('.tenant-pos-products')?.scrollLeft,display:getComputedStyle(node).display}));assert.ok(mobileName&&mobileBounds&&mobileName.width>0&&mobileName.x>=0&&mobileName.x>=mobileBounds.x-1&&mobileName.x+mobileName.width<=Math.min(page.viewportSize().width,mobileBounds.x+mobileBounds.width)+1,`Mobile POS list medicine name visibility: ${JSON.stringify({mobileName,mobileBounds,mobileLayout})}`);assert.ok(await pos.evaluate(n=>n.scrollWidth<=n.clientWidth));assert.deepEqual(errors,[]);
   console.log('PASS tenant POS actual Next BFF: backend barcode search, keyboard cart/quantity, list mode, focus preservation, register/account checkout, calculator, discount/VAT, stock conflict, ambiguous retry once, foreign receipt rejection, print receipt content, mobile light/dark.');return;
  }
  if(registerMode){
   await workspace.getByRole('button',{name:'My cash register',exact:true}).click();const modal=page.getByRole('dialog',{name:'My cash register'});
   await modal.getByRole('button',{name:'Open register',exact:true}).click();await modal.getByLabel('Counted cash',{exact:true}).fill('100');await modal.getByRole('button',{name:'Confirm open register',exact:true}).click();
   await modal.getByRole('button',{name:'Retry same request'}).click();await modal.getByRole('heading',{name:'Register open',exact:true}).waitFor();assert.equal(registerWrites,1);
   await modal.getByRole('button',{name:'Filters',exact:true}).click();const registerFilter=page.locator('.register-filter');await registerFilter.waitFor({state:'visible'});await registerFilter.getByLabel('From date').fill('2026-11-26');await registerFilter.getByLabel('To date').fill('2026-11-01');const registerReads=upstream.filter(row=>row.path==='/api/v1/pharmacy/cash-register'&&row.method==='GET').length;await registerFilter.getByRole('button',{name:'Apply filters'}).click();await registerFilter.getByRole('alert').getByText('Start date must be on or before end date').waitFor();assert.equal(upstream.filter(row=>row.path==='/api/v1/pharmacy/cash-register'&&row.method==='GET').length,registerReads,'invalid register dates must not call the backend');const box=await modal.boundingBox();await page.mouse.click(box.x+box.width-15,box.y+70);assert.equal(await page.locator('.register-filter').evaluate(n=>n.matches(':popover-open')),false);
   await modal.getByRole('button',{name:'Close register',exact:true}).click();await modal.getByLabel('Counted cash',{exact:true}).fill('99');await modal.getByText('Cash short',{exact:true}).waitFor();assert.ok(await modal.getByRole('button',{name:'Confirm close register',exact:true}).isDisabled());await modal.getByLabel('Closing note',{exact:true}).fill('One short');await modal.getByRole('checkbox').check();await modal.getByRole('button',{name:'Confirm close register',exact:true}).click();await modal.getByRole('button',{name:'Retry same request'}).click();await modal.getByRole('heading',{name:'No open register',exact:true}).waitFor();assert.equal(registerWrites,2);assert.equal(register.difference,-1);
   await modal.getByRole('button',{name:/Cash movements/}).click();await modal.getByText('No cash movements found.',{exact:true}).waitFor();
   await page.setViewportSize({width:390,height:844});assert.ok(await modal.evaluate(n=>n.scrollWidth<=n.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-register-mobile.png')});
   await modal.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await workspace.getByRole('button',{name:'My cash register',exact:true}).click();await modal.getByRole('heading',{name:'No open register',exact:true}).waitFor();await page.screenshot({path:path.resolve('../outputs/tenant-register-dark.png')});
   register={...register,status:'open',closingBalance:-20,actualBalance:null,difference:null};registers[0]=register;await modal.getByRole('button',{name:'Reload register'}).click();await modal.getByText('This register has an inherited book deficit. Enter the cash counted and explain the difference. Closing does not adjust account funds.',{exact:true}).waitFor();
   await modal.getByRole('button',{name:'Close register',exact:true}).click();await modal.getByLabel('Counted cash',{exact:true}).fill('0');await modal.getByLabel('Closing note',{exact:true}).fill('Inherited deficit reviewed');await modal.getByRole('checkbox').check();await modal.getByRole('button',{name:'Confirm close register',exact:true}).click();await modal.getByRole('button',{name:'Retry same request'}).click();await modal.getByRole('heading',{name:'No open register',exact:true}).waitFor();assert.equal(register.closingBalance,-20);assert.equal(register.difference,20);assert.equal(registerWrites,3);
   foreignRegister=true;await modal.getByRole('button',{name:'Reload register'}).click();await modal.getByRole('alert').getByText('Register data could not be verified.',{exact:true}).waitFor();assert.equal(await modal.getByRole('button',{name:'Open register',exact:true}).count(),0);assert.deepEqual(errors,[]);
   console.log('PASS register actual Next BFF: open/close lost-response retry exactly once, own actor response rejection, discrepancy, history, cash movement empty state, filter outside-dismiss, mobile light/dark.');return;
  }
  assert.equal(await workspace.getByRole('navigation',{name:'Shop navigation'}).getByRole('button',{name:'Go to Reports'}).count(),1);assert.equal(await workspace.getByRole('navigation',{name:'Shop navigation'}).getByRole('button',{name:'Go to Medicine catalog'}).count(),catalogMode?1:0);
  if(catalogMode){
   const catalog=workspace.getByRole('region',{name:'Shop medicines and inventory'});
   await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
   await catalog.getByRole('button',{name:'Next',exact:true}).click();await catalog.getByRole('button',{name:/Next medicine/}).waitFor();
   await catalog.getByRole('button',{name:'Previous',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
   const medicineCard=catalog.getByRole('button',{name:'View medicine details Main medicine',exact:true});
   assert.equal(await medicineCard.locator('.tenant-catalog-medicine-meta').count(),1);
   await catalog.getByRole('button',{name:'List mode',exact:true}).click();await catalog.getByRole('columnheader',{name:'Sale price',exact:true}).waitFor();assert.equal(await catalog.getByRole('button',{name:'View medicine details Main medicine',exact:true}).count(),1);
   await catalog.getByRole('button',{name:'Card mode',exact:true}).click();await medicineCard.waitFor();
   await Promise.all([page.waitForResponse(r=>r.ok()&&r.url().includes('/pharmacy/medicines?')&&r.url().includes('sortBy=salePrice')&&r.url().includes('sortOrder=asc')),catalog.getByRole('combobox',{name:'Sort catalog medicines'}).selectOption('salePrice:asc')]);
   assert.ok(upstream.some(call=>call.path==='/api/v1/pharmacy/medicines'&&call.query.sortBy==='salePrice'&&call.query.sortOrder==='asc'));
   await medicineCard.click();const medicineDetail=page.getByRole('dialog',{name:'Main medicine',exact:true});await medicineDetail.getByText('a-BATCH',{exact:true}).waitFor();
   assert.equal(await medicineDetail.locator('.tenant-catalog-detail-facts').count(),1);
   await medicineDetail.getByText('MRP: BDT 20.00',{exact:false}).waitFor();
   const medicineViewport=page.viewportSize();await page.setViewportSize({width:390,height:844});assert.ok(await medicineDetail.evaluate(node=>node.scrollWidth<=node.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-catalog-detail-mobile.png')});
   await page.setViewportSize(medicineViewport);await page.getByRole('button',{name:'Close medicine details'}).click();
   denyCatalog=true;await catalog.getByRole('button',{name:/Main medicine/}).click();await catalog.getByRole('alert').getByText('Insufficient tenant permissions').waitFor();assert.equal(await catalog.locator('.tenant-medicine').count(),0);
   denyCatalog=false;await catalog.getByRole('button',{name:'Retry',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
   const filterTrigger=catalog.getByRole('button',{name:'Filters',exact:true});
   await filterTrigger.click();
   const medicineFilters=page.getByRole('dialog',{name:'Medicine filters'});
   const filterBox=await medicineFilters.boundingBox(),viewport=page.viewportSize();
   assert.ok(filterBox&&filterBox.x>=0&&filterBox.y>=0&&filterBox.x+filterBox.width<=viewport.width+1&&filterBox.y+filterBox.height<=viewport.height+1);
   assert.ok(filterBox.width>=700&&await medicineFilters.evaluate(node=>getComputedStyle(node.querySelector('.tenant-filter-body form')).gridTemplateColumns.split(' ').length>=3),'catalog filters show three columns at desktop width');
   await medicineFilters.getByLabel('Barcode',{exact:true}).fill('00123');
   await page.getByRole('button',{name:'Apply filters',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
   assert.ok(upstream.some(call=>call.query.barcode==='00123'&&call.query.branchId===a1));
   await catalog.getByRole('button',{name:'Filters',exact:true}).click();await medicineFilters.getByLabel('Branch catalog scope',{exact:true}).selectOption('false');await medicineFilters.getByText('Advanced name filters').click();await medicineFilters.getByLabel('Exact Bangla medicine name',{exact:true}).fill('নাপা');await medicineFilters.getByRole('button',{name:'Apply filters',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
   assert.ok(upstream.some(call=>call.query.registeredOnly==='false'&&call.query.nameBangla==='নাপা'&&call.query.branchId===a1));
   await catalog.getByRole('button',{name:'Filters',exact:true}).click();await page.mouse.click(4,4);await medicineFilters.waitFor({state:'hidden'});
   await catalog.getByRole('button',{name:'Filters',exact:true}).click();await medicineFilters.getByRole('button',{name:'Clear filters',exact:true}).click();await medicineFilters.waitFor({state:'hidden'});
   await catalog.getByRole('textbox',{name:'Search shop medicines'}).fill('none');await catalog.getByRole('button',{name:'Search',exact:true}).click();await catalog.getByText('No matching records in this branch.').waitFor();
   await catalog.getByRole('textbox',{name:'Search shop medicines'}).fill('Main');denyCatalog=true;await catalog.getByRole('button',{name:'Search',exact:true}).click();await catalog.getByRole('alert').getByText('Insufficient tenant permissions').waitFor();assert.equal(await catalog.locator('.tenant-medicine').count(),0);
   denyCatalog=false;foreignCatalog=true;await catalog.getByRole('button',{name:'Retry',exact:true}).click();await catalog.getByRole('alert').getByText('Medicines could not be loaded. Please try again.').waitFor();assert.equal(await catalog.locator('.tenant-medicine').count(),0);
   foreignCatalog=false;await catalog.getByRole('button',{name:'Retry',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
   await catalog.getByRole('tab',{name:'Inventory',exact:true}).click();await catalog.getByRole('cell',{name:'a-BATCH',exact:true}).waitFor();
   assert.equal(await catalog.locator('.tenant-inventory-expiry.is-valid').count(),1);
   await catalog.getByRole('group',{name:'Inventory view'}).getByRole('button',{name:'Card mode'}).click();
   await catalog.locator('.tenant-inventory-card').getByText('a-BATCH',{exact:false}).waitFor();
   assert.equal(await catalog.locator('.tenant-inventory-card').getByRole('button',{name:/View history Main medicine/}).count(),1);
   assert.equal(await catalog.locator('.tenant-inventory-card').getByRole('button',{name:/Adjust stock Main medicine/}).count(),0);
   await page.setViewportSize({width:390,height:844});assert.ok(await catalog.locator('.tenant-inventory-grid').evaluate(node=>node.scrollWidth<=node.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-inventory-card-view-mobile.png')});await page.setViewportSize(medicineViewport);
   await catalog.getByRole('group',{name:'Inventory view'}).getByRole('button',{name:'List mode'}).click();await catalog.getByRole('cell',{name:'a-BATCH',exact:true}).waitFor();
   await page.setViewportSize({width:390,height:844});assert.ok(await catalog.locator('.tenant-catalog-responsive-table').evaluate(node=>node.scrollWidth<=node.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-inventory-cards-mobile.png')});await page.setViewportSize(medicineViewport);
   await catalog.getByRole('button',{name:'Filters',exact:true}).click();const inventoryFilters=page.getByRole('dialog',{name:'Medicine filters'});
   await inventoryFilters.getByRole('button',{name:'Stock medicine',exact:true}).click();await page.getByRole('option',{name:'Main medicine',exact:true}).click();
   await inventoryFilters.getByRole('button',{name:'Apply filters'}).click();await catalog.getByRole('cell',{name:'a-BATCH',exact:true}).waitFor();
   assert.ok(upstream.some(call=>call.path==='/api/v1/pharmacy/stocks'&&call.query.medicineId===medicineId&&call.query.branchId===a1));
   await catalog.getByRole('button',{name:'Filters',exact:true}).click();const batchInput=inventoryFilters.getByLabel('Batch number',{exact:true});await batchInput.click();
   assert.deepEqual(await batchInput.evaluate(node=>{const style=getComputedStyle(node);return [style.outlineOffset,style.boxShadow];}),['-2px','none']);
   await batchInput.fill('a-BATCH');await page.getByRole('button',{name:'Apply filters',exact:true}).click();await catalog.getByRole('cell',{name:'a-BATCH',exact:true}).waitFor();
   assert.ok(upstream.some(call=>call.query.batchNumber==='a-BATCH'&&call.query.branchId===a1));
   await catalog.getByRole('tab',{name:'Stock history',exact:true}).click();await catalog.getByRole('cell',{name:'+5 Pcs',exact:true}).waitFor();
   const historyView=catalog.getByRole('group',{name:'History view'});await historyView.getByRole('button',{name:'Card mode'}).click();
   const catalogHistoryCard=catalog.locator('.tenant-history-card');await catalogHistoryCard.getByText('+5 Pcs',{exact:true}).waitFor();
   await catalogHistoryCard.getByRole('button',{name:'Movement details Main medicine 5',exact:true}).click();await page.getByRole('dialog',{name:'Stock movement',exact:true}).waitFor();await page.getByRole('button',{name:'Close movement details'}).click();
   await page.setViewportSize({width:390,height:844});assert.ok(await catalog.locator('.tenant-history-grid').evaluate(node=>node.scrollWidth<=node.clientWidth));await page.setViewportSize(medicineViewport);
   const catalogDirection=catalog.getByRole('group',{name:'Quick movement direction'});await catalogDirection.getByRole('button',{name:'Out',exact:true}).click();await catalog.getByText('No matching records in this branch.',{exact:true}).waitFor();
   await catalogDirection.getByRole('button',{name:'All',exact:true}).click();await catalogHistoryCard.getByText('+5 Pcs',{exact:true}).waitFor();
   await historyView.getByRole('button',{name:'List mode'}).click();await catalog.getByRole('cell',{name:'+5 Pcs',exact:true}).waitFor();
   await catalog.getByRole('tab',{name:'Medicine catalog',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
   const catalogFooter=catalog.locator('.tenant-catalog-footer');
   if(bulkMode){await catalogFooter.getByRole('group',{name:'Catalog tools'}).waitFor();assert.equal(await catalogFooter.getByRole('group',{name:'Catalog tools'}).getByRole('button',{name:'New purchase',exact:true}).count(),1);}
   assert.equal(await catalogFooter.getByRole('navigation',{name:'Results pages'}).count(),1);
   await page.setViewportSize({width:390,height:844});
   assert.equal(await catalogFooter.locator('.tenant-catalog-related-actions').evaluate(node=>getComputedStyle(node).display),'grid');
   assert.ok(await catalogFooter.evaluate(node=>node.scrollWidth<=node.clientWidth));
   await catalogFooter.screenshot({path:path.resolve('../outputs/tenant-catalog-footer-mobile.png')});
   await page.setViewportSize(medicineViewport);
   if(bulkMode){
    supplierRow={id:referenceId,tenantId:'a',name:'Purchase supplier',address:'Dhaka',phone:'00123'};
    for(const desired of ['pending','completed']){
     await catalog.getByRole('button',{name:'New purchase',exact:true}).click();const purchase=page.getByRole('dialog',{name:'New purchase',exact:true});
     assert.deepEqual(await purchase.evaluate(node=>{const {x,y,width,height}=node.getBoundingClientRect();return [x,y,width,height];}),[0,0,page.viewportSize().width,page.viewportSize().height]);

     if(desired==='pending'){
      await purchase.getByRole('button',{name:'Add supplier',exact:true}).click();const quick=page.getByRole('dialog',{name:'Add supplier',exact:true});
      await quick.getByLabel('Supplier name *',{exact:true}).fill('Quick supplier');await quick.getByLabel('Phone *',{exact:true}).fill('01234567890');await quick.getByLabel('Address *',{exact:true}).fill('Dhaka');
      await quick.getByRole('button',{name:'Save supplier',exact:true}).click();await quick.getByRole('button',{name:'Retry same save',exact:true}).waitFor();assert.equal(supplierCreates,1);
      await quick.getByRole('button',{name:'Retry same save',exact:true}).click();await quick.waitFor({state:'hidden'});
      assert.ok((await purchase.getByRole('button',{name:'Purchase supplier',exact:true}).textContent()).includes('Quick supplier'));
     }else{await purchase.getByRole('button',{name:'Purchase supplier',exact:true}).click();await page.getByRole('option',{name:'Quick supplier',exact:true}).click();}
     await purchase.locator('select').selectOption(desired);await purchase.getByRole('button',{name:'Continue to medicines',exact:true}).click();await purchase.getByText('Medicine selection and delivery batches',{exact:true}).waitFor();
     await purchase.getByRole('button',{name:'Purchase medicine 1',exact:true}).click();await page.getByRole('option',{name:'Main medicine',exact:true}).click();
     await page.waitForFunction(()=>document.querySelector('.tenant-purchase-editor input[aria-label="Unit cost 1"]')?.value==='10.00');assert.equal(await purchase.locator('.tenant-purchase-selected-lines [data-selected="true"]').count(),1);
     assert.equal(await purchase.getByLabel('Unit 1',{exact:true}).inputValue(),'Pcs');assert.equal(await purchase.getByLabel('Sale price 1',{exact:true}).inputValue(),'15.00');assert.equal(await purchase.getByLabel('MRP 1',{exact:true}).inputValue(),'20.00');assert.equal(await purchase.getByLabel('Batch number 1',{exact:true}).inputValue(),'');assert.equal(await purchase.getByLabel('Expiry date 1',{exact:true}).inputValue(),'');
     assert.equal(await purchase.getByLabel('Expiry date 1',{exact:true}).evaluate(node=>node.required),true);await purchase.getByText('Expiry is required to track each stock batch. Use the date printed on the package.',{exact:true}).waitFor();assert.equal(await purchase.locator('.tenant-purchase-field-groups>section').count(),2);
     await purchase.getByLabel('Batch number 1',{exact:true}).fill('STALE-BATCH');await purchase.getByLabel('Expiry date 1',{exact:true}).fill('2031-01-01');await purchase.getByLabel('Quantity 1',{exact:true}).fill('9');await purchase.getByLabel('Line discount 1',{exact:true}).fill('1');
     assert.equal(await purchase.getByLabel('Line total 1',{exact:true}).textContent(),'BDT 89.00');
     await purchase.getByRole('button',{name:'Purchase medicine 1',exact:true}).click();await page.getByRole('option',{name:'None',exact:true}).click();
     assert.equal(await purchase.getByLabel('Batch number 1',{exact:true}).inputValue(),'');assert.equal(await purchase.getByLabel('Expiry date 1',{exact:true}).inputValue(),'');assert.equal(await purchase.getByLabel('Quantity 1',{exact:true}).inputValue(),'1');assert.equal(await purchase.getByLabel('Line discount 1',{exact:true}).inputValue(),'0');assert.equal(await purchase.getByLabel('Line total 1',{exact:true}).textContent(),'—');
     await purchase.getByRole('button',{name:'Purchase medicine 1',exact:true}).click();await page.getByRole('option',{name:'Main medicine',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.tenant-purchase-editor input[aria-label="Unit cost 1"]')?.value==='10.00');
     await purchase.getByLabel('Batch number 1',{exact:true}).fill(`ENTRY-${desired}`);await purchase.getByLabel('Expiry date 1',{exact:true}).fill('2030-01-01');await purchase.getByLabel('Quantity 1',{exact:true}).fill('2');await purchase.getByLabel('Unit cost 1',{exact:true}).fill('10');await purchase.getByLabel('Sale price 1',{exact:true}).fill('12');await purchase.getByLabel('MRP 1',{exact:true}).fill('15');await purchase.getByLabel('Line discount 1',{exact:true}).fill('1');await purchase.getByLabel('Purchase discount',{exact:true}).fill('2');
     assert.equal(await purchase.getByLabel('Line total 1',{exact:true}).textContent(),'BDT 19.00');
     if(desired==='pending'){await page.setViewportSize({width:390,height:844});assert.ok(await purchase.evaluate(node=>node.scrollWidth<=node.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-purchase-entry-mobile.png')});await page.setViewportSize({width:1280,height:900});}
     await purchase.getByRole('button',{name:'Review purchase',exact:true}).click();const review=page.getByRole('dialog',{name:'Review purchase',exact:true});await review.getByText('Net payable: BDT 17.00',{exact:true}).waitFor();await review.getByRole('region',{name:'Purchase review summary'}).waitFor();assert.equal(await review.getByLabel('Quantity 1',{exact:true}).count(),0);await review.getByText('Delivery items',{exact:true}).waitFor();
     if(desired==='completed'){await page.setViewportSize({width:390,height:844});assert.ok(await review.evaluate(node=>{
      const summary=node.querySelector('.tenant-purchase-review-screen'),footer=node.querySelector('form > footer');
      return !!summary&&summary.getBoundingClientRect().bottom<=footer.getBoundingClientRect().top&&node.scrollWidth<=node.clientWidth;
     }));const confirm=await review.getByRole('button',{name:'Confirm purchase',exact:true}).boundingBox();assert.ok(confirm&&confirm.y>=0&&confirm.y+confirm.height<=844);await page.screenshot({path:path.resolve('../outputs/tenant-purchase-review-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1280,height:900});}
     await review.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await review.getByRole('button',{name:'Retry same save',exact:true}).waitFor();await review.getByRole('button',{name:'Retry same save',exact:true}).click();await catalog.getByText(`Purchase saved: PUR-${desired==='pending'?1:2}`,{exact:true}).waitFor();assert.equal(purchaseReceived,desired==='pending'?0:2);
    }
    assert.equal(purchaseCreates,2);const purchaseAttempts=upstream.filter(call=>call.path==='/api/v1/pharmacy/purchases');assert.equal(purchaseAttempts.length,4);for(let index=0;index<4;index+=2){assert.equal(purchaseAttempts[index].key,purchaseAttempts[index+1].key);assert.deepEqual(purchaseAttempts[index].body,purchaseAttempts[index+1].body);assert.equal(purchaseAttempts[index].body.branchId,a1);assert.deepEqual(purchaseAttempts[index].body.payments,[]);}supplierRow={id:referenceId,tenantId:'a',name:'Purchase supplier',address:'Dhaka',phone:'00123'};
    const rejection={...purchaseRecords.get(freshMedicineId),id:referenceId,poNumber:'PUR-REJECT',purchaseItems:purchaseRecords.get(freshMedicineId).purchaseItems.map(item=>({...item,purchaseId:referenceId}))};purchaseRecords.set(referenceId,rejection);
    await catalog.getByRole('button',{name:'Branch purchases',exact:true}).click();const purchases=page.getByRole('dialog',{name:'Branch purchases',exact:true});await purchases.getByRole('button',{name:'PUR-1',exact:true}).waitFor();
    await page.setViewportSize({width:390,height:844});assert.ok(await purchases.locator('.tenant-purchase-list-table').evaluate(node=>node.scrollWidth<=node.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-purchase-list-mobile.png')});await page.setViewportSize({width:1280,height:900});
    await purchases.getByRole('button',{name:'Next',exact:true}).click();await purchases.getByRole('button',{name:'PUR-OLDER',exact:true}).waitFor();await purchases.getByRole('button',{name:'Previous',exact:true}).click();await purchases.getByRole('button',{name:'PUR-1',exact:true}).waitFor();
    await purchases.getByRole('button',{name:'Filters',exact:true}).click();const purchaseFilters=page.getByRole('dialog',{name:'Purchase filters',exact:true});await purchaseFilters.getByLabel('Purchase status filter',{exact:true}).locator('select').count().then(async count=>{if(count)await purchaseFilters.getByLabel('Purchase status filter',{exact:true}).locator('select').selectOption('pending');else await purchaseFilters.locator('select').first().selectOption('pending');});await purchaseFilters.getByLabel('From date',{exact:true}).fill('2026-11-01');await purchaseFilters.getByLabel('To date',{exact:true}).fill('2026-11-30');await purchaseFilters.getByRole('button',{name:'Apply filters',exact:true}).click();await purchases.getByRole('button',{name:'PUR-1',exact:true}).waitFor();assert.ok(upstream.some(call=>call.path==='/api/v1/pharmacy/purchases'&&call.query.branchId===a1&&call.query.status==='pending'&&call.query.startDate==='2026-11-01'&&call.query.endDate==='2026-11-30'));
    await purchases.getByRole('button',{name:'PUR-1',exact:true}).click();await purchases.getByRole('button',{name:'Complete purchase',exact:true}).waitFor();await purchases.getByRole('button',{name:'Complete purchase',exact:true}).click();await purchases.getByRole('button',{name:'Confirm status change',exact:true}).click();await purchases.getByRole('button',{name:'Retry same save',exact:true}).waitFor();assert.equal(statusWrites,1);await purchases.getByRole('button',{name:'Retry same save',exact:true}).click();await purchases.getByText('Purchase status updated.',{exact:true}).waitFor();assert.equal(statusWrites,1);assert.equal(purchaseReceived,4);assert.equal(await purchases.getByRole('button',{name:'Complete purchase',exact:true}).count(),0);
    await page.getByRole('button',{name:'Close purchase details',exact:true}).click();
    await purchases.getByRole('button',{name:'PUR-REJECT',exact:true}).click();await purchases.getByRole('button',{name:'Reject purchase',exact:true}).click();await purchases.getByRole('button',{name:'Confirm status change',exact:true}).click();await purchases.getByRole('button',{name:'Retry same save',exact:true}).waitFor();await purchases.getByRole('button',{name:'Retry same save',exact:true}).click();await purchases.getByText('No matching records in this branch.',{exact:true}).waitFor();assert.equal(statusWrites,2);assert.equal(purchaseReceived,4);
    await page.getByRole('button',{name:'Close purchase details',exact:true}).click();
    await purchases.getByRole('button',{name:/^Filters/}).click();await page.getByRole('dialog',{name:'Purchase filters',exact:true}).getByRole('button',{name:'Clear filters',exact:true}).click();await purchases.getByRole('button',{name:'PUR-1',exact:true}).waitFor();foreignPurchases=true;await purchases.getByRole('button',{name:'Reload list',exact:true}).click();await purchases.getByRole('alert').getByText('Purchase list could not be verified.').waitFor();assert.equal(await purchases.getByRole('button',{name:'PUR-1',exact:true}).count(),0);foreignPurchases=false;denyPurchases=true;await purchases.getByRole('button',{name:'Reload list',exact:true}).click();await purchases.getByRole('alert').getByText('Purchase access denied').waitFor();denyPurchases=false;await purchases.getByRole('button',{name:'Reload list',exact:true}).click();await purchases.getByRole('button',{name:'PUR-1',exact:true}).waitFor();await purchases.getByRole('button',{name:'PUR-1',exact:true}).click();await purchases.getByText('Purchase supplier',{exact:false}).waitFor();await page.setViewportSize({width:390,height:844});await page.locator('dialog.tenant-purchase-detail-dialog').evaluate(node=>node.scrollTop=node.scrollHeight);await page.screenshot({path:path.resolve('../outputs/tenant-purchase-details-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1280,height:900});
    await page.getByRole('button',{name:'Close purchase details',exact:true}).click();await purchases.getByRole('button',{name:'Close purchases',exact:true}).click();
    supplierRow=null;await catalog.getByRole('button',{name:'Shop suppliers',exact:true}).click();const suppliers=page.getByRole('dialog',{name:'Shop suppliers',exact:true});await suppliers.getByText('No matching options',{exact:true}).waitFor();await suppliers.getByRole('button',{name:'Add supplier',exact:true}).click();await suppliers.getByLabel('Supplier name *',{exact:true}).fill('Test supplier');await suppliers.getByLabel('Phone *',{exact:true}).fill('00123');await suppliers.getByLabel('Address *',{exact:true}).fill('Dhaka');await suppliers.getByRole('button',{name:'Save supplier',exact:true}).click();await suppliers.getByRole('button',{name:'Retry same save',exact:true}).waitFor();assert.equal(supplierCreates,2);await suppliers.getByRole('button',{name:'Retry same save',exact:true}).click();await suppliers.getByRole('cell',{name:'Test supplier',exact:true}).waitFor();assert.equal(supplierCreates,2);await suppliers.getByRole('button',{name:'Edit supplier',exact:true}).click();await suppliers.getByLabel('Supplier name *',{exact:true}).fill('Edited supplier');await suppliers.getByRole('button',{name:'Save supplier',exact:true}).click();await suppliers.getByRole('cell',{name:'Edited supplier',exact:true}).waitFor();await page.setViewportSize({width:390,height:844});await suppliers.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-suppliers-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1280,height:900});await suppliers.getByRole('button',{name:'Delete supplier',exact:true}).click();await suppliers.getByRole('button',{name:'Delete supplier',exact:true}).first().click();await suppliers.getByRole('alert').getByText('Suppliers linked to purchases cannot be deleted.').waitFor();await suppliers.getByRole('button',{name:'Delete supplier',exact:true}).first().click();await suppliers.getByText('No matching options',{exact:true}).waitFor();await suppliers.getByRole('button',{name:'Close suppliers',exact:true}).click();
    await catalog.getByRole('button',{name:'Catalog master data',exact:true}).click();const manager=page.getByRole('dialog',{name:'Catalog master data',exact:true});await manager.getByRole('cell',{name:'Own reference',exact:true}).waitFor();await manager.getByRole('button',{name:'Add master',exact:true}).click();await manager.getByLabel('Name *',{exact:true}).fill('New category');await manager.getByLabel('Bangla name',{exact:true}).fill('নতুন ক্যাটাগরি');await manager.getByRole('button',{name:'Save master',exact:true}).click();await manager.getByRole('cell',{name:'New category',exact:true}).waitFor();await manager.getByRole('button',{name:'Edit master',exact:true}).click();await manager.getByLabel('Name *',{exact:true}).fill('Edited category');await manager.getByRole('button',{name:'Save master',exact:true}).click();await manager.getByRole('cell',{name:'Edited category',exact:true}).waitFor();await manager.getByRole('button',{name:'Delete master',exact:true}).click();await manager.getByRole('button',{name:'Delete master',exact:true}).first().click();await manager.getByRole('alert').getByText('Linked medicines prevent deletion').waitFor();await manager.getByRole('button',{name:'Delete master',exact:true}).first().click();await manager.getByRole('cell',{name:'Own reference',exact:true}).waitFor();for(const label of ['Generic','Group','Manufacturer','Medicine unit']){await manager.getByRole('button',{name:label,exact:true}).click();await manager.getByRole('cell',{name:'Own reference',exact:true}).waitFor();assert.equal(await manager.getByRole('button',{name:'Add master',exact:true}).count(),0);}await manager.getByRole('button',{name:'Close master data',exact:true}).click();
    await catalog.getByRole('button',{name:'Import medicines',exact:true}).click();let modal=page.getByRole('dialog',{name:'Import medicines',exact:true});
    await modal.getByLabel('Choose CSV or XLSX',{exact:true}).setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('name,tenantId\nBad,b')});await modal.getByRole('alert').waitFor();assert.equal(bulkImports,0);
    await modal.getByLabel('Choose CSV or XLSX',{exact:true}).setInputFiles({name:'valid.csv',mimeType:'text/csv',buffer:Buffer.from('name,barcode,salePrice\nImported test,00123,12.50')});await modal.getByText('1 medicines ready for review').waitFor();await modal.getByText('Review all imported fields',{exact:true}).click();await modal.locator('.tenant-import-details').getByText('12.5',{exact:true}).waitFor();await modal.getByText('Review all imported fields',{exact:true}).click();
    await modal.getByLabel('Choose CSV or XLSX',{exact:true}).setInputFiles({name:'preview.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from('fixture xlsx bytes')});await modal.getByText('Preview XLSX',{exact:true}).waitFor();
    await modal.getByRole('button',{name:'Import Category',exact:true}).click();await page.getByRole('option',{name:'Own reference',exact:true}).click();assert.ok(upstream.some(call=>call.path.endsWith('/categories')&&call.tenant==='a'));
    await modal.getByText('Map individual medicine rows',{exact:true}).click();await modal.getByRole('button',{name:'Manufacturer 1',exact:true}).click();await page.getByRole('option',{name:'Own reference',exact:true}).click();await modal.getByText('Map individual medicine rows',{exact:true}).click();
    await modal.getByText('Map individual medicine rows',{exact:true}).click();const nameInput=modal.getByLabel('Category 1 Master name',{exact:true});await nameInput.fill('Missing');await nameInput.locator('..').getByRole('button',{name:'Match name',exact:true}).click();await modal.getByText('No exact match. Select an existing master.',{exact:true}).waitFor();await modal.getByRole('button',{name:'Confirm import',exact:true}).click();await modal.getByRole('alert').getByText('Resolve master matches before importing.').waitFor();assert.equal(bulkImports,0);await nameInput.fill('Own reference');await nameInput.locator('..').getByRole('button',{name:'Match name',exact:true}).click();await modal.getByText('Exact match found. Review before confirming import.',{exact:true}).waitFor();await modal.getByText('Map individual medicine rows',{exact:true}).click();
    await page.setViewportSize({width:390,height:844});await modal.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-import-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await modal.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await modal.getByRole('button',{name:'Retry same save',exact:true}).waitFor();assert.equal(bulkImports,1);assert.equal(await modal.getByLabel('Choose CSV or XLSX',{exact:true}).isDisabled(),true);
    await modal.getByRole('button',{name:'Retry same save',exact:true}).click();await catalog.getByText('Import confirmed. Register opening stock separately to show medicines in this branch.').waitFor();assert.equal(bulkImports,1);
    const imports=upstream.filter(call=>call.path.endsWith('/medicines/import'));assert.equal(imports.length,2);assert.equal(imports[0].key,imports[1].key);assert.deepEqual(imports[0].body,imports[1].body);assert.equal(imports[0].body.rows[0].branchId,undefined);assert.equal(imports[0].body.rows[0].categoryId,referenceId);assert.equal(imports[0].body.rows[0].medicineManufacturerId,referenceId);
    await catalog.getByRole('button',{name:'Bulk price update',exact:true}).click();modal=page.getByRole('dialog',{name:'Bulk price update',exact:true});await modal.getByText('a-BATCH · 5 Pcs').waitFor();
    assert.equal(await modal.getByRole('checkbox').isChecked(),false);await modal.getByRole('checkbox').check();await modal.getByLabel('New unit cost Main medicine a-BATCH',{exact:true}).fill('12');priceConflict=true;
    await modal.getByRole('button',{name:'Confirm price updates',exact:true}).click();await modal.getByRole('alert').getByText('Prices changed. Reload the batch before updating.').waitFor();assert.equal(priceWrites,0);
    await modal.getByRole('button',{name:'Reload batch prices',exact:true}).click();await modal.getByText('Current: 11',{exact:true}).waitFor();assert.equal(await modal.getByRole('checkbox').isChecked(),false);
    await modal.getByRole('checkbox').check();await modal.getByLabel('New unit cost Main medicine a-BATCH',{exact:true}).fill('12');await modal.getByLabel('New MRP Main medicine a-BATCH',{exact:true}).fill('24');
    await modal.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-bulk-prices-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await modal.locator('form').last().evaluate(form=>{form.requestSubmit();form.requestSubmit();});await modal.getByRole('button',{name:'Retry same save',exact:true}).waitFor();assert.equal(priceWrites,1);await modal.getByRole('button',{name:'Retry same save',exact:true}).click();await catalog.getByText('Batch price updates confirmed.').waitFor();assert.equal(priceWrites,1);assert.equal(stockQuantityA,5);
    const prices=upstream.filter(call=>call.path.endsWith('/bulk-price-update'));assert.equal(prices.at(-1).key,prices.at(-2).key);assert.deepEqual(prices.at(-1).body,prices.at(-2).body);assert.equal(prices.at(-1).body[0].expectedUnitPrice,11);
    await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await catalog.getByRole('button',{name:'Bulk price update',exact:true}).click();modal=page.getByRole('dialog',{name:'Bulk price update',exact:true});await modal.getByRole('checkbox').waitFor();await modal.getByRole('checkbox').check();await modal.getByLabel('Search batches',{exact:true}).fill('Main');await modal.getByRole('button',{name:'Search',exact:true}).click();await modal.getByRole('checkbox').waitFor();assert.equal(await modal.getByRole('checkbox').isChecked(),false);assert.ok(upstream.some(call=>call.path.endsWith('/stocks')&&call.query.search==='Main'&&call.query.branchId===a1));await modal.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-bulk-prices-mobile-dark.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await modal.getByRole('button',{name:'Close bulk form'}).click();await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to light mode'}).click();await page.keyboard.press('Escape');
    const count=upstream.length;assert.equal((await context.request.post(base+'/api/backend/tenant-workspace/a/pharmacy/medicines/import',{headers:{Origin:base,'Idempotency-Key':'forged-import-123456'},data:{rows:[{name:'Bad',tenantId:'b'}]}})).status(),422);assert.equal(upstream.length,count);
    await page.setViewportSize({width:1280,height:900});
    await catalog.getByRole('button',{name:'Branch purchases',exact:true}).click();const settlement=page.getByRole('dialog',{name:'Branch purchases',exact:true});await settlement.getByRole('button',{name:'PUR-1',exact:true}).click();foreignPaymentAccounts=true;await settlement.getByRole('button',{name:'Pay supplier',exact:true}).click();let payment=settlement.getByRole('region',{name:'Pay supplier',exact:true});await payment.getByRole('alert').getByText('Payment accounts could not be verified.').waitFor();foreignPaymentAccounts=false;await payment.getByRole('button',{name:'Reload purchase and accounts',exact:true}).click();await payment.getByLabel('Supplier payment account',{exact:true}).selectOption(cashAccountId);await payment.getByRole('button',{name:'Pay full supplier due',exact:true}).click();await payment.getByRole('button',{name:'Confirm supplier payment',exact:true}).click();await payment.getByRole('alert').getByText('Exactly one open cash register is required',{exact:true}).waitFor();assert.equal(paymentWrites,0);
    await payment.getByRole('button',{name:'Reload purchase and accounts',exact:true}).click();await payment.getByLabel('Supplier payment method',{exact:true}).selectOption('card');await payment.getByLabel('Supplier payment account',{exact:true}).selectOption(bankAccountId);await payment.getByLabel('Supplier payment amount',{exact:true}).fill('100');await payment.getByRole('button',{name:'Confirm supplier payment',exact:true}).click();await payment.getByRole('alert').getByText('Payment must be positive and cannot exceed outstanding due.',{exact:true}).waitFor();assert.equal(paymentWrites,0);await payment.getByLabel('Supplier payment amount',{exact:true}).fill('5');await payment.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await payment.getByRole('button',{name:'Retry same save',exact:true}).waitFor();assert.equal(paymentWrites,1);await payment.getByRole('button',{name:'Retry same save',exact:true}).click();await page.locator('.tenant-purchase-detail-dialog .tenant-purchase-summary-grid').getByText('BDT 12.00',{exact:true}).waitFor();assert.equal(paymentWrites,1);await settlement.getByText('PAY-FIX-1',{exact:true}).waitFor();
    cashRegisterOpen=true;await settlement.getByRole('button',{name:'Pay supplier',exact:true}).click();payment=settlement.getByRole('region',{name:'Pay supplier',exact:true});await payment.getByLabel('Supplier payment account',{exact:true}).selectOption(cashAccountId);await payment.getByRole('button',{name:'Pay full supplier due',exact:true}).click();await page.setViewportSize({width:390,height:844});await page.locator('dialog.tenant-purchase-detail-dialog').evaluate(node=>node.scrollTop=node.scrollHeight);await page.screenshot({path:path.resolve('../outputs/tenant-supplier-payment-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await payment.getByRole('button',{name:'Confirm supplier payment',exact:true}).click();await payment.getByRole('button',{name:'Retry same save',exact:true}).waitFor();await payment.getByRole('button',{name:'Retry same save',exact:true}).click();await page.locator('.tenant-purchase-detail-dialog .tenant-purchase-summary-grid').getByText('BDT 0.00',{exact:true}).waitFor();assert.equal(paymentWrites,2);assert.equal(paymentOut,17);assert.equal(await settlement.getByRole('button',{name:'Pay supplier',exact:true}).count(),0);await settlement.getByText('PAY-FIX-2',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Close purchase details',exact:true}).click();await settlement.getByRole('button',{name:'Close purchases',exact:true}).click();await page.setViewportSize({width:1280,height:900});
    const paymentAttempts=upstream.filter(call=>call.path.endsWith('/payments'));assert.equal(paymentAttempts.length,5);assert.equal(paymentAttempts[1].key,paymentAttempts[2].key);assert.deepEqual(paymentAttempts[1].body,paymentAttempts[2].body);assert.equal(paymentAttempts[3].key,paymentAttempts[4].key);assert.ok(upstream.some(call=>call.path==='/api/v1/finance/accounts/payment-options'&&call.query.branchId===a1&&call.query.type==='bank'));
    console.log('PASS supplier payment: owned accounts, cash-register rejection, overpayment blocked, partial bank and full cash, lost-response replay, once-only money out, payment history and mobile.');
    async function createReturn(scope,allowance){const returns=scope.getByRole('region',{name:'Purchase returns',exact:true});await returns.getByRole('button',{name:'Create purchase return',exact:true}).click();await returns.getByText(`Returnable quantity: ${allowance} Pcs`,{exact:true}).waitFor();const quantity=returns.getByRole('textbox',{name:/Return quantity Main medicine/});await quantity.fill(String(allowance+1));await returns.getByLabel('Return reason *',{exact:true}).fill('Damaged medicine');await returns.getByRole('button',{name:'Save pending return',exact:true}).click();await returns.getByRole('alert').getByText('Return quantity exceeds the current return allowance.',{exact:true}).waitFor();await quantity.fill('1');await returns.locator('form.tenant-supplier-payment').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await returns.getByRole('button',{name:'Retry same save',exact:true}).waitFor();await returns.getByRole('button',{name:'Retry same save',exact:true}).click();await returns.getByRole('button',{name:'Approve purchase return',exact:true}).waitFor();return returns;}
    async function finalizeReturn(returns,approve){await returns.getByRole('button',{name:approve?'Approve purchase return':'Reject purchase return',exact:true}).click();await returns.getByRole('button',{name:'Confirm return status',exact:true}).click();await returns.getByRole('button',{name:'Retry same save',exact:true}).waitFor();await returns.getByRole('button',{name:'Retry same save',exact:true}).click();await returns.getByText('Return saved.',{exact:true}).waitFor();await returns.getByRole('button',{name:'Create purchase return',exact:true}).waitFor({state:'visible'});}
    await catalog.getByRole('button',{name:'Branch purchases',exact:true}).click();const returnsManager=page.getByRole('dialog',{name:'Branch purchases',exact:true});await returnsManager.getByRole('button',{name:'PUR-2',exact:true}).click();let returnSection=await createReturn(returnsManager,2);await finalizeReturn(returnSection,true);await returnSection.getByText('Due reduction: BDT 8.50',{exact:true}).waitFor();assert.equal(purchaseRecords.get(stockIdA).dueAmount,8.5);assert.equal(await returnSection.getByRole('button',{name:'Receive supplier refund',exact:true}).count(),0);assert.equal(returnMoved,1);
    returnSection=await createReturn(returnsManager,1);await finalizeReturn(returnSection,false);assert.equal(returnMoved,1);await returnSection.getByRole('button',{name:'Create purchase return',exact:true}).click();await returnSection.getByText('Returnable quantity: 1 Pcs',{exact:true}).waitFor();await returnSection.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Close purchase details',exact:true}).click();await returnsManager.getByRole('button',{name:'Close purchases',exact:true}).click();
    await catalog.getByRole('button',{name:'Branch purchases',exact:true}).click();await returnsManager.getByRole('button',{name:'PUR-1',exact:true}).click();returnSection=await createReturn(returnsManager,2);await finalizeReturn(returnSection,true);await returnSection.getByText('Refundable credit: BDT 8.50',{exact:true}).waitFor();assert.equal(returnMoved,2);await returnSection.getByRole('button',{name:'Receive supplier refund',exact:true}).click();let refund=returnSection.getByRole('region',{name:'Receive supplier refund',exact:true});await refund.getByLabel('Supplier refund method',{exact:true}).selectOption('card');await refund.getByLabel('Supplier refund account',{exact:true}).selectOption(bankAccountId);await refund.getByLabel('Supplier refund amount',{exact:true}).fill('9');await refund.getByRole('button',{name:'Confirm supplier refund',exact:true}).click();await refund.getByRole('alert').getByText('Refund cannot exceed the remaining supplier credit.',{exact:true}).waitFor();assert.equal(refundWrites,0);await refund.getByLabel('Supplier refund amount',{exact:true}).fill('2');await refund.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await refund.getByRole('button',{name:'Retry same save',exact:true}).waitFor();await refund.getByRole('button',{name:'Retry same save',exact:true}).click();await returnSection.getByText('Refundable credit: BDT 6.50',{exact:true}).waitFor();assert.equal(refundWrites,1);await returnSection.getByText('REF-FIX-1',{exact:true}).waitFor();
    await returnSection.getByRole('button',{name:'Receive supplier refund',exact:true}).click();refund=returnSection.getByRole('region',{name:'Receive supplier refund',exact:true});await refund.getByLabel('Supplier refund account',{exact:true}).selectOption(cashAccountId);await refund.getByRole('button',{name:'Receive full supplier credit',exact:true}).click();await page.setViewportSize({width:390,height:844});await page.locator('dialog.tenant-purchase-detail-dialog').evaluate(node=>node.scrollTop=node.scrollHeight);await page.screenshot({path:path.resolve('../outputs/tenant-supplier-refund-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await refund.getByRole('button',{name:'Confirm supplier refund',exact:true}).click();await refund.getByRole('button',{name:'Retry same save',exact:true}).waitFor();await refund.getByRole('button',{name:'Retry same save',exact:true}).click();await returnSection.getByText('Refundable credit: BDT 0.00',{exact:true}).waitFor();assert.equal(refundWrites,2);assert.equal(refundIn,8.5);assert.equal(purchaseRecords.get(freshMedicineId).dueAmount,0);assert.equal(purchaseRecords.get(freshMedicineId).paidAmount,17);assert.equal(await returnSection.getByRole('button',{name:'Receive supplier refund',exact:true}).count(),0);await returnSection.getByText('REF-FIX-2',{exact:true}).waitFor();await page.setViewportSize({width:1280,height:900});
    await returnSection.getByRole('button',{name:'Return filters',exact:true}).click();let returnFilters=page.getByRole('dialog',{name:'Return filters',exact:true,includeHidden:true});await page.locator('dialog.tenant-purchase-detail-dialog').getByRole('heading',{name:'PUR-1',exact:true}).click();await returnFilters.waitFor({state:'detached'});await returnSection.getByRole('button',{name:'Return filters',exact:true}).click();returnFilters=page.getByRole('dialog',{name:'Return filters',exact:true});await returnFilters.getByLabel('Return status filter',{exact:true}).selectOption('completed');await returnFilters.getByLabel('Purchase PO number',{exact:true}).fill('PUR-1');await returnFilters.getByLabel('From date',{exact:true}).fill('2026-11-01');await returnFilters.getByLabel('To date',{exact:true}).fill('2026-11-30');await returnFilters.getByLabel('Minimum amount',{exact:true}).fill('1');await returnFilters.getByLabel('Maximum amount',{exact:true}).fill('20');await returnFilters.getByRole('button',{name:'Apply return filters',exact:true}).click();await returnSection.getByRole('button',{name:'#00000003',exact:true}).waitFor();assert.ok(upstream.some(call=>call.path==='/api/v1/pharmacy/purchase-returns'&&call.query.branchId===a1&&call.query.purchaseId===freshMedicineId&&call.query.status==='completed'&&call.query.poNumber==='PUR-1'&&call.query.minAmount==='1'&&call.query.maxAmount==='20'&&call.query.startDate==='2026-11-01'));
    foreignReturns=true;await returnSection.getByRole('button',{name:'Reload returns',exact:true}).click();await returnSection.getByRole('alert').getByText('Return list could not be verified.',{exact:true}).waitFor();assert.equal(await returnSection.getByRole('button',{name:'#00000003',exact:true}).count(),0);foreignReturns=false;await returnSection.getByRole('button',{name:'Reload returns',exact:true}).click();await returnSection.getByRole('button',{name:'#00000003',exact:true}).click();await returnSection.getByText('Refundable credit: BDT 0.00',{exact:true}).waitFor();await page.getByRole('button',{name:'Close purchase details',exact:true}).click();await returnsManager.getByRole('button',{name:'Close purchases',exact:true}).click();assert.equal(returnCreates,3);assert.equal(returnStatusWrites,3);console.log('PASS purchase returns/refunds: Decimal quantities, allowance cap, reservation release, due-first reduction, paid credit, partial/full incoming refund, replay, stock/money once and foreign response rejection.');
    console.log('PASS import + bulk prices: preview, bad CSV, real proxy guards, immutable unknown retry, double submit, stale conflict/reload, owned source scope, quantity unchanged, mobile.');
   }
   if(formMode){
    await catalog.getByRole('button',{name:'Filters',exact:true}).click();
    const medicineFilters=page.getByRole('dialog',{name:'Medicine filters'});
    assert.deepEqual(await medicineFilters.evaluate(node=>{const body=node.querySelector('.tenant-filter-body'),form=body.querySelector('form');return [node.scrollHeight>node.clientHeight+1,body.scrollHeight>body.clientHeight+1,getComputedStyle(form).overflowY];}),[false,false,'auto'],'only medicine filter form may scroll');
    await medicineFilters.screenshot({path:path.resolve('../outputs/tenant-medicine-filters-single-scroll.png')});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await medicineFilters.evaluate(node=>node.scrollHeight<=node.clientHeight+1&&node.querySelector('.tenant-filter-body').scrollHeight<=node.querySelector('.tenant-filter-body').clientHeight+1),true,'mobile filter modal has only the inner scroll');
    assert.equal(await medicineFilters.evaluate(node=>getComputedStyle(node.querySelector('.tenant-filter-body form')).gridTemplateColumns.split(' ').length),1,'mobile medicine filters use a single column');
    await medicineFilters.screenshot({path:path.resolve('../outputs/tenant-medicine-filters-mobile-single-scroll.png')});
    await page.setViewportSize({width:1280,height:900});
    await page.getByRole('dialog',{name:'Medicine filters'}).getByRole('button',{name:'Category',exact:true}).click();
    await page.getByRole('combobox',{name:'Search Category',exact:true}).fill('server');await page.getByRole('combobox',{name:'Search Category',exact:true}).press('Enter');await page.getByRole('option',{name:'Server reference',exact:true}).click();
    await page.getByRole('button',{name:'Apply filters',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
    assert.ok(upstream.some(call=>call.query.categoryId===referenceId));assert.ok(upstream.some(call=>call.path.endsWith('/categories')&&call.query.search==='server'));
    await catalog.getByRole('button',{name:'Add medicine',exact:true}).click();const create=page.getByRole('dialog',{name:'Add medicine',exact:true});
    await create.getByLabel('Medicine name *',{exact:true}).fill('New medicine');await create.getByLabel('Sale price',{exact:true}).fill('-1');
    await create.getByRole('button',{name:'Save medicine',exact:true}).click();await create.getByRole('alert').getByText('Prices must be non-negative amounts with at most two decimals.').waitFor();assert.equal(creates,0);
    await create.getByLabel('Sale price',{exact:true}).fill('12.50');await create.getByRole('button',{name:'Category',exact:true}).click();
    assert.equal(await create.getByLabel('Medicine form status',{exact:true}).evaluate(node=>getComputedStyle(node).opacity),'0');
    await page.getByRole('combobox',{name:'Search Category',exact:true}).fill('server');await page.getByRole('combobox',{name:'Search Category',exact:true}).press('Enter');await page.getByRole('option',{name:'Server reference',exact:true}).click();
    await create.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-medicine-form-desktop.png'),fullPage:false});
    await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await create.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-medicine-form-mobile.png'),fullPage:false});
    await create.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});
    await create.getByRole('button',{name:'Retry save',exact:true}).waitFor();assert.equal(creates,1);assert.equal(await create.getByLabel('Medicine name *',{exact:true}).isDisabled(),true);
    await create.getByRole('button',{name:'Retry save',exact:true}).click();await catalog.getByText('Medicine saved. Register opening stock separately to show it in this branch.').waitFor();
    const attempts=upstream.filter(call=>call.method==='POST');assert.equal(attempts.length,2);assert.equal(attempts[0].key,attempts[1].key);assert.deepEqual(attempts[0].body,attempts[1].body);assert.equal(attempts[0].body.categoryId,referenceId);assert.equal(attempts[0].body.branchId,undefined);assert.equal(attempts[0].body.openingStock,undefined);
    await page.setViewportSize({width:1280,height:900});await catalog.getByRole('button',{name:/Main medicine/}).click();await page.getByRole('button',{name:'Edit medicine',exact:true}).click();const edit=page.getByRole('dialog',{name:'Edit medicine',exact:true});
    await edit.getByLabel('Medicine name *',{exact:true}).fill('Edited medicine');forceConflict=true;
    await edit.getByRole('button',{name:'Save medicine',exact:true}).click();await edit.getByRole('button',{name:'Reload medicine',exact:true}).waitFor();assert.equal(updates,0);
    await edit.getByRole('button',{name:'Reload medicine',exact:true}).click();await edit.getByLabel('Medicine name *',{exact:true}).fill('Edited medicine');await edit.getByLabel('Sale price',{exact:true}).fill('18.50');
    await edit.getByRole('button',{name:'Save medicine',exact:true}).click();await catalog.getByRole('button',{name:/Edited medicine/}).waitFor();assert.equal(updates,1);
    assert.equal(upstream.filter(call=>call.method==='PATCH').at(-1).body.expectedUpdatedAt,'2026-11-10T00:00:01.000Z');
    savedName='';await catalog.getByRole('button',{name:'Search',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
    const count=upstream.length,writeUrl=base+'/api/backend/tenant-workspace/a/pharmacy/medicines';
    assert.equal((await context.request.post(writeUrl,{headers:{Origin:'https://foreign.example','Idempotency-Key':'fixture-key-123456'},data:{name:'Blocked'}})).status(),403);
    assert.equal((await context.request.post(writeUrl,{headers:{Origin:base,'Idempotency-Key':'fixture-key-123456'},data:{name:'Blocked',openingStock:5}})).status(),422);
    assert.equal((await context.request.post(writeUrl,{headers:{Origin:base},data:{name:'Blocked'}})).status(),422);
    assert.equal(upstream.length,count);
    console.log('PASS medicine forms: own server-searched reference filters, native validation, duplicate-submit guard, uncertain create retry with identical key/body, explicit concurrent-edit conflict/reload, list refresh, scoped proxy write/CSRF/stock-field restrictions.');
   }
   if(stockMode){
    async function chooseFresh(){
     await catalog.getByRole('button',{name:'Opening stock',exact:true}).click();const opening=page.getByRole('dialog',{name:'Opening stock',exact:true});
     await opening.getByRole('button',{name:'Stock medicine',exact:true}).click();await page.getByRole('combobox',{name:'Search Stock medicine',exact:true}).fill('Fresh');await page.getByRole('option',{name:'Fresh medicine',exact:true}).click();
     await opening.getByLabel('Batch number *',{exact:true}).fill('OPEN-BATCH');await opening.getByLabel('Expiry date *',{exact:true}).fill('2030-01-01');return opening;
    }
    await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');
    const opening=await chooseFresh();await opening.getByLabel('Quantity *',{exact:true}).fill('1.5');await opening.getByRole('button',{name:'Save opening stock',exact:true}).click();await opening.getByRole('alert').getByText('Quantity must be a positive whole number.').waitFor();assert.equal(openingCreates,0);
    await opening.getByLabel('Quantity *',{exact:true}).fill('4');await opening.getByLabel('Rack',{exact:true}).fill('R2');await opening.getByLabel('Note',{exact:true}).fill('Initial inventory');
    assert.equal(await opening.locator('select[aria-label="Shop working branch"]').count(),0);await page.setViewportSize({width:390,height:844});await opening.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-stock-opening-mobile-dark.png'),fullPage:false});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1280,height:900});
    await opening.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await opening.getByRole('button',{name:'Retry stock save',exact:true}).waitFor();assert.equal(openingCreates,1);assert.equal(await opening.getByLabel('Quantity *',{exact:true}).isDisabled(),true);
    await opening.getByRole('button',{name:'Retry stock save',exact:true}).click();await catalog.getByText('Stock save confirmed.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to light mode'}).click();await page.keyboard.press('Escape');
    const openingCalls=upstream.filter(call=>call.path.endsWith('/stocks/opening')&&call.method==='POST');assert.equal(openingCalls.length,2);assert.equal(openingCalls[0].key,openingCalls[1].key);assert.deepEqual(openingCalls[0].body,openingCalls[1].body);assert.equal(openingCalls[0].body.branchId,a1);assert.equal(openingCalls[0].body.medicineId,freshMedicineId);assert.equal(openingCalls[0].body.expiryDate,'2030-01-01T00:00:00.000Z');
    assert.ok(upstream.some(call=>call.query.registeredOnly==='false'&&call.query.search==='Fresh'&&call.query.branchId===a1));
    const duplicate=await chooseFresh();await duplicate.getByRole('button',{name:'Save opening stock',exact:true}).click();await duplicate.getByRole('alert').getByText('Batch already exists').waitFor();assert.equal(openingCreates,1);await duplicate.getByRole('button',{name:'Cancel',exact:true}).click();
    await catalog.getByRole('tab',{name:'Inventory',exact:true}).click();await catalog.getByRole('cell',{name:'OPEN-BATCH',exact:true}).waitFor();
    await catalog.getByRole('button',{name:'Adjust stock Main medicine a-BATCH',exact:true}).click();const adjust=page.getByRole('dialog',{name:'Adjust stock',exact:true});
    await adjust.getByLabel('Adjustment reason *',{exact:true}).fill('Physical count correction');await adjust.getByLabel('Correction direction',{exact:true}).selectOption('decrease');await adjust.getByLabel('Quantity *',{exact:true}).fill('6');
    await adjust.getByRole('button',{name:'Save adjustment',exact:true}).click();await adjust.getByRole('alert').getByText('Adjustment would produce an invalid stock quantity.').waitFor();assert.equal(adjustmentWrites,0);
    await adjust.getByLabel('Quantity *',{exact:true}).fill('2');forceStockConflict=true;await adjust.getByRole('button',{name:'Save adjustment',exact:true}).click();await adjust.getByRole('button',{name:'Reload stock',exact:true}).waitFor();assert.equal(adjustmentWrites,0);
    await adjust.getByRole('button',{name:'Reload stock',exact:true}).click();await adjust.getByLabel('Adjustment reason *',{exact:true}).fill('Physical count correction');await adjust.getByLabel('Correction direction',{exact:true}).selectOption('decrease');await adjust.getByLabel('Quantity *',{exact:true}).fill('2');
    await page.setViewportSize({width:390,height:844});await adjust.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-stock-adjust-mobile.png'),fullPage:false});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1280,height:900});
    await adjust.getByRole('button',{name:'Save adjustment',exact:true}).click();await adjust.getByRole('button',{name:'Retry stock save',exact:true}).waitFor();assert.equal(adjustmentWrites,1);await adjust.getByRole('button',{name:'Retry stock save',exact:true}).click();
    await catalog.getByText('Stock save confirmed.',{exact:true}).waitFor();await catalog.getByRole('row').filter({hasText:'Main medicine'}).getByRole('cell',{name:'4 Pcs',exact:true}).waitFor();assert.equal(stockQuantityA,4);
    const adjustCalls=upstream.filter(call=>call.path.endsWith('/stocks/adjust')&&call.method==='POST');assert.equal(adjustCalls.length,3);assert.equal(adjustCalls[1].key,adjustCalls[2].key);assert.equal(adjustCalls[1].body.expectedQuantity,6);assert.equal(adjustCalls[1].body.note,'Physical count correction');
    const count=upstream.length,adjustUrl=base+'/api/backend/tenant-workspace/a/pharmacy/stocks/adjust';
    assert.equal((await context.request.post(adjustUrl,{headers:{Origin:base,'Idempotency-Key':'fixture-key-stock-123'},data:{stockId:stockIdA,quantity:1,type:'increase',note:'Reason'}})).status(),422);
    assert.equal((await context.request.post(adjustUrl,{headers:{Origin:'https://foreign.example','Idempotency-Key':'fixture-key-stock-123'},data:{stockId:stockIdA,quantity:1,type:'increase',expectedQuantity:4,note:'Reason'}})).status(),403);
    assert.equal((await context.request.post(base+'/api/backend/tenant-workspace/a/pharmacy/stocks/import',{headers:{Origin:base,'Idempotency-Key':'fixture-key-stock-123'},data:{stockId:stockIdA}})).status(),404);assert.equal(upstream.length,count);
    await catalog.getByRole('tab',{name:'Medicine catalog',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
    console.log('PASS stock forms: unregistered medicine picker, fixed branch, opening validation/retry/duplicate-batch rejection, fresh quantity adjustment, negative prevention, stale-stock conflict/reload, one movement on replay, real BFF body/CSRF/allowlist and mobile layout.');
   }
   if(transferMode){
    await catalog.getByRole('tab',{name:'Inventory',exact:true}).click();await catalog.getByRole('button',{name:'Transfer stock Main medicine a-BATCH',exact:true}).click();
    const transfer=page.getByRole('dialog',{name:'Branch transfer',exact:true});await transfer.getByLabel('Transfer reason *',{exact:true}).fill('Branch allocation');
    assert.equal(await transfer.getByRole('button',{name:'Confirm transfer',exact:true}).isDisabled(),true);
    await transfer.getByLabel('Search destination branches',{exact:true}).fill('Rear');await transfer.getByLabel('Destination branch',{exact:true}).selectOption(a2);
    assert.equal(await transfer.locator('select[aria-label="Destination branch"] option').filter({hasText:'Main counter'}).count(),0);assert.ok(upstream.some(call=>call.path.endsWith('/workspace/bootstrap')&&call.query.search==='Rear'));
    await transfer.getByLabel('Quantity *',{exact:true}).fill('6');await transfer.getByRole('button',{name:'Confirm transfer',exact:true}).click();await transfer.getByRole('alert').getByText('Transfer quantity exceeds the recorded source stock.').waitFor();assert.equal(transferWrites,0);
    await transfer.getByLabel('Quantity *',{exact:true}).fill('2');forceTransferConflict=true;await transfer.getByRole('button',{name:'Confirm transfer',exact:true}).click();await transfer.getByRole('button',{name:'Reload stock',exact:true}).waitFor();assert.equal(transferWrites,0);
    await transfer.getByRole('button',{name:'Reload stock',exact:true}).click();await transfer.getByLabel('Transfer reason *',{exact:true}).fill('Branch allocation');await transfer.getByLabel('Search destination branches',{exact:true}).fill('Rear');await transfer.getByLabel('Destination branch',{exact:true}).selectOption(a2);await transfer.getByLabel('Quantity *',{exact:true}).fill('2');
    await page.setViewportSize({width:390,height:844});await transfer.evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.resolve('../outputs/tenant-transfer-mobile.png'),fullPage:false});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1280,height:900});
    const conserved=stockQuantityA+targetQuantity;await transfer.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});await transfer.getByRole('button',{name:'Retry stock save',exact:true}).waitFor();assert.equal(transferWrites,1);assert.equal(stockQuantityA+targetQuantity,conserved);
    await transfer.getByRole('button',{name:'Retry stock save',exact:true}).click();await catalog.getByText('Transfer confirmed.',{exact:true}).waitFor();assert.equal(transferWrites,1);assert.equal(transferMovements.length,2);
    const calls=upstream.filter(call=>call.path.endsWith('/stocks/transfer'));assert.equal(calls.length,3);assert.equal(calls[1].key,calls[2].key);assert.deepEqual(calls[1].body,calls[2].body);assert.equal(calls[1].body.expectedQuantity,6);assert.equal(await page.evaluate(()=>sessionStorage.getItem('pharmacy.workspace-branch:u:a:member-a')),a1);
    await catalog.getByRole('button',{name:'View history Main medicine a-BATCH',exact:true}).click();await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();
    assert.ok(upstream.some(call=>call.path.endsWith('/stocks/history')&&call.query.stockId===stockIdA&&call.query.branchId===a1));
    const historyDirection=catalog.getByRole('group',{name:'Quick movement direction'});
    await historyDirection.getByRole('button',{name:'Out',exact:true}).click();await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();
    assert.ok(upstream.some(call=>call.path.endsWith('/stocks/history')&&call.query.type==='out'&&call.query.stockId===stockIdA));
    await historyDirection.getByRole('button',{name:'All',exact:true}).click();await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();
    await catalog.getByRole('group',{name:'History view'}).getByRole('button',{name:'Card mode'}).click();
    const historyCard=catalog.locator('.tenant-history-card');await historyCard.getByText('−2 Pcs',{exact:true}).waitFor();
    await historyCard.getByRole('button',{name:'Movement details Main medicine 2',exact:true}).click();await page.getByRole('dialog',{name:'Stock movement',exact:true}).waitFor();
    await page.getByRole('button',{name:'Close movement details'}).click();
    await page.setViewportSize({width:390,height:844});assert.ok(await catalog.locator('.tenant-history-grid').evaluate(node=>node.scrollWidth<=node.clientWidth));await page.screenshot({path:path.resolve('../outputs/tenant-history-card-view-mobile.png')});await page.setViewportSize({width:1280,height:900});
    await catalog.getByRole('group',{name:'History view'}).getByRole('button',{name:'List mode'}).click();await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();
    await catalog.getByRole('button',{name:'Next',exact:true}).click();await catalog.getByRole('cell',{name:'+1 Pcs',exact:true}).waitFor();
    await catalog.getByRole('button',{name:'Previous',exact:true}).click();await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();
    await catalog.getByRole('button',{name:'Filters',exact:true}).click();const filters=page.getByRole('dialog',{name:'Medicine filters'});
    await filters.getByLabel('Movement direction',{exact:true}).selectOption('out');await filters.getByLabel('Movement change type',{exact:true}).selectOption('transfer');await filters.getByLabel('From date',{exact:true}).fill('2026-11-10');await filters.getByLabel('To date',{exact:true}).fill('2026-11-10');await filters.getByRole('button',{name:'Apply filters',exact:true}).click();
    await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();assert.ok(upstream.some(call=>call.path.endsWith('/stocks/history')&&call.query.type==='out'&&call.query.stockChangeType==='transfer'&&call.query.startDate==='2026-11-10'&&call.query.endDate==='2026-11-10'));
    await catalog.getByRole('button',{name:'Movement details Main medicine 2',exact:true}).click();const movement=page.getByRole('dialog',{name:'Stock movement',exact:true});await movement.getByText('Rear counter',{exact:true}).waitFor();assert.ok(!(await movement.innerText()).includes('777'));await movement.getByRole('button',{name:'Close movement details'}).click();
    await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await page.setViewportSize({width:390,height:844});await catalog.scrollIntoViewIfNeeded();await page.screenshot({path:path.resolve('../outputs/tenant-history-mobile-dark.png'),fullPage:false});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:1280,height:900});await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to light mode'}).click();await page.keyboard.press('Escape');
    foreignHistory=true;await catalog.getByRole('button',{name:'Search',exact:true}).click();await catalog.getByRole('alert').getByText('Stock history could not be loaded. Please try again.').waitFor();assert.equal(await catalog.locator('tbody tr').count(),0);foreignHistory=false;await catalog.getByRole('button',{name:'Retry',exact:true}).click();await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();
    denyHistory=true;await catalog.getByRole('button',{name:'Search',exact:true}).click();await catalog.getByRole('alert').getByText('Stock history access denied').waitFor();assert.equal(await catalog.locator('tbody tr').count(),0);denyHistory=false;await catalog.getByRole('button',{name:'Retry',exact:true}).click();await catalog.getByRole('cell',{name:'−2 Pcs',exact:true}).waitFor();
    const count=upstream.length;assert.equal((await context.request.post(base+'/api/backend/tenant-workspace/a/pharmacy/stocks/history',{headers:{Origin:base,'Idempotency-Key':'history-test-key-1234'},data:{quantity:1}})).status(),404);assert.equal(upstream.length,count);
    await catalog.getByRole('tab',{name:'Medicine catalog',exact:true}).click();await catalog.getByRole('button',{name:/Main medicine/}).waitFor();
    console.log('PASS history/transfer: scoped server destination search, fresh source/conflict reload, conservation/paired movement, stable-key uncertain retry, current branch unchanged, batch history/pagination/date/direction filters/details, foreign/denied history rejection, no fabricated balance, mobile/dark.');
   }
   await catalog.getByRole('textbox',{name:'Search shop medicines'}).fill('slow');await catalog.getByRole('button',{name:'Search',exact:true}).click();
   for(let i=0;i<50&&!releaseCatalog;i++)await sleep(50);assert.ok(releaseCatalog);
  }
  await workspace.getByRole('button',{name:'Go to Settings',exact:true}).click();await workspace.getByRole('button',{name:'Change branch',exact:true}).click();
  await page.locator('.workspace-branch-dialog select').selectOption(a2);
  await page.waitForFunction(()=>document.querySelector('.workspace-current-branch strong')?.textContent==='Rear counter');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await go('Dashboard');
  await lowStock.getByText('4',{exact:true}).waitFor();
  if(catalogMode){releaseCatalog();await go('Medicine catalog');await workspace.getByRole('button',{name:/Rear medicine/}).waitFor();assert.equal(await workspace.getByRole('button',{name:/Main medicine/}).count(),0);}
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('pharmacy.workspace-branch:u:a:member-a')),a2);
  await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.dataset.workspacePalette==='ocean');
  late=true;await page.evaluate(()=>dispatchEvent(new Event('focus')));
  for(let i=0;i<50&&!release;i++)await sleep(50);assert.ok(release,'Delayed old-shop request started');
  await page.locator('.shop-workspace-switch').click();
  await page.getByRole('button',{name:/Second Pharmacy/}).click();
  await workspace.getByRole('button',{name:'Choose a branch in workspace settings',exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.tenant-workspace')?.dataset.workspacePalette==='violet');
  late=false;release();
  assert.equal(await workspace.getByRole('navigation',{name:'Shop navigation'}).getByRole('button',{name:'Go to Reports'}).count(),0);
  assert.equal(await workspace.getByText('Rear counter',{exact:true}).count(),0);
  await workspace.getByRole('button',{name:'Go to Settings',exact:true}).click();await workspace.getByRole('button',{name:'Change branch',exact:true}).click();
  assert.equal(await page.locator('.workspace-branch-dialog option').count(),2);
  await page.locator('.workspace-branch-dialog select').selectOption(b1);
  await page.waitForFunction(()=>document.querySelector('.workspace-current-branch strong')?.textContent==='Second counter');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  assert.equal(await workspace.getByRole('navigation',{name:'Shop navigation'}).getByRole('button',{name:'Go to Inventory'}).count(),1);
  await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Switch to dark mode'}).click();await page.keyboard.press('Escape');await page.setViewportSize({width:390,height:844});
  assert.equal(await workspace.evaluate(node=>getComputedStyle(node).getPropertyValue('--brand').trim()),'#c8acff');
  await page.screenshot({path:path.resolve('../outputs/tenant-workspace-mobile.png'),fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  revoked=true;await page.evaluate(()=>dispatchEvent(new Event('focus')));await workspace.getByRole('alert').getByText('Tenant access denied').waitFor();
  assert.equal(await workspace.locator('.workspace-current-branch').count(),0);assert.equal(await workspace.locator('.workspace-access').getByText('Inventory',{exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('pharmacy.workspace-branch:u:b:member-b')),null);
  const forged=await context.request.get(base+'/api/backend/tenant-workspace/a/workspace/bootstrap',{headers:{'X-Tenant-Id':'b',Authorization:'Bearer forged'}});assert.equal(forged.status(),200);assert.equal((await forged.json()).data.tenant.id,'a');
  assert.equal(upstream.at(-1).authorization,'Bearer fixture-http-only');
  const before=upstream.length;
  assert.equal((await context.request.post(base+'/api/backend/tenant-workspace/a/workspace/bootstrap')).status(),403);
  assert.equal((await context.request.get(base+'/api/backend/tenant-workspace/a/pharmacy/stocks/adjust')).status(),404);
  const anonymous=await browser.newContext();assert.equal((await anonymous.request.get(base+'/api/backend/tenant-workspace/a/workspace/bootstrap')).status(),401);await anonymous.close();
  assert.equal(upstream.length,before);assert.ok(upstream.every(item=>(item.method==='GET'||bulkMode&&item.method==='DELETE'&&['categories','suppliers'].some(kind=>item.path.startsWith(`/api/v1/pharmacy/${kind}/`))||(formMode||stockMode||transferMode||bulkMode)&&['POST','PATCH'].includes(item.method))&&['a','b'].includes(item.tenant)&&(item.path==='/api/v1/settings/customization/active'||item.path.startsWith('/api/v1/workspace/')||item.path.startsWith('/api/v1/reports/')||item.path.startsWith('/api/v1/pharmacy/')||bulkMode&&item.path==='/api/v1/finance/accounts/payment-options')));assert.deepEqual(errors,[]);
  if(catalogMode)console.log('PASS tenant catalog/inventory: actual Next proxy, server search/filter/pagination, details, popover dismiss, scoped quantities, denied/foreign response rejection, branch-change late response disposal, read scope checks.');
  console.log('PASS tenant workspace: real Next proxy + isolated HTTP upstream; HttpOnly cookie, route-bound tenant vs forged header, allowlist/method/anonymous denial, shop/permission/branch isolation, saved scope, late response, revocation, mobile dark. No real database.');
 }catch(error){console.error(logs);throw error;}
 finally{if(release)release();if(releaseCatalog)releaseCatalog();if(browser)await browser.close();if(child&&child.exitCode===null){if(process.platform==='win32'){try{execFileSync('taskkill',['/pid',String(child.pid),'/t','/f'],{windowsHide:true,stdio:'ignore'});}catch{}}else child.kill('SIGTERM');}stub.closeAllConnections();await new Promise(resolve=>stub.close(resolve));}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
