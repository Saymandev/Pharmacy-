export const requestStates=['OPEN','ACKNOWLEDGED','RESOLVED','REJECTED'] as const;
export const requestKinds=['PAYMENT_REVIEW','PLAN_CHANGE','RENEWAL','NEGOTIATION'] as const;
export type BillingRequestRow={id:string;kind:typeof requestKinds[number];status:typeof requestStates[number];createdAt:string;updatedAt:string;shop:{id:string;name:string;slug:string}};
export type BillingRequestPage={data:BillingRequestRow[];pagination:{page:number;pageSize:number;totalItems:number;totalPages:number;hasNextPage:boolean;hasPreviousPage:boolean}};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v:Record<string,unknown>,allowed:string[])=>Object.keys(v).length===allowed.length&&allowed.every(key=>Object.hasOwn(v,key));
const text=(v:unknown,max=200)=>typeof v==='string'&&v.length>0&&v.length<=max;
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function validBillingRequestPage(v:unknown,page:number):v is BillingRequestPage{
 if(!object(v)||!keys(v,['data','pagination'])||!Array.isArray(v.data)||!object(v.pagination))return false;
 const p=v.pagination;
 if(!keys(p,['page','pageSize','totalItems','totalPages','hasNextPage','hasPreviousPage'])||p.page!==page||p.pageSize!==20||!Number.isSafeInteger(p.totalItems)||Number(p.totalItems)<0||p.totalPages!==Math.ceil(Number(p.totalItems)/20)||p.hasNextPage!==(page<Number(p.totalPages))||p.hasPreviousPage!==(page>1)||v.data.length!==Math.min(20,Math.max(0,Number(p.totalItems)-(page-1)*20)))return false;
 return new Set(v.data.map(row=>object(row)?row.id:null)).size===v.data.length&&v.data.every(row=>object(row)&&keys(row,['id','kind','status','createdAt','updatedAt','shop'])&&text(row.id,128)&&requestKinds.includes(row.kind as BillingRequestRow['kind'])&&requestStates.includes(row.status as BillingRequestRow['status'])&&date(row.createdAt)&&date(row.updatedAt)&&object(row.shop)&&keys(row.shop,['id','name','slug'])&&text(row.shop.id,128)&&text(row.shop.name)&&text(row.shop.slug,128));
}
