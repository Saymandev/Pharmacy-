import test from 'node:test';import assert from 'node:assert/strict';
import {validOverview} from '../src/features/platform/overview-policy.ts';
function fixture(days=7){const from='2026-11-15T18:00:00.000Z',to=new Date(Date.parse(from)+(days-1)*86400000+12*3600000).toISOString();return {asOf:to,range:{days,from,to,timezone:'Asia/Dhaka'},shops:{total:1,active:1,provisioning:0,suspended:0,archived:0},subscriptions:{states:{SCHEDULED:0,TRIALING:0,ACTIVE:1,PENDING_PAYMENT:0,GRACE:0,EXPIRED:0,CANCELED:0},endingSoon:1},plans:{publishedVersions:1},billing:{openRequests:0},recentShops:[{id:'a',name:'Main Pharmacy',slug:'main',status:'ACTIVE',isolationReady:true,createdAt:from,updatedAt:from}],expiringSubscriptions:[{tenantId:'a',shopName:'Main Pharmacy',periodEnd:new Date(Date.parse(to)+86400000).toISOString(),cancelAtEnd:false}],shopGrowth:Array.from({length:days},(_,i)=>({date:new Date(Date.parse(from)+6*3600000+i*86400000).toISOString().slice(0,10),count:i===0?1:0}))};}
test('overview accepts complete daily Dhaka series and independently unavailable capabilities',()=>{
 for(const days of [7,30,90])assert(validOverview(fixture(days),days));
 const v=fixture();assert(validOverview({...v,subscriptions:null,plans:null,billing:null,expiringSubscriptions:[]},7));
});
test('overview fails closed for extra private projections and invented, stale or inconsistent totals',()=>{
 const v=fixture();
 for(const bad of [{...v,password:'secret'},{...v,shops:{...v.shops,total:4}},{...v,shops:{...v.shops,active:-1}},{...v,range:{...v.range,timezone:'UTC'}},{...v,range:{...v.range,to:'2027-01-01T00:00:00Z'}},{...v,subscriptions:{...v.subscriptions,states:{...v.subscriptions.states,FORGED:2}}},{...v,plans:{publishedVersions:1,snapshot:{tenantIds:['private']}}},{...v,billing:{openRequests:1.5}}])assert.equal(validOverview(bad,7),false);
 assert.equal(validOverview(v,30),false);
});
test('overview rejects duplicate/out-of-range dates, shop rows and unsafe renewal lists',()=>{
 const v=fixture();
 for(const bad of [{...v,shopGrowth:[...v.shopGrowth].reverse()},{...v,shopGrowth:v.shopGrowth.map(row=>({...row,date:v.shopGrowth[0].date}))},{...v,recentShops:[v.recentShops[0],v.recentShops[0]]},{...v,expiringSubscriptions:[{...v.expiringSubscriptions[0],periodEnd:'2026-01-01T00:00:00Z'}]},{...v,expiringSubscriptions:[{...v.expiringSubscriptions[0],payload:{note:'private'}}]},{...v,subscriptions:null}])assert.equal(validOverview(bad,7),false);
});
