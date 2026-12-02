import test from 'node:test';import assert from 'node:assert/strict';
import {buildPosBody,posTotals,posFunding,posFundingPreview,validPosCustomer,validPosBody,validPosResult,saleableStock,posAutoPrintPreference} from '../src/features/shops/tenant-pos-policy.ts';
import {tenantWorkspaceTarget} from '../src/lib/server/tenant-workspace-policy.ts';
import {createWorkspaceClient} from '../src/features/shops/workspace-client.ts';
const id='11111111-1111-4111-8111-111111111111',stockId='22222222-2222-4222-8222-222222222222',stock={id:stockId,tenantId:'a',branchId:id,quantity:10,batchNumber:'B',unit:'Pcs',mrp:20,expiryDate:'2030-01-01T00:00:00Z'},medicine={id,tenantId:'a',name:'Medicine',unit:'Pcs',salePrice:'15',isActive:true,stocks:[stock]},lines=[{medicine,stock,quantity:2}];
const body=buildPosBody(id,lines,1,5,'',id,'cash');
test('cashier auto-prints unless explicitly opted out',()=>{assert.equal(posAutoPrintPreference(null),true);assert.equal(posAutoPrintPreference('1'),true);assert.equal(posAutoPrintPreference('0'),false);});
test('POS uses cents and backend-compatible half-up VAT after discount',()=>{assert.deepEqual(posTotals([{price:15,quantity:2}],1,5),{subtotal:30,discount:1,tax:1.45,total:30.45});assert.equal(posTotals([{price:.1,quantity:1}],0,5).tax,.01);assert.equal(body.payments[0].amount,30.45);for(const input of [[[{price:1,quantity:0}],0,0],[[{price:1,quantity:1}],2,0],[[{price:1,quantity:1}],0,101],[[{price:99999999,quantity:2}],0,0]])assert.throws(()=>posTotals(...input));});
test('walk-in contract rejects injected ownership, credit/advance, duplicate stock, bad cents and short payment',()=>{assert.ok(validPosBody(body));for(const patch of [{tenantId:'b'},{customerId:'invalid'},{status:'pending'},{advanceAmount:1},{discountAmount:'1'},{payments:[{...body.payments[0],amount:1}]},{saleItems:[body.saleItems[0],body.saleItems[0]]}])assert.equal(validPosBody({...body,...patch}),false);assert.throws(()=>buildPosBody(id,[{...lines[0],quantity:11}],0,0,'',id,'cash'));assert.throws(()=>buildPosBody(id,[{...lines[0],stock:{...stock,branchId:'foreign'}}],0,0,'',id,'cash'));assert.equal(saleableStock({...stock,expiryDate:'2000-01-01'}),false);});
const result={id,tenantId:'a',branchId:id,customerId:id,userId:'u',invoiceNumber:'INV-1',status:'completed',paymentStatus:'paid',totalPrice:'30',discountAmount:'1',taxAmount:'1.45',netPrice:'30.45',paidAmount:'30.45',dueAmount:'0',createdAt:'2026-11-11T00:00:00Z',saleItems:[{id,tenantId:'a',branchId:id,saleId:id,stockId,itemName:'Medicine',unit:'Pcs',quantity:'2',price:'15',totalPrice:'30'}]};
test('receipt verifies committed own scope, funding, exact lines and totals before clearing cart',()=>{assert.ok(validPosResult(result,'a','u',body));for(const patch of [{userId:'other'},{tenantId:'b'},{branchId:stockId},{netPrice:1},{dueAmount:1},{status:'pending'},{saleItems:[{...result.saleItems[0],quantity:'1'}]}])assert.equal(validPosResult({...result,...patch},'a','u',body),false);});
test('POS BFF is explicitly write-gated and transport preserves one frozen retry key',async()=>{const c={session:'true',workspace:'true',writes:'true',base:'https://backend.test/api/v1'};assert.ok(tenantWorkspaceTarget('a',['sales'],'POST',c));assert.equal(tenantWorkspaceTarget('a',['sales'],'POST',{...c,writes:'false'}),null);assert.ok(tenantWorkspaceTarget('a',['sales'],'GET',c));assert.equal(tenantWorkspaceTarget('a',['sales',id,'unknown-status'],'PATCH',c),null);const calls=[],client=createWorkspaceClient('a',new AbortController().signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:result});});await client.createSale(body,'pos-save-key-123456');await client.createSale(body,'pos-save-key-123456');assert.equal(calls[0].options.body,calls[1].options.body);assert.equal(calls[0].options.headers['Idempotency-Key'],calls[1].options.headers['Idempotency-Key']);client.dispose();await assert.rejects(()=>client.createSale(body,'pos-save-key-123456'));});
const customer={id,tenantId:'a',name:'Customer',phone:'010',customerNumber:'CUS-1',balance:'20',isWalkIn:false};
test('checkout previews the real collection and due for walk-in before customer selection',()=>{
 assert.deepEqual(posFundingPreview(22,10,0),{payment:10,advance:0,paid:10,due:12,status:'partial'});
 assert.equal(posFundingPreview(22,0,0).due,22);
 assert.equal(posFundingPreview(22,null,0).due,0);
 assert.throws(()=>posFundingPreview(22,23,0),/cannot exceed the total/);
 assert.throws(()=>posFunding(22,null,10,0,false),/registered customer/);
 assert.deepEqual(posFunding(22,customer,10,0,false),posFundingPreview(22,10,0));
});
test('registered funding supports partial, full due, advance-only and full settlement without overpayment',()=>{
 assert.ok(validPosCustomer(customer,'a'));assert.equal(validPosCustomer({...customer,tenantId:'b'},'a'),false);assert.equal(validPosCustomer({...customer,balance:null},'a'),false);
 assert.deepEqual(posFunding(30.45,customer,10,5,true),{payment:10,advance:5,paid:15,due:15.45,status:'partial'});assert.equal(posFunding(30.45,customer,0,0,false).status,'due');assert.equal(posFunding(15,customer,0,15,true).status,'paid');assert.equal(posFunding(30.45,customer,null,5,true).payment,25.45);
 for(const args of [[30.45,customer,10,25,true],[30.45,customer,10,5,false],[30.45,customer,30,5,true],[30.45,null,0,0,true],[30.45,{...customer,isWalkIn:true},0,0,true]])assert.throws(()=>posFunding(...args));
 const credit=buildPosBody(id,lines,1,5,'',id,'cash',{tenantId:'a',customer,payment:10,advance:5,canAdvance:true});assert.ok(validPosBody(credit));assert.equal(credit.customerId,id);assert.equal(credit.advanceAmount,5);assert.equal(credit.payments[0].amount,10);
 const due=buildPosBody(id,lines,1,5,'','','cash',{tenantId:'a',customer,payment:0,advance:0,canAdvance:false});assert.ok(validPosBody(due));assert.deepEqual(due.payments,[]);
 assert.throws(()=>buildPosBody(id,lines,1,5,'',id,'cash',{tenantId:'b',customer,payment:10,advance:5,canAdvance:true}));
});
test('partial receipt checks exact customer, advance-inclusive paid amount and remaining due',()=>{
 const credit={...body,customerId:id,advanceAmount:5,payments:[{...body.payments[0],amount:10}]},partial={...result,paymentStatus:'partial',paidAmount:'15',dueAmount:'15.45'};assert.ok(validPosResult(partial,'a','u',credit));for(const patch of [{customerId:stockId},{paidAmount:'10'},{dueAmount:'20.45'},{paymentStatus:'paid'},{paidAmount:null}])assert.equal(validPosResult({...partial,...patch},'a','u',credit),false);
 const due={...credit,advanceAmount:0,payments:[]};assert.ok(validPosResult({...result,paymentStatus:'due',paidAmount:'0',dueAmount:'30.45'},'a','u',due));
});
test('customer paths reject deletion, identity routes and unimplemented allocations',()=>{const c={session:'true',workspace:'true',writes:'true',base:'https://backend.test/api/v1'};assert.ok(tenantWorkspaceTarget('a',['customers'],'GET',c));assert.ok(tenantWorkspaceTarget('a',['customers',id],'GET',c));for(const [path,method]of [[['customers',id],'DELETE'],[['customers',id,'advance-allocations'],'POST'],[['customers',id,'balance'],'PATCH'],[['customers','bad'],'GET']])assert.equal(tenantWorkspaceTarget('a',path,method,c),null);});

test('item discounts persist as native sale item fields and compose with invoice discount and VAT',()=>{
 const percent=buildPosBody(id,[{...lines[0],discountMode:'percent',discountValue:'10'}],1,5,'',id,'cash');
 assert.equal(percent.saleItems[0].discountPercentage,10);assert.equal(percent.payments[0].amount,27.3);assert.ok(validPosBody(percent));
 const fixed=buildPosBody(id,[{...lines[0],discountMode:'fixed',discountValue:'3'}],1,5,'',id,'cash');
 assert.equal(fixed.saleItems[0].discountAmount,3);assert.equal(fixed.payments[0].amount,27.3);
 assert.deepEqual(posTotals(fixed.saleItems,1,5),{subtotal:27,discount:1,tax:1.3,total:27.3});
 const discounted={...result,totalPrice:'27',discountAmount:'1',taxAmount:'1.30',netPrice:'27.30',paidAmount:'27.30',saleItems:[{...result.saleItems[0],discountAmount:'3',totalPrice:'27'}]};
 assert.ok(validPosResult(discounted,'a','u',fixed));assert.ok(validPosResult(discounted,'a','u',percent));
 assert.equal(validPosResult({...discounted,saleItems:[{...discounted.saleItems[0],discountAmount:'2'}]},'a','u',fixed),false);
 assert.throws(()=>buildPosBody(id,[{...lines[0],discountMode:'percent',discountValue:'101'}],0,0,'',id,'cash'));
 assert.throws(()=>buildPosBody(id,[{...lines[0],discountMode:'fixed',discountValue:'31'}],0,0,'',id,'cash'));
 assert.equal(validPosBody({...fixed,saleItems:[{...fixed.saleItems[0],discountPercentage:10}]}),false);
 assert.equal(posTotals([{price:.05,quantity:1,discountPercentage:10}],0,0).subtotal,.04);
});
