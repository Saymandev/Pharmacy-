import test from 'node:test';import assert from 'node:assert/strict';
import {validPlatformSession,validPlatformShop,validPlatformAudit,validPlatformCommand,validNotificationCommand} from '../src/features/platform/platform-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import notificationFixture from './platform-notifications.fixture.cjs';
import {createPlatformClient} from '../src/features/platform/platform-client.ts';
const shop={id:'a',name:'Main pharmacy',slug:'main',status:'ACTIVE',isolationReady:true,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'},body={status:'SUSPENDED',expectedUpdatedAt:shop.updatedAt,reason:'Security review'};
test('explicit operator capabilities and safe shop metadata are required',()=>{assert.ok(validPlatformSession({operatorId:'operator',userId:'u',capabilities:['platform:shops:read']},'u'));assert.ok(validPlatformSession({operatorId:'operator',userId:'u',capabilities:['platform:operations:read','platform:operations:manage']},'u'));for(const v of [{operatorId:'operator',userId:'u',capabilities:['*']},{operatorId:'operator',userId:'foreign',capabilities:[]},{role:'Super Admin'}])assert.equal(validPlatformSession(v,'u'),false);assert.ok(validPlatformShop(shop));for(const patch of [{password:'private'},{customerBalance:'1'},{status:'trialing'},{updatedAt:'invalid'}])assert.equal(validPlatformShop({...shop,...patch}),false);});
test('status commands reject identity/capability forgery and audit rows must prove transition scope',()=>{assert.ok(validPlatformCommand(body));for(const patch of [{status:'ARCHIVED'},{reason:'x'},{isolationReady:true},{capabilities:['*']},{targetTenantId:'b'}])assert.equal(validPlatformCommand({...body,...patch}),false);const audit={id:'event',operatorId:'operator',targetTenantId:'a',action:'SUSPEND',reason:'Security review',beforeStatus:'ACTIVE',afterStatus:'SUSPENDED',createdAt:shop.createdAt};assert.ok(validPlatformAudit(audit,'a'));assert.equal(validPlatformAudit(audit,'b'),false);assert.equal(validPlatformAudit({...audit,afterStatus:'ACTIVE'},'a'),false);});
test('platform BFF has separate explicit gates/base and never accepts arbitrary management routes',()=>{const config={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'};for(const [path,method]of [[['session'],'GET'],[['shops'],'GET'],[['shops','a'],'GET'],[['audit'],'GET'],[['shops','a','status'],'PATCH']])assert.ok(platformTarget(path,method,config));for(const [path,method]of [[['operators'],'POST'],[['shops','a'],'DELETE'],[['shops','a','status'],'POST'],[['backup'],'GET']])assert.equal(platformTarget(path,method,config),null);assert.equal(platformTarget(['session'],'GET',{...config,enabled:'false'}),null);assert.equal(platformTarget(['shops','a','status'],'PATCH',{...config,writes:'false'}),null);assert.equal(platformTarget(['session'],'GET',{...config,base:'https://legacy.test/api/v1'}),null);});
test('notification BFF permits only audited operations and strict reason commands',()=>{
 const config={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'};
 const notificationId='99999999-9999-4999-8999-999999999999';
 for(const [path,method] of [[['operations','notifications'],'GET'],[['operations','notifications','scan'],'POST'],[['operations','notifications',notificationId,'retry'],'POST']])assert.ok(platformTarget(path,method,config));
 for(const [path,method] of [[['operations','notifications'],'POST'],[['operations','notifications','scan'],'GET'],[['operations','notifications',notificationId,'retry'],'GET'],[['operations','notifications',notificationId,'delete'],'POST'],[['operations','notifications',notificationId,'retry','extra'],'POST'],[['operations','workers'],'GET']])assert.equal(platformTarget(path,method,config),null);
 assert.ok(platformTarget(['operations','notifications'],'GET',{...config,writes:'false'}));
 assert.equal(platformTarget(['operations','notifications','scan'],'POST',{...config,writes:'false'}),null);
 assert.equal(platformTarget(['operations','notifications',notificationId,'retry'],'POST',{...config,enabled:'false'}),null);
 assert.equal(validNotificationCommand({reason:'Provider outage reviewed'}),true);
 for(const body of [{reason:'too'},{reason:'valid reason',capabilities:['*']},{reason:'ok reason',targetTenantId:'foreign'},{reason:42},{reason:'x'.repeat(1001)},{reason:'     '},null])assert.equal(validNotificationCommand(body),false);
});
test('notification browser fixture consumes handled responses without falling through',()=>{
 const fixture=notificationFixture();let responses=0;
 const res={writeHead(status){assert.equal(status,200);},end(){responses++;}};
 const handled=fixture.handle({method:'GET'},res,new URL('http://fixture/api/v1/platform/operations/notifications?page=1'),null);
 assert.equal(handled,true);assert.equal(responses,1);
 assert.equal(fixture.handle({method:'GET'},res,new URL('http://fixture/api/v1/platform/shops'),null),false);
 assert.equal(responses,1);
});
test('platform transport omits tenant headers, preserves retry details and rejects late/revoked sessions',async()=>{const calls=[],signal=new AbortController(),client=createPlatformClient(signal.signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:shop});});await client.status('a',body,'platform-key-123456');await client.status('a',body,'platform-key-123456');assert.equal(calls[0].options.headers['X-Tenant-Id'],undefined);assert.equal(calls[0].options.body,calls[1].options.body);assert.equal(calls[0].options.headers['Idempotency-Key'],calls[1].options.headers['Idempotency-Key']);signal.abort();await assert.rejects(()=>client.shop('a'));client.dispose();});
