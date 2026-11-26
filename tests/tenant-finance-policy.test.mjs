import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFilterDateError,financeMovementPreflight} from '../src/features/shops/finance-posting-policy.ts';

const source={id:'11111111-1111-4111-8111-111111111111',type:'cash',isActive:true,currentBalance:'100.10'};
const target={id:'22222222-2222-4222-8222-222222222222',type:'bank',isActive:true};

test('shop finance preflight checks active selection, currency precision, account type and available balances',()=>{
 assert.equal(financeMovementPreflight(source,'100.10',target),'');
 assert.equal(financeMovementPreflight({...source,currentBalance:null},'1',target),'','backend remains authoritative when account balance was not supplied');
 assert.match(financeMovementPreflight(source,'100.11',target),/exceeds the available/);
 assert.match(financeMovementPreflight({...source,currentBalance:-20},'1',target),/exceeds the available/);
 assert.match(financeMovementPreflight({...source,currentBalance:'garbled'},'1',target),/unavailable/);
 assert.match(financeMovementPreflight(source,'0',target),/positive amount/);
 assert.match(financeMovementPreflight(source,'1.001',target),/two decimal/);
 assert.match(financeMovementPreflight(source,'1e2',target),/two decimal/);
 assert.match(financeMovementPreflight({...source,isActive:false},'1',target),/active source/);
 assert.match(financeMovementPreflight(source,'1',{...source}),/different active/);
 assert.match(financeMovementPreflight(source,'1',{...target,isActive:false}),/different active/);
 assert.match(financeMovementPreflight(source,'1',undefined,'bank'),/matching the payment method/);
});

test('shop finance date filters check real dates and ordering without requiring both bounds',()=>{
 assert.equal(financeFilterDateError('',''),'');
 assert.equal(financeFilterDateError('2024-02-29','2024-03-01'),'');
 assert.equal(financeFilterDateError('','2026-11-26'),'');
 assert.match(financeFilterDateError('2026-11-25','2026-11-24'),/Start date/);
 assert.match(financeFilterDateError('2026-02-30',''),/valid filter/);
 assert.match(financeFilterDateError('2026-13-01',''),/valid filter/);
});
