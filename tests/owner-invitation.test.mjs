import test from 'node:test';import assert from 'node:assert/strict';
import {canIssueOwnerInvitation,validIssueOwnerInvite,validOwnerInviteList,validOwnerInvite,validIssuedOwnerInvite,validOwnerReceipt,validOwnerBody} from '../src/features/platform/owner-invitation-policy.ts';
import {ownerInvitationTarget} from '../src/lib/server/owner-invitation-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {createOwnerClient} from '../src/features/platform/owner-client.ts';
const id='11111111-1111-4111-8111-111111111111',token=id+'.'+'a'.repeat(43),row={id,targetTenantId:'shop',status:'PENDING',expiresAt:'2026-11-14T00:00:00Z',createdAt:'2026-11-12T00:00:00Z',acceptedAt:null,acceptedUserId:null};
test('issue requests bound expiry/reason and metadata never accepts hash or foreign shop',()=>{assert.ok(validIssueOwnerInvite({hours:24,reason:'Owner requested invite'}));for(const patch of [{hours:169},{email:'foreign@test.com'},{reason:'x'}])assert.equal(validIssueOwnerInvite({hours:24,reason:'Owner requested invite',...patch}),false);assert.ok(validOwnerInviteList({targetTenantId:'shop',items:[row]},'shop'));assert.equal(validOwnerInviteList({targetTenantId:'other',items:[row]},'shop'),false);assert.equal(validOwnerInviteList({targetTenantId:'shop',items:[{...row,tokenHash:'private'}]},'shop'),false);assert.ok(validIssuedOwnerInvite({invitation:row,token},'shop'));assert.equal(validIssuedOwnerInvite({invitation:row,token:'22222222-2222-4222-8222-222222222222.'+'a'.repeat(43)},'shop'),false);});
test('receipt binds token ID, prevents permission/identity extras, and acceptance needs explicit confirmation',()=>{const receipt={invitationId:id,targetTenantId:'shop',shopName:'Pharmacy',ownerName:'Owner',status:'ACCEPTED',expiresAt:row.expiresAt,acceptedAt:'2026-11-13T00:00:00Z'};assert.ok(validOwnerReceipt(receipt,token));for(const patch of [{invitationId:'other'},{permissions:['*']},{status:'ACTIVE'},{acceptedAt:null}])assert.equal(validOwnerReceipt({...receipt,...patch},token),false);assert.ok(validOwnerBody({token}));assert.ok(validOwnerBody({token,confirm:true},true));assert.equal(validOwnerBody({token,userId:'u'}),false);assert.equal(validOwnerBody({token,confirm:false},true),false);});
test('owner BFF uses separate fixed POST routes and issuing remains operator-write gated',()=>{const c={enabled:'true',base:'https://identity.test/api/v1/owner-invitations'};assert.ok(ownerInvitationTarget(['preview'],'POST',c));assert.ok(ownerInvitationTarget(['accept'],'POST',c));assert.equal(ownerInvitationTarget(['accept'],'GET',c),null);assert.equal(ownerInvitationTarget(['platform'],'POST',c),null);assert.equal(ownerInvitationTarget(['accept'],'POST',{...c,enabled:'false'}),null);assert.equal(ownerInvitationTarget(['accept'],'POST',{...c,base:'https://legacy.test/api/v1'}),null);const p={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'};assert.ok(platformTarget(['shops','shop','owner-invitations'],'POST',p));assert.equal(platformTarget(['shops','shop','owner-invitations'],'POST',{...p,writes:'false'}),null);});
test('owner client never places token in URL/header and acceptance retry uses same proof; session abort rejects late decode',async()=>{const calls=[],controller=new AbortController(),client=createOwnerClient(controller.signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:{}});});await client.request(token);await client.request(token,true);await client.request(token,true);assert.ok(calls.every(c=>!c.url.includes(token)&&!JSON.stringify(c.options.headers).includes(token)));assert.equal(calls[1].options.body,calls[2].options.body);assert.equal(calls[1].options.headers['X-Tenant-Id'],undefined);controller.abort();await assert.rejects(()=>client.request(token));client.dispose();});
test('accepted owner identity history requires an explicit accepted account and timestamp without secrets',()=>{
 const accepted={...row,status:'ACCEPTED',acceptedAt:'2026-11-13T00:00:00Z',acceptedUserId:'verified-account'};
 assert.ok(validOwnerInvite(accepted,'shop'));
 assert.equal(validOwnerInvite({...accepted,acceptedUserId:null},'shop'),false);
 assert.equal(validOwnerInvite({...accepted,acceptedAt:null},'shop'),false);
 assert.equal(validOwnerInvite({...accepted,tokenHash:'secret'},'shop'),false);
 assert.equal(validOwnerInvite(accepted,'other'),false);
});
test('active, suspended and archived shops never expose invitation issue controls',()=>{
 assert.equal(canIssueOwnerInvitation(true,true,false),true);
 assert.equal(canIssueOwnerInvitation(false,true,false),false);
 assert.equal(canIssueOwnerInvitation(true,false,false),false);
 assert.equal(canIssueOwnerInvitation(true,true,true),false);
});
