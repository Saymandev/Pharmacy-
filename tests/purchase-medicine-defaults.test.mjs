import test from 'node:test';
import assert from 'node:assert/strict';
import {purchaseMedicineDefaults} from '../src/features/shops/purchase-medicine-defaults.ts';

const medicine={id:'med-1',tenantId:'shop-a',isActive:true,unit:'Box',purchasePrice:'12.5',salePrice:'18',mrp:'20.00',stocks:[{batchNumber:'OLD',expiryDate:'2027-01-01'}]};
test('purchase prefill copies catalog unit/cost/sale price/MRP but never the previous batch',()=>{
 assert.deepEqual(purchaseMedicineDefaults(medicine,'shop-a','med-1'),{unit:'Box',price:'12.50',salePrice:'18.00',mrp:'20.00'});
});
test('purchase prefill rejects stale selection, other tenant, inactive medicine and unsafe prices',()=>{
 for(const value of [null,{...medicine,id:'med-2'},{...medicine,tenantId:'shop-b'},{...medicine,isActive:false},{...medicine,purchasePrice:'1.234'},{...medicine,mrp:-1},{...medicine,unit:''}]){
  assert.throws(()=>purchaseMedicineDefaults(value,'shop-a','med-1'));
 }
});
