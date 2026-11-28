import test from 'node:test';import assert from 'node:assert/strict';
import {validOwnerConsentView,validOwnerConsentAction,validOwnerConsentAck} from '../src/features/platform/owner-change-consent-policy.ts';
import {ownerChangeConsentTarget} from '../src/lib/server/owner-change-consent-policy.ts';
import {createOwnerChangeConsentClient} from '../src/features/platform/owner-change-consent-client.ts';
import {PlatformError} from '../src/features/platform/platform-client.ts';

const id='request-123',userId='current-owner',candidate='new-owner',timestamp='2026-11-21T12:00:00.000Z';
const request={id,targetTenantId:'shop-1',proposedUserId:candidate,mode:'NORMAL',status:'AWAITING_CONSENT',reason:'Voluntary handoff after agreement',expiresAt:new Date(Date.now()+7*24*60*60*1000).toISOString(),createdAt:timestamp,updatedAt:timestamp,shopName:'Example Pharmacy',currentOwnerId:userId,actor:'CURRENT_OWNER',shopStatus:'ACTIVE',isolationReady:true,consents:[]};
const preview={request,canDecide:false};
test('consent projection binds signed-in identity and never accepts an executed transfer',()=>{
 assert.equal(validOwnerConsentView(preview,id,userId),true);
 assert.equal(validOwnerConsentView({...preview,request:{...request,actor:'PROPOSED_OWNER'}},id,userId),false);
 assert.equal(validOwnerConsentView({...preview,request:{...request,ownerPermissions:['*']}},id,userId),false);
 assert.equal(validOwnerConsentView({...preview,request:{...request,status:'COMPLETED'}},id,userId),false);
 assert.equal(validOwnerConsentView({...preview,request:{...request,consents:[{userId,decision:'ACCEPT',createdAt:timestamp},{userId,decision:'ACCEPT',createdAt:timestamp}]}},id,userId),false);
 assert.equal(validOwnerConsentView({...preview,request:{...request,actor:'PROPOSED_OWNER'},canDecide:true},id,candidate),true);
 assert.equal(validOwnerConsentView({...preview,request:{...request,status:'REJECTED'},canDecide:true},id,userId),false);
 assert.equal(validOwnerConsentView({...preview,request:{...request,status:'EXECUTED'}},id,userId),true);
});
test('consent command needs explicit confirmation, one decision and bounded reason',()=>{
 const body={decision:'ACCEPT',reason:'I approve this ownership proposal',confirm:true};assert.equal(validOwnerConsentAction(body),true);
 for(const patch of [{confirm:false},{decision:'TRANSFER'},{userId},{reason:'x'},{confirm:true,force:true}])assert.equal(validOwnerConsentAction({...body,...patch}),false);
 const ack={requestId:id,consent:{id:'consent-123',requestId:id,userId,decision:'ACCEPT',reason:body.reason,createdAt:timestamp},status:'AWAITING_CONSENT'};
 assert.equal(validOwnerConsentAck(ack,id,userId,body),true);
 assert.equal(validOwnerConsentAck({...ack,status:'COMPLETED'},id,userId,body),false);
 assert.equal(validOwnerConsentAck({...ack,consent:{...ack.consent,userId:candidate}},id,userId,body),false);
});
test('BFF opens only consent preview and identity-bound decision, never owner execute',()=>{
 const c={enabled:'true',base:'https://identity.example/api/v1/owner-invitations'};
 assert.equal(ownerChangeConsentTarget([id],'GET',c),'https://identity.example/api/v1/owner-change-consents/request-123');
 assert.equal(ownerChangeConsentTarget([id,'decision'],'POST',c),'https://identity.example/api/v1/owner-change-consents/request-123/decision');
 for(const [path,method] of [[[id,'execute'],'POST'],[[id,'decision'],'GET'],[[id],'PATCH'],[['../admin'],'GET'],[[id,'approve'],'POST']])assert.equal(ownerChangeConsentTarget(path,method,c),null);
 assert.equal(ownerChangeConsentTarget([id],'GET',{...c,enabled:'false'}),null);
 assert.equal(ownerChangeConsentTarget([id],'GET',{...c,base:'https://other.example/api/v1/platform'}),null);
});
test('consent transport never sends identity in body or tenant header and aborts on session change',async()=>{
 const calls=[],session=new AbortController(),client=createOwnerChangeConsentClient(session.signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:preview});});
 const body={decision:'ACCEPT',reason:'I approve this ownership proposal',confirm:true};
 await client.preview(id);await client.decide(id,body);
 assert.deepEqual(calls.map(c=>c.options.method),['GET','POST']);assert.equal(calls[1].options.body,JSON.stringify(body));assert.equal(calls[1].options.headers['X-Tenant-Id'],undefined);
 assert.equal(calls[1].options.cache,'no-store');assert.equal(calls[1].options.credentials,'same-origin');
 await assert.rejects(client.preview('../bad'),error=>error instanceof PlatformError&&error.status===400);
 session.abort();await assert.rejects(client.preview(id),error=>error instanceof PlatformError&&error.status===409);client.dispose();
});
