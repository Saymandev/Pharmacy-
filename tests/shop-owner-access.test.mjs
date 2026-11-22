import test from 'node:test';
import assert from 'node:assert/strict';
import {validPlatformSession,validShopOwnerAccess} from '../src/features/platform/platform-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {createPlatformClient,PlatformError} from '../src/features/platform/platform-client.ts';

const target='shop-123';
const owner={userId:'user-123',username:'shop-owner',fullName:'Shop Owner',identityActive:true,acceptedAt:'2026-11-21T07:00:00.000Z',membership:{id:'member-123',status:'ACTIVE',allBranches:true,roleName:'Shop owner',systemRole:true,updatedAt:'2026-11-21T07:10:00.000Z'}};
const {acceptedAt,...current}=owner;
const response={targetTenantId:target,shopStatus:'ACTIVE',isolationReady:true,authoritySource:'ACCEPTANCE',currentOwner:current,acceptedCount:1,acceptedAccounts:[owner]};

test('owner projection verifies current membership separately from acceptance history',()=>{
 assert.equal(validShopOwnerAccess(response,target),true);
 assert.equal(validShopOwnerAccess({...response,acceptedAccounts:[{...owner,membership:null}]},target),true);
 assert.equal(validShopOwnerAccess({...response,shopStatus:'PROVISIONING',isolationReady:false,authoritySource:'UNRESOLVED',currentOwner:null,acceptedCount:0,acceptedAccounts:[]},target),true);
 assert.equal(validShopOwnerAccess({...response,acceptedCount:22,acceptedAccounts:[owner]},target),true);
 const newOwner={...current,userId:'candidate-123',username:'candidate',fullName:'New Shop Owner',membership:{...current.membership,id:'member-456'}};
 assert.equal(validShopOwnerAccess({...response,authoritySource:'CANONICAL',currentOwner:newOwner,acceptedAccounts:[{...owner,membership:{...owner.membership,status:'REVOKED'}}]},target),true);
 for(const patch of [{targetTenantId:'other-shop'},{acceptedCount:0},{authoritySource:'CANONICAL',currentOwner:null},{authoritySource:'UNRESOLVED'},{currentOwner:{...current,email:'leak@example.test'}},{currentOwner:{...current,acceptedAt}},{currentOwner:{...current,identityActive:'true'}},{authoritySource:'FORGED'},{acceptedAccounts:[{...owner,userId:'other-shop',email:'hidden@example.test'}]},{acceptedAccounts:[{...owner,membership:{...owner.membership,roleId:'secret'}}]},{acceptedAccounts:[{...owner,identityActive:'true'}]},{acceptedAccounts:[owner,owner]},{acceptedAccounts:[{...owner,membership:{...owner.membership,status:'FORGED'}}]},{shopStatus:'INVALID'}])assert.equal(validShopOwnerAccess({...response,...patch},target),false);
 assert.equal(validPlatformSession({operatorId:'operator-123',userId:'user-123',capabilities:['platform:shops:read','platform:shops:owner-access:read']},'user-123'),true);
});

test('owner BFF permits only exact GET and no owner-access write route',()=>{
 const config={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'};
 assert.equal(platformTarget(['shops',target,'owner-access'],'GET',config),'https://platform.test/api/v1/platform/shops/shop-123/owner-access');
 assert.ok(platformTarget(['shops',target,'owner-access'],'GET',{...config,writes:'false'}));
 for(const method of ['PATCH','POST','DELETE','PUT'])assert.equal(platformTarget(['shops',target,'owner-access'],method,config),null);
 assert.equal(platformTarget(['shops',target,'owner-access','member-123'],'GET',config),null);
 assert.equal(platformTarget(['shops','../other','owner-access'],'GET',config),null);
});

test('owner transport sends no tenant header, uses no cache and respects session abort',async()=>{
 const calls=[],session=new AbortController();const client=createPlatformClient(session.signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:response});});
 assert.deepEqual(await client.shopOwnerAccess(target),response);
 assert.equal(calls[0].url,'/api/backend/platform/shops/shop-123/owner-access');assert.equal(calls[0].options.method,'GET');assert.equal(calls[0].options.cache,'no-store');assert.equal(calls[0].options.headers['X-Tenant-Id'],undefined);
 session.abort();await assert.rejects(client.shopOwnerAccess(target),error=>error instanceof PlatformError&&error.status===409);client.dispose();
});
