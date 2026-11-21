import test from 'node:test';
import assert from 'node:assert/strict';
import {validPlatformSession,validShopContact,validShopContactCommand,validShopContactAck} from '../src/features/platform/platform-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {createPlatformClient,PlatformError} from '../src/features/platform/platform-client.ts';

const target='shop-123';
const contact={targetTenantId:target,contactName:'Platform Contact',contactEmail:'platform@example.test',contactPhone:'+880 1712-345678',revision:1,createdAt:'2026-11-21T00:00:00Z',updatedAt:'2026-11-21T00:01:00Z'};
const body={contactName:'New Contact',contactEmail:'new@example.test',contactPhone:null,expectedRevision:contact.revision,reason:'Approved contact correction'};

test('administrative contact data is separate from owner identity and rejects unexpected fields',()=>{
 assert.ok(validShopContact(contact,target));
 assert.equal(validShopContact(null,target),false);
 for(const patch of [{targetTenantId:'another-shop'},{ownerEmail:'owner@example.test'},{contactEmail:'PLATFORM@example.test'},{contactPhone:'invalid symbols @'},{contactName:' Platform Contact '},{revision:0},{extra:'value'}])assert.equal(validShopContact({...contact,...patch},target),false);
 assert.ok(validShopContactCommand(body));
 for(const patch of [{ownerName:'Forged Owner'},{slug:'changed'},{status:'ACTIVE'},{contactName:'  '},{contactName:' New Contact '},{contactEmail:'not-an-email'},{contactEmail:'UPPER@example.test'},{contactPhone:'abc'},{expectedRevision:-1},{reason:'x'}])assert.equal(validShopContactCommand({...body,...patch}),false);
 assert.ok(validShopContactAck({targetTenantId:target,revision:2},target,1));
 for(const patch of [{targetTenantId:'other-shop'},{revision:1},{contactEmail:'private@example.test'}])assert.equal(validShopContactAck({targetTenantId:target,revision:2,...patch},target,1),false);
 assert.equal(validPlatformSession({operatorId:'operator',userId:'user',capabilities:['platform:shops:read','platform:shops:contact:read','platform:shops:contact:manage']},'user'),true);
});

test('BFF routes allow narrowly scoped contact GET and write-gated PATCH',()=>{
 const config={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'};
 assert.equal(platformTarget(['shops',target,'contact'],'GET',config),'https://platform.test/api/v1/platform/shops/shop-123/contact');
 assert.ok(platformTarget(['shops',target,'contact'],'GET',{...config,writes:'false'}));
 assert.ok(platformTarget(['shops',target,'contact'],'PATCH',config));
 assert.equal(platformTarget(['shops',target,'contact'],'PATCH',{...config,writes:'false'}),null);
 assert.equal(platformTarget(['shops',target,'contact'],'POST',config),null);
 for(const bad of [['shops',target,'contact','events'],['shops',target,'contact','owner'],['shops',target,'owner'],['shops','../other','contact']])assert.equal(platformTarget(bad,'PATCH',config),null);
});

test('contact transport keeps body, idempotency key and tenant boundary',async()=>{
 const requests=[];const client=createPlatformClient(new AbortController().signal,async(url,options)=>{requests.push({url,options});return Response.json({success:true,data:options.method==='GET'?contact:{targetTenantId:target,revision:2}});});
 assert.deepEqual(await client.shopContact(target),contact);
 for(let i=0;i<2;i++)assert.deepEqual(await client.saveShopContact(target,body,'contact-key-123456'),{targetTenantId:target,revision:2});
 assert.equal(requests[0].options.method,'GET');
 assert.ok(requests.slice(1).every(r=>r.url==='/api/backend/platform/shops/shop-123/contact'&&r.options.method==='PATCH'&&r.options.body===JSON.stringify(body)&&r.options.headers['Idempotency-Key']==='contact-key-123456'&&r.options.headers['X-Tenant-Id']===undefined&&r.options.cache==='no-store'));
 assert.throws(()=>client.saveShopContact(target,body,'short'),PlatformError);
 client.dispose();
 await assert.rejects(client.shopContact(target),error=>error instanceof PlatformError&&error.status===409);
});

test('contact transport fails closed after session revocation',async()=>{
 const session=new AbortController();const client=createPlatformClient(session.signal,async()=>{session.abort();return Response.json({success:true,data:contact});});
 await assert.rejects(client.shopContact(target),error=>error instanceof PlatformError&&error.status===409);
 client.dispose();
});
