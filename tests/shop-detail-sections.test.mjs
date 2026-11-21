import test from 'node:test';
import assert from 'node:assert/strict';
import {shopDetailSections} from '../src/features/platform/shop-detail-sections.ts';

const names=caps=>shopDetailSections(caps).map(item=>item.id);

test('shop detail navigation exposes only separately authorized modules',()=>{
 assert.deepEqual(names([]),['overview']);
 assert.deepEqual(names(['platform:shops:read']),['overview']);
 assert.deepEqual(names(['platform:billing:read']),['overview','billing']);
 assert.deepEqual(names(['platform:subscriptions:read','platform:audit:read']),['overview','subscription','activity']);
 assert.deepEqual(names(['platform:entitlements:read','platform:billing:read','platform:subscriptions:read','platform:audit:read']),['overview','subscription','billing','usage','activity']);
});

test('write capabilities and tenant roles never grant shop detail read tabs',()=>{
 assert.deepEqual(names(['platform:billing:manage','platform:entitlements:manage','platform:subscriptions:manage','*','Super Admin']),['overview']);
});
