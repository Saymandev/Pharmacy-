import test from 'node:test';import assert from 'node:assert/strict';
import {validBillingRequestPage} from '../src/features/platform/billing-request-directory-policy.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
const row={id:'request-a',kind:'PAYMENT_REVIEW',status:'OPEN',createdAt:'2026-11-22T01:00:00Z',updatedAt:'2026-11-22T01:00:00Z',shop:{id:'a',name:'Main Pharmacy',slug:'main'}};
const page={data:[row],pagination:{page:1,pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false}};
test('billing inbox rejects private payloads, stale pages, duplicates and malformed projections',()=>{
 assert(validBillingRequestPage(page,1));assert(!validBillingRequestPage(page,2));
 for(const bad of [{...row,payload:{note:'private'}},{...row,shop:{...row.shop,password:'private'}},{...row,status:'PAID'},{...row,kind:'FORGED'},{...row,createdAt:'invalid'}])assert(!validBillingRequestPage({...page,data:[bad]},1));
 assert(!validBillingRequestPage({...page,data:[row,row],pagination:{...page.pagination,totalItems:2}},1));assert(!validBillingRequestPage({...page,pagination:{...page.pagination,totalItems:21}},1));assert(!validBillingRequestPage({...page,data:[]},1));
});
test('global inbox is an explicit read-only BFF route with writes disabled',()=>{
 const config={enabled:'true',writes:'false',base:'https://backend.example/api/v1/platform'};
 assert.equal(platformTarget(['billing-requests'],'GET',config),config.base+'/billing-requests');
 for(const method of ['POST','PATCH','DELETE'])assert.equal(platformTarget(['billing-requests'],method,config),null);
 assert.equal(platformTarget(['billing-requests','private'],'GET',config),null);assert.equal(platformTarget(['billing-requests'],'GET',{...config,enabled:'false'}),null);
});

test('exact shop request review keeps read and write permissions distinct',()=>{
 const config={enabled:'true',writes:'false',base:'https://backend.example/api/v1/platform'};
 const read=['shops','shop-a','billing-requests','request-a'];
 assert.equal(platformTarget(read,'GET',config),config.base+'/shops/shop-a/billing-requests/request-a');
 assert.equal(platformTarget([...read,'review'],'POST',config),null);
 assert.equal(platformTarget([...read,'review'],'POST',{...config,writes:'true'}),config.base+'/shops/shop-a/billing-requests/request-a/review');
 for(const path of [['shops','shop-a','billing-requests','request-a','extra'],['shops','../admin','billing-requests','request-a'],['shops','shop-a','billing-requests','request-a','review']]){
  assert.equal(platformTarget(path,'GET',config),null);
 }
 assert.equal(platformTarget(read,'GET',{...config,enabled:'false'}),null);
});
