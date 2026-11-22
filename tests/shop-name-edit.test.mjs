import test from 'node:test';
import assert from 'node:assert/strict';
import {validPlatformSession,validShopNameCommand,validShopNameEvent,validPlatformShop} from '../src/features/platform/platform-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {createPlatformClient,PlatformError} from '../src/features/platform/platform-client.ts';

const initial={id:'shop-123',name:'Old Pharmacy',slug:'old-pharmacy',status:'ACTIVE',isolationReady:true,createdAt:'2026-11-21T00:00:00Z',updatedAt:'2026-11-21T00:00:00Z'};
const command={name:'New Pharmacy',expectedUpdatedAt:initial.updatedAt,reason:'Approved display name correction'};

test('display name command excludes identity, slug and status changes',()=>{
 assert.ok(validShopNameCommand(command));
 for(const patch of [{slug:'hijack'},{status:'ACTIVE'},{ownerEmail:'new@other.test'},{name:'   '},{name:'  Invalid  '},{name:'a'.repeat(151)},{reason:'x'},{expectedUpdatedAt:'not-a-date'}])assert.equal(validShopNameCommand({...command,...patch}),false);
 assert.ok(validPlatformShop(initial));
 assert.equal(validPlatformSession({operatorId:'operator',userId:'user',capabilities:['platform:shops:read','platform:shops:profile:manage']},'user'),true);
 assert.equal(validPlatformSession({operatorId:'operator',userId:'user',capabilities:['*']},'user'),false);
});

test('BFF allows only explicit profile name PATCH with admin writes enabled',()=>{
 const config={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'};
 assert.ok(platformTarget(['shops','shop-123','profile-name'],'PATCH',config));
 assert.ok(platformTarget(['shops','shop-123','profile-name','events'],'GET',config));
 assert.ok(platformTarget(['shops','shop-123','profile-name','events'],'GET',{...config,writes:'false'}));
 for(const path of [['shops','shop-123','profile'],['shops','shop-123','profile-name','owner'],['shops','shop-123','owner-email']])assert.equal(platformTarget(path,'PATCH',config),null);
 assert.equal(platformTarget(['shops','shop-123','profile-name'],'POST',config),null);
 assert.equal(platformTarget(['shops','shop-123','profile-name'],'PATCH',{...config,writes:'false'}),null);
 assert.equal(platformTarget(['shops','shop-123','profile-name','events'],'POST',config),null);
});

test('name changes send exact body and stable idempotency key without tenant headers',async()=>{
 const calls=[];
 const client=createPlatformClient(new AbortController().signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:{...initial,name:command.name,updatedAt:'2026-11-21T00:01:00Z'}});});
 const first=await client.renameShop(initial.id,command,'rename-key-123456');
 assert.equal(first.name,command.name);
 await client.renameShop(initial.id,command,'rename-key-123456');
 assert.deepEqual(calls.map(c=>c.options.body),[JSON.stringify(command),JSON.stringify(command)]);
 assert.ok(calls.every(c=>c.options.method==='PATCH'&&c.options.headers['Idempotency-Key']==='rename-key-123456'&&c.options.headers['X-Tenant-Id']===undefined&&c.options.cache==='no-store'));
 assert.match(calls[0].url,/shops\/shop-123\/profile-name$/);
 assert.throws(()=>client.renameShop(initial.id,command,'short'),PlatformError);
 client.dispose();
});

test('name history preserves only audited metadata and rejects cross-shop history',async()=>{
 const event={id:'event-1',targetTenantId:'shop-123',operatorId:'operator-1',kind:'SHOP_DISPLAY_NAME_EDIT',reason:command.reason,before:{name:initial.name},after:{name:command.name},createdAt:'2026-11-21T00:01:00Z'};
 assert.ok(validShopNameEvent(event,'shop-123'));
 for(const patch of [{targetTenantId:'other-shop'},{kind:'SUBSCRIPTION_UPDATE'},{password:'secret'},{before:{name:'Old',email:'private@test.com'}},{after:{name:''}}])assert.equal(validShopNameEvent({...event,...patch},'shop-123'),false);
 const calls=[];
 const client=createPlatformClient(new AbortController().signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:[event]});});
 const rows=await client.shopNameEvents('shop-123');assert.equal(rows.length,1);
 assert.equal(calls[0].url,'/api/backend/platform/shops/shop-123/profile-name/events');
 assert.equal(calls[0].options.method,'GET');assert.equal(calls[0].options.headers['X-Tenant-Id'],undefined);
 client.dispose();
});
