import test from 'node:test';import assert from 'node:assert/strict';
import {validReturnable,returnPayload,validReturnBody,validReturnRecord,validReturnDetail,validRefundResult,returnRefundableAmount} from '../src/features/shops/purchase-return-policy.ts';
import {validPurchaseDetail} from '../src/features/shops/purchase-read-policy.ts';
import {validPurchaseResult,validPurchaseBody} from '../src/features/shops/purchase-policy.ts';
import {tenantWorkspaceTarget} from '../src/lib/server/tenant-workspace-policy.ts';
import {createWorkspaceClient} from '../src/features/shops/workspace-client.ts';
const id='11111111-1111-4111-8111-111111111111',branch='22222222-2222-4222-8222-222222222222',retId='33333333-3333-4333-8333-333333333333',accountId='44444444-4444-4444-8444-444444444444';
const purchase={id,tenantId:'a',branchId:branch,supplierId:id,poNumber:'PUR',type:'pharmacy',status:'completed',paymentStatus:'due',totalPrice:'20',discountAmount:'0',paidAmount:'0',dueAmount:'20',createdAt:'2026-11-11T04:00:00Z',purchaseItems:[{id,tenantId:'a',purchaseId:id,medicineId:id,itemName:'Medicine',unit:'Pcs',batchNumber:'B',expiryDate:'2030-01-01T00:00:00Z',quantity:'2',price:'10',salePrice:'12',mrp:'15',discountAmount:'0',totalPrice:'20'}],transactions:[]};
const source={purchaseId:id,branchId:branch,supplierId:id,items:purchase.purchaseItems.map(row=>({...row,remainingAllowance:1,availableStock:2,stockId:id}))};
const returned={id:retId,tenantId:'a',branchId:branch,purchaseId:id,supplierId:id,poNumber:'RET',status:'completed',reason:'Damaged',createdAt:'2026-11-11T04:00:00Z',totalPrice:'10',dueReduction:'4',supplierCredit:'6',refundedAmount:'0',refundableCredit:'6',purchaseReturnItems:[{id,tenantId:'a',purchaseReturnId:retId,sourcePurchaseId:id,purchaseItemId:id,medicineId:id,itemName:'Medicine',unit:'Pcs',batchNumber:'B',quantity:'1',totalPrice:'10'}],transactions:[]};
test('return allowance and payload bind exact source tuples, integer amounts and no financial overrides',()=>{
 assert.equal(validReturnable(source,purchase),true);const body=returnPayload(source,{[id]:'1'},'Damaged','');assert.equal(validReturnBody(body),true);assert.throws(()=>returnPayload(source,{[id]:'2'},'Damaged',''));assert.throws(()=>returnPayload(source,{[id]:'1.5'},'Damaged',''));assert.throws(()=>returnPayload(source,{[id]:'0'},'Damaged',''));
 assert.equal(validReturnBody({...body,totalPrice:1}),false);assert.equal(validReturnBody({...body,items:[...body.items,...body.items]}),false);assert.equal(validReturnable({...source,branchId:id},purchase),false);assert.equal(validReturnable({...source,items:[{...source.items[0],purchaseId:retId}]},purchase),false);
});
test('return financial split and nested source linkage must reconcile exactly',()=>{
 assert.equal(validReturnDetail(returned,purchase),true);assert.equal(validReturnRecord({...returned,tenantId:'b'},purchase),false);for(const patch of [{dueReduction:'5'},{refundedAmount:'7'},{refundableCredit:'7'},{purchaseReturnItems:[{...returned.purchaseReturnItems[0],sourcePurchaseId:retId}]}])assert.equal(validReturnDetail({...returned,...patch},purchase),false);
});
test('remaining supplier refund is exact in cents after partial/full refunds',()=>{
 assert.equal(returnRefundableAmount(returned),'6.00');
 assert.equal(returnRefundableAmount({...returned,supplierCredit:'6.11',refundedAmount:'1.05'}),'5.06');
 assert.equal(returnRefundableAmount({...returned,refundedAmount:'6'}),'0.00');
 assert.throws(()=>returnRefundableAmount({...returned,refundedAmount:'6.01'}));
});
test('refund proof caps credit and requires a new incoming matching transaction',()=>{
 const payment={accountId,amount:2,paymentMethod:'card',note:''},result={...returned,refundedAmount:'2',refundableCredit:'4',transactions:[{id:branch,txnId:'REF-1',accountId,amount:'2',flowType:'in',paymentMethod:'card',createdAt:'2026-11-11T05:00:00Z'}]};assert.equal(validRefundResult(result,returned,purchase,payment),true);assert.equal(validRefundResult({...result,transactions:[]},returned,purchase,payment),false);assert.equal(validRefundResult({...result,dueReduction:3},returned,purchase,payment),false);assert.equal(validRefundResult({...result,transactions:[{...result.transactions[0],flowType:'out'}]},returned,purchase,payment),false);
});
test('Prisma Decimal quantity strings work in existing purchase reads and save confirmation',()=>{
 assert.equal(validPurchaseDetail(purchase,'a',branch),true);const body={branchId:branch,supplierId:id,type:'pharmacy',status:'completed',discountAmount:0,payments:[],note:'',purchaseItems:[{medicineId:id,unit:'Pcs',batchNumber:'B',expiryDate:'2030-01-01T00:00:00.000Z',quantity:2,price:10,salePrice:12,mrp:15,rackNumber:'',discountAmount:0}]};assert.equal(validPurchaseResult(purchase,'a',body),true);assert.equal(validPurchaseBody({...body,purchaseItems:[{...body.purchaseItems[0],quantity:100000000,price:0.01}]}),false);
});
test('return routes are explicitly gated and requests preserve source identity and retry keys',async()=>{
 const config={session:'true',workspace:'true',base:'http://localhost/api/v1',writes:'true'};assert.ok(tenantWorkspaceTarget('a',['pharmacy','purchases',id,'returnable-items'],'GET',config));assert.ok(tenantWorkspaceTarget('a',['pharmacy','purchase-returns',retId,'refunds'],'POST',config));assert.equal(tenantWorkspaceTarget('a',['pharmacy','purchase-returns',retId],'DELETE',config),null);assert.equal(tenantWorkspaceTarget('a',['pharmacy','purchase-returns'],'POST',{...config,writes:'false'}),null);
 const calls=[],client=createWorkspaceClient('a',new AbortController().signal,async(url,options)=>{calls.push({url:new URL(url,'http://fixture'),options});return Response.json({success:true,data:[]});});await client.purchaseReturns(branch,id,2,{status:'pending'});assert.equal(calls[0].url.searchParams.get('branchId'),branch);assert.equal(calls[0].url.searchParams.get('purchaseId'),id);assert.throws(()=>client.purchaseReturns(branch,id,1,{purchaseId:retId}));const body=returnPayload(source,{[id]:'1'},'Damaged',''),key='return-fixture-key-123';await client.createPurchaseReturn(body,key);await client.createPurchaseReturn(body,key);assert.equal(calls[1].options.body,calls[2].options.body);assert.equal(calls[1].options.headers['Idempotency-Key'],key);client.dispose();await assert.rejects(client.refundSupplier(retId,{},key));
});
