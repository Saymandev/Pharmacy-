import {validPlatformShop,type PlatformShop} from './platform-policy.ts';
export const overviewStates=['SCHEDULED','TRIALING','ACTIVE','PENDING_PAYMENT','GRACE','EXPIRED','CANCELED'] as const;
export type OverviewState=typeof overviewStates[number];
export type OverviewDestination={view:'shops';status?:PlatformShop['status']}|{view:'subscriptions';state?:OverviewState;endingIn?:'7'}|{view:'plans'}|{view:'billing';status:'PENDING'};
export type Overview={asOf:string;range:{days:number;from:string;to:string;timezone:'Asia/Dhaka'};shops:{total:number;active:number;provisioning:number;suspended:number;archived:number};subscriptions:null|{states:Record<OverviewState,number>;endingSoon:number};plans:null|{publishedVersions:number};billing:null|{openRequests:number};recentShops:PlatformShop[];expiringSubscriptions:{tenantId:string;shopName:string;periodEnd:string;cancelAtEnd:boolean}[];shopGrowth:{date:string;count:number}[]};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key));
const count=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
const date=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
const text=(v:unknown,max=200):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
export function validOverview(v:unknown,days:number):v is Overview{
 if(!object(v)||!exact(v,['asOf','range','shops','subscriptions','plans','billing','recentShops','expiringSubscriptions','shopGrowth'])||!date(v.asOf)||!object(v.range)||!exact(v.range,['days','from','to','timezone'])||v.range.days!==days||![7,30,90].includes(days)||v.range.timezone!=='Asia/Dhaka'||!date(v.range.from)||!date(v.range.to)||Date.parse(v.range.from)>Date.parse(v.range.to)||v.range.to!==v.asOf)return false;
 const shops=v.shops;
 if(!object(shops)||!exact(shops,['total','active','provisioning','suspended','archived'])||!Object.values(shops).every(count)||shops.total!==['active','provisioning','suspended','archived'].reduce((sum,key)=>sum+Number(shops[key]),0))return false;
 if(v.subscriptions!==null&&(!object(v.subscriptions)||!exact(v.subscriptions,['states','endingSoon'])||!count(v.subscriptions.endingSoon)||!object(v.subscriptions.states)||!exact(v.subscriptions.states,overviewStates)||!Object.values(v.subscriptions.states).every(count)))return false;
 if(v.plans!==null&&(!object(v.plans)||!exact(v.plans,['publishedVersions'])||!count(v.plans.publishedVersions)))return false;
 if(v.billing!==null&&(!object(v.billing)||!exact(v.billing,['openRequests'])||!count(v.billing.openRequests)))return false;
 if(!Array.isArray(v.recentShops)||v.recentShops.length>5||!v.recentShops.every(validPlatformShop)||new Set(v.recentShops.map(row=>row.id)).size!==v.recentShops.length)return false;
 if(!Array.isArray(v.expiringSubscriptions)||v.expiringSubscriptions.length>6||v.subscriptions===null&&v.expiringSubscriptions.length>0||!v.expiringSubscriptions.every(row=>object(row)&&exact(row,['tenantId','shopName','periodEnd','cancelAtEnd'])&&text(row.tenantId,128)&&text(row.shopName)&&date(row.periodEnd)&&Date.parse(row.periodEnd)>=Date.parse(v.asOf as string)&&Date.parse(row.periodEnd)<=Date.parse(v.asOf as string)+7*86400000&&typeof row.cancelAtEnd==='boolean')||new Set(v.expiringSubscriptions.map(row=>row.tenantId)).size!==v.expiringSubscriptions.length)return false;
 if(!Array.isArray(v.shopGrowth)||v.shopGrowth.length!==days)return false;
 const first=Date.parse(v.range.from)+6*3600000;
 return v.shopGrowth.every((row,index)=>object(row)&&exact(row,['date','count'])&&row.date===new Date(first+index*86400000).toISOString().slice(0,10)&&count(row.count));
}
