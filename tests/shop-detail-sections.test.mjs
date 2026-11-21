import test from 'node:test';
import assert from 'node:assert/strict';
import {canViewOnboardingContact,canViewOwnerInvitationHistory,shopDetailSections} from '../src/features/platform/shop-detail-sections.ts';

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

test('onboarding owner contact stays hidden from read-only operators and unsupported role claims',()=>{
 assert.equal(canViewOnboardingContact(['platform:shops:read']),false);
 assert.equal(canViewOnboardingContact(['platform:shops:create']),false);
 assert.equal(canViewOnboardingContact(['platform:shops:read','*','Super Admin']),false);
 assert.equal(canViewOnboardingContact(['platform:shops:read','platform:shops:create']),true);
});

test('owner acceptance history stays independently gated from shop directory and onboarding permissions',()=>{
 assert.equal(canViewOwnerInvitationHistory(['platform:shops:read']),false);
 assert.equal(canViewOwnerInvitationHistory(['platform:shops:invite']),false);
 assert.equal(canViewOwnerInvitationHistory(['platform:shops:read','platform:shops:create']),false);
 assert.equal(canViewOwnerInvitationHistory(['platform:shops:read','platform:shops:invite']),true);
});
