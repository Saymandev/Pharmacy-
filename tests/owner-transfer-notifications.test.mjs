import test from 'node:test';import assert from 'node:assert/strict';
import {ownerTransferNoticeTarget} from '../src/lib/server/owner-transfer-notice-policy.ts';
import {ownerTransferSocketUrl,validOwnerTransferNotices,validOwnerTransferTicket} from '../src/features/platform/owner-transfer-notice-policy.ts';

const config={enabled:'true',base:'https://identity.example/api/v1/owner-invitations'};
test('owner transfer notices are a feature-gated, fixed backend route',()=>{
 assert.equal(ownerTransferNoticeTarget([],'GET',config),'https://identity.example/api/v1/owner-transfer-notifications');
 assert.equal(ownerTransferNoticeTarget(['socket-ticket'],'POST',config),'https://identity.example/api/v1/owner-transfer-notifications/socket-ticket');
 for(const [path,method] of [[['request-id'],'GET'],[[],'POST'],[['socket-ticket'],'GET'],[['socket-ticket','other'],'POST']])assert.equal(ownerTransferNoticeTarget(path,method,config),null);
 for(const base of ['http://external.example/api/v1/owner-invitations','https://external.example/api/v1/platform','https://user:password@external.example/api/v1/owner-invitations','https://external.example/api/v1/owner-invitations?x=1'])assert.equal(ownerTransferNoticeTarget([],'GET',{...config,base}),null);
 assert.equal(ownerTransferNoticeTarget([],'GET',{...config,enabled:'false'}),null);
});
test('socket address is deployment-controlled and limited to safe origins',()=>{
 assert.equal(ownerTransferSocketUrl('https://saas.example/'),'https://saas.example/owner-transfer');
 assert.equal(ownerTransferSocketUrl('http://localhost:3001/'),'http://localhost:3001/owner-transfer');
 for(const raw of ['http://public.example/','https://user:pass@saas.example/','https://saas.example/other','https://saas.example/?ticket=secret','javascript:alert(1)'])assert.equal(ownerTransferSocketUrl(raw),null);
});
test('notification projection and socket tickets reject inconsistent or extra fields',()=>{
 const notice={requestId:'req-1',targetTenantId:'shop-1',shopName:'Central Pharmacy',status:'AWAITING_CONSENT',actor:'CURRENT_OWNER',createdAt:'2026-11-22T01:00:00Z',updatedAt:'2026-11-22T01:05:00Z'};
 assert.equal(validOwnerTransferNotices({items:[notice]}),true);
 for(const changed of [{...notice,actor:'GUEST'},{...notice,requestId:'../oops'},{...notice,password:'secret'},{...notice,updatedAt:'bad date'}])assert.equal(validOwnerTransferNotices({items:[changed]}),false);
 assert.equal(validOwnerTransferNotices({items:[notice,notice]}),false);
 assert.equal(validOwnerTransferTicket({ticket:'x'.repeat(150),expiresIn:60,namespace:'/owner-transfer'}),true);
 assert.equal(validOwnerTransferTicket({ticket:'x'.repeat(150),expiresIn:3600,namespace:'/owner-transfer'}),false);
});
