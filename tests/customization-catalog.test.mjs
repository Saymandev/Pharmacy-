import test from 'node:test';
import assert from 'node:assert/strict';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {validPlatformSession} from '../src/features/platform/platform-policy.ts';
import {validCatalogRead,validCatalogCommand} from '../src/features/platform/customization-catalog-policy.ts';

const date='2026-11-22T00:00:00.000Z';
const v={id:'theme-v1',key:'pharmacy-default',kind:'theme',name:'Pharmacy Default',version:1,revision:1,status:'PUBLISHED',variant:'pharmacy',audience:{kind:'ALL',tenantIds:[]},createdAt:date,publishedAt:date};
const draft={key:'pharmacy-default',name:'Pharmacy Default',kind:'theme',variant:'ocean',audience:{kind:'DEDICATED',tenantIds:['tenant-a']},reason:'Approved customer preview'};
const config={enabled:'true',writes:'true',base:'https://platform.test/api/v1/platform'};

test('catalog version rejects foreign fields, invalid variants, bad scopes and unsupported status',()=>{
 assert.equal(validCatalogRead({versions:[v]}),true);
 for(const row of [{...v,password:'secret'},{...v,variant:'arbitrary-css'},{...v,audience:{kind:'ALL',tenantIds:['tenant-a']}},{...v,status:'ACTIVE'},{...v,publishedAt:null},{...v,kind:'forged'},{...v,revision:0}]){
  assert.equal(validCatalogRead({versions:[row]}),false);
 }
 assert.equal(validCatalogRead({versions:[v,v]}),false);
 assert.equal(validCatalogRead({versions:new Array(201).fill(v)}),false);
});
test('draft and publish commands reject identity injection, invalid scope and unknown fields',()=>{
 assert.equal(validCatalogCommand(['customization-catalog'],'POST',draft),true);
 assert.equal(validCatalogCommand(['customization-catalog'],'POST',{...draft,actorId:'root'}),false);
 assert.equal(validCatalogCommand(['customization-catalog'],'POST',{...draft,audience:{kind:'DEDICATED',tenantIds:[]}}),false);
 assert.equal(validCatalogCommand(['customization-catalog','theme-v1','status'],'POST',{revision:1,status:'PUBLISHED',reason:'Release approved'}),true);
 assert.equal(validCatalogCommand(['customization-catalog','theme-v1','status'],'POST',{revision:1,status:'DRAFT',reason:'Release approved'}),false);
 assert.equal(validCatalogCommand(['shops','tenant-a','customization-catalog'],'POST',{reason:'Attempted override'}),false);
});
test('platform BFF allows only exact customization routes and gates all writes',()=>{
 for(const [path,method] of [[['customization-catalog'],'GET'],[['customization-catalog'],'POST'],[['customization-catalog','theme-v1','status'],'POST']]){
  assert.ok(platformTarget(path,method,config));
  if(method==='POST')assert.equal(platformTarget(path,method,{...config,writes:'false'}),null);
 }
 for(const [path,method] of [[['customization-catalog','theme-v1'],'DELETE'],[['customization-catalog','theme-v1'],'PATCH'],[['shops','tenant-a','customization-catalog'],'GET'],[['shops','tenant-a','customization-catalog'],'POST'],[['shops','tenant-a','customization-catalog','delete'],'POST']])assert.equal(platformTarget(path,method,config),null);
});
test('platform session only accepts explicit catalog capabilities',()=>{
 assert.equal(validPlatformSession({operatorId:'op',userId:'user',capabilities:['platform:shops:read','platform:customization:read','platform:customization:manage']},'user'),true);
 assert.equal(validPlatformSession({operatorId:'op',userId:'user',capabilities:['platform:customization:*']},'user'),false);
});
