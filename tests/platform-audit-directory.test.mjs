import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlatformClient,PlatformError} from '../src/features/platform/platform-client.ts';
import {validPlatformAudit,validPlatformPage} from '../src/features/platform/platform-policy.ts';

const row={id:'audit-1',operatorId:'operator-1',targetTenantId:'shop-1',action:'SUSPEND',reason:'Security incident review',beforeStatus:'ACTIVE',afterStatus:'SUSPENDED',createdAt:'2026-11-21T06:00:00.000Z'};
const pagination={page:1,pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false};

test('all-shop audit directory uses a read-only platform request without a tenant header',async()=>{
 const calls=[];
 const client=createPlatformClient(new AbortController().signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:{data:[row],pagination}});});
 const unfiltered=await client.auditDirectory(1);
 assert.ok(validPlatformPage(unfiltered,1,validPlatformAudit));
 assert.equal(new URL(calls[0].url,'https://example.test').searchParams.has('targetTenantId'),false);
 assert.equal(calls[0].options.method,'GET');
 assert.equal(calls[0].options.body,undefined);
 assert.equal(calls[0].options.headers['X-Tenant-Id'],undefined);
 assert.equal(calls[0].options.cache,'no-store');
 const filtered=await client.auditDirectory(1,'shop-1');
 assert.ok(validPlatformPage(filtered,1,(v)=>validPlatformAudit(v,'shop-1')));
 assert.equal(new URL(calls[1].url,'https://example.test').searchParams.get('targetTenantId'),'shop-1');
 client.dispose();
});

test('audit directory rejects invalid IDs, page counts and mismatched tenant rows',async()=>{
 const calls=[];
 const client=createPlatformClient(new AbortController().signal,async(url)=>{calls.push(url);return Response.json({success:true,data:{data:[row],pagination}});});
 for(const [page,target] of [[0,''],[-1,''],[1000001,''],[1,'../shops'],[1,'shop 1'],[1,'*']])assert.throws(()=>client.auditDirectory(page,target),PlatformError);
 assert.equal(calls.length,0);
 const data=await client.auditDirectory(1,'shop-2');
 assert.equal(validPlatformPage(data,1,(v)=>validPlatformAudit(v,'shop-2')),false);
 assert.equal(validPlatformAudit({...row,password:'secret'}),false);
 client.dispose();
});
