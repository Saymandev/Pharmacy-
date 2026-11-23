const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(v);
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export const validOwnerToken=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/.test(v);
export type IssueOwnerInvite={hours:number;reason:string};
export type OwnerInvite={id:string;targetTenantId:string;status:'PENDING'|'REVOKED'|'ACCEPTED';expiresAt:string;createdAt:string;acceptedAt:string|null;acceptedUserId:string|null};
export type OwnerReceipt={invitationId:string;targetTenantId:string;shopName:string;ownerName:string;status:'PENDING'|'ACCEPTED';expiresAt:string;acceptedAt:string|null};
/** Presentation gate only; backend still enforces operator authority and shop status. */
export function canIssueOwnerInvitation(pending:boolean,writesEnabled:boolean,hasAccepted:boolean):boolean{return pending&&writesEnabled&&!hasAccepted;}
export function validIssueOwnerInvite(v:unknown):v is IssueOwnerInvite{return obj(v)&&Object.keys(v).length===2&&Number.isInteger(v.hours)&&Number(v.hours)>=1&&Number(v.hours)<=168&&typeof v.reason==='string'&&v.reason.trim().length>=5&&v.reason.length<=1000;}
export function validOwnerInvite(v:unknown,target:string):v is OwnerInvite{return obj(v)&&Object.keys(v).every(k=>['id','targetTenantId','status','expiresAt','createdAt','acceptedAt','acceptedUserId'].includes(k))&&id(v.id)&&v.targetTenantId===target&&['PENDING','REVOKED','ACCEPTED'].includes(String(v.status))&&date(v.expiresAt)&&date(v.createdAt)&&Date.parse(String(v.expiresAt))>Date.parse(String(v.createdAt))&&(v.status==='ACCEPTED'?date(v.acceptedAt)&&id(v.acceptedUserId):v.acceptedAt===null&&v.acceptedUserId===null);}
export function validOwnerInviteList(v:unknown,target:string):v is {targetTenantId:string;items:OwnerInvite[]}{return obj(v)&&v.targetTenantId===target&&Array.isArray(v.items)&&v.items.length<=20&&new Set(v.items.map(i=>obj(i)?i.id:null)).size===v.items.length&&v.items.every(i=>validOwnerInvite(i,target));}
export function validIssuedOwnerInvite(v:unknown,target:string):v is {invitation:OwnerInvite;token:string}{return obj(v)&&validOwnerInvite(v.invitation,target)&&v.invitation.status==='PENDING'&&validOwnerToken(v.token)&&v.token.split('.')[0]===v.invitation.id;}
export function validOwnerReceipt(v:unknown,token:string):v is OwnerReceipt{return obj(v)&&Object.keys(v).every(k=>['invitationId','targetTenantId','shopName','ownerName','status','expiresAt','acceptedAt'].includes(k))&&validOwnerToken(token)&&v.invitationId===token.split('.')[0]&&id(v.targetTenantId)&&typeof v.shopName==='string'&&!!v.shopName.trim()&&typeof v.ownerName==='string'&&!!v.ownerName.trim()&&date(v.expiresAt)&&(v.status==='PENDING'?v.acceptedAt===null:v.status==='ACCEPTED'&&date(v.acceptedAt));}
export function validOwnerBody(v:unknown,accept=false):boolean{return obj(v)&&Object.keys(v).length===(accept?2:1)&&validOwnerToken(v.token)&&(!accept||v.confirm===true);}

export function validRevokeOwnerInvite(value:unknown):value is {reason:string}{
 return obj(value)&&Object.keys(value).length===1&&typeof value.reason==='string'&&value.reason.trim().length>=5&&value.reason.length<=1000;
}
export function validRevokedOwnerInvite(value:unknown,target:string,invitationId:string):boolean{
 return obj(value)&&Object.keys(value).length===1&&validOwnerInvite(value.invitation,target)&&value.invitation.id===invitationId&&value.invitation.status==='REVOKED';
}
