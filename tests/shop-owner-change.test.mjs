import test from 'node:test';
import assert from 'node:assert/strict';
import {validOwnerChangeDirectory,validOwnerChangeProposal,validOwnerChangeDecisionCommand,validOwnerChangeProposalAck,validOwnerChangeDecisionAck,validPlatformSession} from '../src/features/platform/platform-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {createPlatformClient,PlatformError} from '../src/features/platform/platform-client.ts';

const target='shop-123',actor='operator-2',other='operator-3',created='2026-11-21T08:00:00.000Z';
const request={id:'req-123',targetTenantId:target,proposedUserId:'user-234',createdByOperatorId:'operator-1',mode:'EMERGENCY',status:'AWAITING_APPROVAL',reason:'Owner recovery review opened',expiresAt:'2026-11-22T08:00:00.000Z',createdAt:created,updatedAt:created,decisions:[]};
const decision={id:'dec-123',requestId:request.id,operatorId:actor,decision:'APPROVE',reason:'Reviewed independent evidence',createdAt:created};

test('strict owner-change DTOs and no ownership-completed state',()=>{
 assert.equal(validPlatformSession({operatorId:actor,userId:'user-1',capabilities:['platform:shops:owner-change:read','platform:shops:owner-change:propose','platform:shops:owner-change:approve']},'user-1'),true);
 assert.equal(validOwnerChangeDirectory({targetTenantId:target,items:[request]},target),true);
 assert.equal(validOwnerChangeDirectory({targetTenantId:target,items:[{...request,mode:'NORMAL',status:'AWAITING_CONSENT'}]},target),true);
 assert.equal(validOwnerChangeDirectory({targetTenantId:target,items:[{...request,status:'AWAITING_IDENTITY_PROOF',decisions:[decision,{...decision,id:'dec-234',operatorId:other}]}]},target),true);
 assert.equal(validOwnerChangeDirectory({targetTenantId:target,items:[{...request,status:'EXECUTED',decisions:[decision,{...decision,id:'dec-234',operatorId:other}]}]},target),true);
 assert.equal(validOwnerChangeDirectory({targetTenantId:target,items:[{...request,mode:'NORMAL',status:'EXECUTED',decisions:[]}]},target),true);
 for(const invalid of [{...request,status:'COMPLETED'},{...request,ownerGranted:true},{...request,decisions:[{...decision,operatorId:'operator-1'}]},{...request,status:'AWAITING_IDENTITY_PROOF'},{...request,mode:'NORMAL',status:'AWAITING_APPROVAL'}])assert.equal(validOwnerChangeDirectory({targetTenantId:target,items:[invalid]},target),false);
 const body={mode:'EMERGENCY',proposedUserId:request.proposedUserId,reason:request.reason};assert.equal(validOwnerChangeProposal(body),true);assert.equal(validOwnerChangeProposal({...body,execute:true}),false);
 assert.equal(validOwnerChangeDecisionCommand({decision:'APPROVE',reason:'Evidence independently reviewed'}),true);
 assert.equal(validOwnerChangeDecisionCommand({decision:'EXECUTE',reason:'Evidence independently reviewed'}),false);
 const {decisions,...stored}=request;assert.equal(validOwnerChangeProposalAck({request:stored},target,body),true);
 assert.equal(validOwnerChangeDecisionAck({requestId:request.id,decision,approvals:1,status:'AWAITING_APPROVAL'},request.id,actor,{decision:'APPROVE',reason:decision.reason}),true);
 assert.equal(validOwnerChangeDecisionAck({requestId:request.id,decision,approvals:2,status:'COMPLETED'},request.id,actor,{decision:'APPROVE',reason:decision.reason}),false);
});

test('owner-change BFF permits only exact review routes, writes independently gated',()=>{
 const config={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'},base=['shops',target,'owner-change-requests'];
 assert.equal(platformTarget(base,'GET',config),'https://platform.test/api/v1/platform/shops/shop-123/owner-change-requests');
 assert.ok(platformTarget(base,'GET',{...config,writes:'false'}));assert.ok(platformTarget(base,'POST',config));
 assert.ok(platformTarget([...base,request.id,'decisions'],'POST',config));
 for(const method of ['PATCH','PUT','DELETE'])assert.equal(platformTarget(base,method,config),null);
 assert.equal(platformTarget(base,'POST',{...config,writes:'false'}),null);
 assert.equal(platformTarget([...base,request.id,'decisions'],'POST',{...config,writes:'false'}),null);
 for(const path of [[...base,request.id],[...base,request.id,'execute'],[...base,request.id,'decisions','extra'],['shops','../other','owner-change-requests']])for(const method of ['GET','POST','PATCH'])assert.equal(platformTarget(path,method,config),null);
});

test('review client transports idempotency, no tenant header and aborts after session changes',async()=>{
 const calls=[],session=new AbortController(),body={mode:'NORMAL',proposedUserId:'user-234',reason:'Verified owner handoff planned'};
 const client=createPlatformClient(session.signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:{}});});
 await client.ownerChangeRequests(target);await client.proposeOwnerChange(target,body,'12345678-1234-1234-1234-123456789012');await client.decideOwnerChange(target,request.id,{decision:'REJECT',reason:'Additional identity evidence missing'},'98765432-1234-1234-1234-123456789012');
 assert.deepEqual(calls.map(v=>v.options.method),['GET','POST','POST']);
 assert.deepEqual(calls.map(v=>v.url),['/api/backend/platform/shops/shop-123/owner-change-requests','/api/backend/platform/shops/shop-123/owner-change-requests','/api/backend/platform/shops/shop-123/owner-change-requests/req-123/decisions']);
 assert.equal(calls[1].options.headers['Idempotency-Key'],'12345678-1234-1234-1234-123456789012');assert.equal(calls[2].options.headers['X-Tenant-Id'],undefined);
 assert.equal(calls[2].options.cache,'no-store');
 assert.throws(()=>client.proposeOwnerChange(target,body,'bad'),error=>error instanceof PlatformError&&error.status===400);
 session.abort();await assert.rejects(client.ownerChangeRequests(target),error=>error instanceof PlatformError&&error.status===409);client.dispose();
});
