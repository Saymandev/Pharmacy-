import {validOwnerChangeId} from './owner-change-consent-policy.ts';
export const OWNER_TRANSFER_NOTICES_CHANGED='pharmacy:owner-transfer-notices-changed';
export type OwnerTransferNotice={requestId:string;targetTenantId:string;shopName:string;status:'AWAITING_CONSENT'|'AWAITING_IDENTITY_PROOF'|'REJECTED'|'EXECUTED';actor:'CURRENT_OWNER'|'PROPOSED_OWNER'|'OPERATOR';createdAt:string;updatedAt:string};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validOwnerTransferNotices(value:unknown):value is {items:OwnerTransferNotice[]}{
 if(!obj(value)||Object.keys(value).length!==1||!Array.isArray(value.items)||value.items.length>20)return false;
 const seen=new Set<string>();
 return value.items.every((row:unknown)=>{
  if(!obj(row)||Object.keys(row).length!==7||!validOwnerChangeId(row.requestId)||seen.has(row.requestId)||!validOwnerChangeId(row.targetTenantId)||typeof row.shopName!=='string'||row.shopName.length>200||!row.shopName.trim()||!['AWAITING_CONSENT','AWAITING_IDENTITY_PROOF','REJECTED','EXECUTED'].includes(String(row.status))||!['CURRENT_OWNER','PROPOSED_OWNER','OPERATOR'].includes(String(row.actor))||typeof row.createdAt!=='string'||typeof row.updatedAt!=='string'||!Number.isFinite(Date.parse(row.createdAt))||!Number.isFinite(Date.parse(row.updatedAt)))return false;
  seen.add(row.requestId);return true;
 });
}
export function validOwnerTransferTicket(v:unknown):v is {ticket:string;expiresIn:60;namespace:'/owner-transfer'}{
 return obj(v)&&Object.keys(v).length===3&&typeof v.ticket==='string'&&v.ticket.length>30&&v.ticket.length<=4096&&v.expiresIn===60&&v.namespace==='/owner-transfer';
}
/** Socket destination is deployment-controlled; never accept it from a notification response. */
export function ownerTransferSocketUrl(raw:string|undefined):string|null{
 if(!raw)return null;
 try{
  const url=new URL(raw);
  if(!((url.protocol==='https:')||(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))||url.username||url.password||url.search||url.hash||url.pathname!=='/')return null;
  return `${url.origin}/owner-transfer`;
 }catch{return null;}
}
