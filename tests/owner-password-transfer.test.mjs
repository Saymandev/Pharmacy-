import test from 'node:test';import assert from 'node:assert/strict';
import {ownerPasswordConfirmationTarget,validOwnerPasswordCommand} from '../src/lib/server/owner-password-confirm-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {validOwnerTransferReceipt,validOwnerTransferExecutionCommand} from '../src/features/platform/platform-policy.ts';
import {executePasswordOwnerTransfer} from '../src/features/platform/owner-password-transfer-client.ts';

const request='request-123',shop='shop-123',candidate='new-owner-123';
test('owner password BFF is fixed to the identity service and disabled by default',()=>{
 const cfg={enabled:'true',base:'https://identity.example/api/v1/owner-invitations'};
 assert.equal(ownerPasswordConfirmationTarget(request,cfg),'https://identity.example/api/v1/auth/owner-transfers/request-123/password-confirm');
 for(const base of ['http://identity.example/api/v1/owner-invitations','https://identity.example/api/v1/platform','https://user:password@identity.example/api/v1/owner-invitations','https://identity.example/api/v1/owner-invitations?x=y'])assert.equal(ownerPasswordConfirmationTarget(request,{...cfg,base}),null);
 assert.equal(ownerPasswordConfirmationTarget(request,{...cfg,enabled:'false'}),null);assert.equal(ownerPasswordConfirmationTarget('../other',cfg),null);
 assert.equal(validOwnerPasswordCommand({currentPassword:'password',confirm:true}),true);
 for(const body of [{currentPassword:'password',confirm:false},{currentPassword:'password',confirm:true,userId:'owner'},{}])assert.equal(validOwnerPasswordCommand(body),false);
});
test('platform executor needs both write gate and password-transfer flag; emergency is not enabled',()=>{
 const cfg={enabled:'true',writes:'true',base:'https://platform.example/api/v1/platform',passwordTransfer:'true'},url=['shops',shop,'owner-change-requests',request,'execute'];
 assert.equal(platformTarget(url,'POST',cfg),'https://platform.example/api/v1/platform/shops/shop-123/owner-change-requests/request-123/execute');
 for(const patch of [{passwordTransfer:'false'},{writes:'false'},{enabled:'false'}])assert.equal(platformTarget(url,'POST',{...cfg,...patch}),null);
 assert.equal(platformTarget(url,'GET',cfg),null);assert.equal(platformTarget([...url,'force'],'POST',cfg),null);
 assert.equal(validOwnerTransferExecutionCommand({confirm:true}),true);
 assert.equal(validOwnerTransferExecutionCommand({confirm:true,ignorePassword:true}),false);
});
test('execution receipt is checked against the intended new owner and shop',()=>{
 const receipt={requestId:request,targetTenantId:shop,previousOwnerId:'original-owner',currentOwnerId:candidate,newMembershipId:'membership-123',revokedSessions:2,status:'EXECUTED'};
 assert.equal(validOwnerTransferReceipt(receipt,shop,request,candidate),true);
 assert.equal(validOwnerTransferReceipt({...receipt,currentOwnerId:'attacker'},shop,request,candidate),false);
 assert.equal(validOwnerTransferReceipt({...receipt,ownershipUpdated:true},shop,request,candidate),false);
});
test('client sends only confirmation and rejects fabricated acknowledgement',async()=>{
 const receipt={requestId:request,targetTenantId:shop,previousOwnerId:'original-owner',currentOwnerId:candidate,newMembershipId:'membership-123',revokedSessions:2,status:'EXECUTED'};
 const calls=[],signal=new AbortController().signal;
 const good=async(url,init)=>{calls.push({url,init});return Response.json({success:true,data:receipt});};
 const result=await executePasswordOwnerTransfer(shop,request,candidate,signal,good);
 assert.deepEqual(result,receipt);assert.equal(calls[0].url,`/api/backend/platform/shops/${shop}/owner-change-requests/${request}/execute`);
 assert.deepEqual(JSON.parse(calls[0].init.body),{confirm:true});assert.equal(calls[0].init.credentials,'same-origin');assert.equal(calls[0].init.cache,'no-store');
 await assert.rejects(executePasswordOwnerTransfer(shop,request,candidate,signal,async()=>Response.json({success:true,data:{...receipt,currentOwnerId:'other'}})));
});
