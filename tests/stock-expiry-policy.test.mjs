import test from 'node:test';import assert from 'node:assert/strict';
import {stockExpiryStatus} from '../src/features/shops/stock-expiry-policy.ts';

test('stock expiry respects Dhaka day boundary and treats the expiry date as sale-day valid',()=>{
 const beforeDhakaMidnight=new Date('2026-11-25T17:59:59Z');
 const afterDhakaMidnight=new Date('2026-11-25T18:00:00Z');
 assert.equal(stockExpiryStatus('2026-11-25T00:00:00.000Z',beforeDhakaMidnight),'soon');
 assert.equal(stockExpiryStatus('2026-11-25T00:00:00.000Z',afterDhakaMidnight),'expired');
 assert.equal(stockExpiryStatus('2026-11-26T00:00:00.000Z',afterDhakaMidnight),'soon');
});
test('stock expiry flags 90-day window and calendar leap dates correctly',()=>{
 const now=new Date('2028-01-01T06:00:00Z');
 assert.equal(stockExpiryStatus('2028-03-31',now),'soon');
 assert.equal(stockExpiryStatus('2028-04-01',now),'valid');
 assert.equal(stockExpiryStatus('2027-12-31',now),'expired');
 assert.equal(stockExpiryStatus('2028-01-01',now),'soon');
});
