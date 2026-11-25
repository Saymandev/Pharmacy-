import test from 'node:test';
import assert from 'node:assert/strict';
import {validFinanceTransaction} from '../src/features/shops/finance-ledger-policy.ts';

const tenant='11111111-1111-4111-8111-111111111111',branch='22222222-2222-4222-8222-222222222222';
const accountId='33333333-3333-4333-8333-333333333333';
const row={id:'44444444-4444-4444-8444-444444444444',tenantId:tenant,branchId:branch,accountId,
 account:{id:accountId,name:'Branch till',type:'cash'},txnId:'TX-44',txnType:'sale',flowType:'in',amount:'20.50',paymentMethod:'cash',note:null,createdAt:'2026-11-25T09:30:00Z',
 transferId:null,saleId:'55555555-5555-4555-8555-555555555555',purchaseId:null,saleReturnId:null,purchaseReturnId:null,customerId:null,expenseId:null,incomeId:null,cashRegisterSessionId:null};

test('finance ledger accepts backend-backed amounts, direction and account reference',()=>{
 assert.equal(validFinanceTransaction(row,tenant,branch),true);
 assert.equal(validFinanceTransaction({...row,flowType:'out',txnType:'expense',amount:10.01},tenant,branch),true);
});
test('finance ledger rejects foreign tenant or branch, mismatched account, and unsupported financial data',()=>{
 assert.equal(validFinanceTransaction({...row,tenantId:'foreign'},tenant,branch),false);
 assert.equal(validFinanceTransaction({...row,branchId:'foreign'},tenant,branch),false);
 assert.equal(validFinanceTransaction({...row,account:{...row.account,id:'foreign'}},tenant,branch),false);
 assert.equal(validFinanceTransaction({...row,flowType:'outside'},tenant,branch),false);
 assert.equal(validFinanceTransaction({...row,txnType:'arbitrary'},tenant,branch),false);
 assert.equal(validFinanceTransaction({...row,amount:'0.001'},tenant,branch),false);
 assert.equal(validFinanceTransaction({...row,saleId:'foreign'},tenant,branch),false);
});
