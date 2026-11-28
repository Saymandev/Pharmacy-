import {validBillingCapabilities,type BillingCapability} from './billing-access-policy.ts';
export type BillingRequestBody={kind:'RENEWAL'|'NEGOTIATION';note:string}|{kind:'PLAN_CHANGE';quoteId:string;note:string}|{kind:'PAYMENT_REVIEW';invoiceId:string;method:'BANK'|'CASH'|'MOBILE';reference:string;amount:string;note:string};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validBillingRequest(v:unknown):v is BillingRequestBody{
 if(!object(v)||typeof v.note!=='string'||v.note.trim().length<5||v.note.length>1000)return false;
 if(v.kind==='PLAN_CHANGE')return Object.keys(v).every(k=>['kind','note','quoteId'].includes(k))&&typeof v.quoteId==='string'&&/^[0-9a-f-]{36}$/i.test(v.quoteId);
 if(v.kind==='RENEWAL'||v.kind==='NEGOTIATION')return Object.keys(v).every(k=>['kind','note'].includes(k));
 return v.kind==='PAYMENT_REVIEW'&&Object.keys(v).every(k=>['kind','note','invoiceId','method','reference','amount'].includes(k))&&typeof v.invoiceId==='string'&&/^[0-9a-f-]{36}$/i.test(v.invoiceId)&&['BANK','CASH','MOBILE'].includes(String(v.method))&&typeof v.reference==='string'&&/^[A-Za-z0-9._/-]{3,150}$/.test(v.reference)&&typeof v.amount==='string'&&/^[0-9]{1,8}\.[0-9]{2}$/.test(v.amount)&&Number(v.amount)>0;
}
export type PortalInvoice={id:string;number:string;currency:string;purpose:string;totalMinor:number;dueMinor:number;state:string;settled:boolean;description:string|null;dueAt:string;seller:{name:string;address:string};buyer:{name:string;address:string};periodStart:string|null;periodEnd:string|null};
export type PortalRequest={id:string;kind:string;invoiceId:string|null;payload:BillingRequestBody;status:string;response:string|null;createdAt:string;updatedAt:string};
export type BillingPortal={targetTenantId:string;capabilities:BillingCapability[];subscription:null|{name:string;currency:string;price:string;periodStart:string;periodEnd:string|null;paidThrough:string|null;trialEnd:string|null;graceEnd:string|null;cancelAtEnd:boolean;canceledAt:string|null};invoices:PortalInvoice[];requests:PortalRequest[]};
export function validBillingPortal(v:unknown,target:string):v is BillingPortal{
 const date=(x:unknown)=>typeof x==='string'&&Number.isFinite(Date.parse(x)),nullableDate=(x:unknown)=>x===null||date(x),party=(x:unknown)=>object(x)&&typeof x.name==='string'&&typeof x.address==='string';
 return object(v)&&v.targetTenantId===target&&validBillingCapabilities(v.capabilities)&&v.capabilities.includes('billing:read')&&(v.subscription===null||object(v.subscription)&&typeof v.subscription.name==='string'&&v.subscription.currency==='BDT'&&typeof v.subscription.price==='string'&&/^\d+\.\d{2}$/.test(v.subscription.price)&&date(v.subscription.periodStart)&&['periodEnd','paidThrough','trialEnd','graceEnd','canceledAt'].every(k=>nullableDate((v.subscription as Record<string,unknown>)[k]))&&typeof v.subscription.cancelAtEnd==='boolean')&&Array.isArray(v.invoices)&&v.invoices.length<=21&&v.invoices.every(i=>object(i)&&typeof i.id==='string'&&typeof i.number==='string'&&i.currency==='BDT'&&['CURRENT','RENEWAL','CHANGE','ADDON'].includes(String(i.purpose))&&Number.isSafeInteger(i.totalMinor)&&Number(i.totalMinor)>=0&&Number.isSafeInteger(i.dueMinor)&&Number(i.dueMinor)>=0&&Number(i.dueMinor)<=Number(i.totalMinor)&&['ISSUED','PAID','PARTIALLY_PAID','OVERDUE','VOID'].includes(String(i.state))&&typeof i.settled==='boolean'&&(i.description===null||typeof i.description==='string')&&date(i.dueAt)&&party(i.seller)&&party(i.buyer)&&nullableDate(i.periodStart)&&nullableDate(i.periodEnd))&&Array.isArray(v.requests)&&v.requests.length<=50&&v.requests.every(r=>object(r)&&typeof r.id==='string'&&['RENEWAL','PAYMENT_REVIEW','PLAN_CHANGE','NEGOTIATION'].includes(String(r.kind))&&(r.invoiceId===null||typeof r.invoiceId==='string')&&validBillingRequest(r.payload)&&r.payload.kind===r.kind&&['OPEN','ACKNOWLEDGED','RESOLVED','REJECTED'].includes(String(r.status))&&(r.response===null||typeof r.response==='string')&&date(r.createdAt)&&date(r.updatedAt));
}

export function validBillingReview(v:unknown):boolean{return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>['revision','status','response'].includes(k))&&'revision'in v&&Number.isSafeInteger(v.revision)&&Number(v.revision)>0&&'status'in v&&['ACKNOWLEDGED','RESOLVED','REJECTED'].includes(String(v.status))&&'response'in v&&typeof v.response==='string'&&v.response.trim().length>=5&&v.response.length<=1000;}

export function validBillingPlanApproval(v:unknown):boolean{
 return object(v)&&Object.keys(v).length===3&&Number.isSafeInteger(v.requestRevision)&&Number(v.requestRevision)>0&&
  Number.isSafeInteger(v.subscriptionRevision)&&Number(v.subscriptionRevision)>0&&
  typeof v.response==='string'&&v.response.trim().length>=5&&v.response.length<=1000;
}

export const billingStatusLabel=(status:string)=>({OPEN:'Open',ACKNOWLEDGED:'Under review',RESOLVED:'Resolved',REJECTED:'Rejected',ISSUED:'Issued',PAID:'Paid',PARTIALLY_PAID:'Partially paid',OVERDUE:'Overdue',VOID:'Void'}[status]??status);

export const billingRequestLabel=(kind:string)=>({RENEWAL:'Renewal request',PAYMENT_REVIEW:'Payment review',PLAN_CHANGE:'Plan change request',NEGOTIATION:'Negotiated plan request'}[kind]??kind);
