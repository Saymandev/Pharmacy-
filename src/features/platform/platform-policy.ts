import {validCatalogPage,type CatalogMeta} from '../shops/catalog-contract.ts';
export const platformCaps=['platform:shops:read','platform:shops:suspend','platform:shops:resume','platform:audit:read','platform:shops:create','platform:shops:invite','platform:shops:provision','platform:plans:read','platform:plans:manage','platform:subscriptions:read','platform:subscriptions:manage','platform:shops:activate','platform:billing:read','platform:billing:manage','platform:payments:verify','platform:refunds:approve','platform:entitlements:read','platform:entitlements:manage','platform:customization:read','platform:customization:manage','platform:operations:read','platform:operations:manage','platform:operators:read','platform:operators:manage','platform:support:read','platform:support:manage','platform:shops:profile:manage','platform:shops:contact:read','platform:shops:contact:manage','platform:shops:owner-access:read','platform:shops:owner-change:read','platform:shops:owner-change:propose','platform:shops:owner-change:approve'] as const;
export type PlatformSession={operatorId:string;userId:string;capabilities:string[];isGlobalAdmin?:boolean};
export type PlatformShop={id:string;name:string;slug:string;status:'PROVISIONING'|'ACTIVE'|'SUSPENDED'|'ARCHIVED';isolationReady:boolean;createdAt:string;updatedAt:string};
export type PlatformAudit={id:string;operatorId:string;targetTenantId:string;action:'SUSPEND'|'RESUME'|'ONBOARD'|'OWNER_INVITE'|'OWNER_INVITE_REVOKE'|'PROVISION'|'ACTIVATE';reason:string;beforeStatus:string;afterStatus:string;createdAt:string};
export type PlatformCommand={status:'ACTIVE'|'SUSPENDED';expectedUpdatedAt:string;reason:string};
export type ShopNameCommand={name:string;expectedUpdatedAt:string;reason:string};
export type ShopNameEvent={id:string;targetTenantId:string;operatorId:string;kind:'SHOP_DISPLAY_NAME_EDIT';reason:string;before:{name:string};after:{name:string};createdAt:string};
export type ShopContact={targetTenantId:string;contactName:string;contactEmail:string;contactPhone:string|null;revision:number;createdAt:string;updatedAt:string};
export type ShopContactCommand={contactName:string;contactEmail:string;contactPhone:string|null;expectedRevision:number;reason:string};
export type ShopContactAck={targetTenantId:string;revision:number};
export type ShopAcceptedOwner={userId:string;username:string;fullName:string;identityActive:boolean;acceptedAt:string;membership:null|{id:string;status:'INVITED'|'ACTIVE'|'SUSPENDED'|'REVOKED';allBranches:boolean;roleName:string;systemRole:boolean;updatedAt:string}};
export type ShopCurrentOwner=Omit<ShopAcceptedOwner,'acceptedAt'>;
export type ShopOwnerAccess={targetTenantId:string;shopStatus:PlatformShop['status'];isolationReady:boolean;authoritySource:'CANONICAL'|'ACCEPTANCE'|'UNRESOLVED';currentOwner:ShopCurrentOwner|null;acceptedCount:number;acceptedAccounts:ShopAcceptedOwner[]};
export type OwnerChangeProposal={mode:'NORMAL'|'EMERGENCY';proposedUserId:string;reason:string};
export type OwnerChangeDecisionCommand={decision:'APPROVE'|'REJECT';reason:string};
export type OwnerChangeDecision={id:string;requestId:string;operatorId:string;decision:'APPROVE'|'REJECT';reason:string;createdAt:string};
export type OwnerChangeRequest={id:string;targetTenantId:string;proposedUserId:string;createdByOperatorId:string;mode:OwnerChangeProposal['mode'];status:'AWAITING_CONSENT'|'AWAITING_APPROVAL'|'AWAITING_IDENTITY_PROOF'|'REJECTED'|'EXECUTED';reason:string;expiresAt:string;createdAt:string;updatedAt:string;decisions:OwnerChangeDecision[]};
export type OwnerChangeDirectory={targetTenantId:string;items:OwnerChangeRequest[]};
export type OwnerTransferReceipt={requestId:string;targetTenantId:string;previousOwnerId:string;currentOwnerId:string;newMembershipId:string;revokedSessions:number;status:'EXECUTED'};
export type PlatformPage<T>={data:T[];pagination:CatalogMeta};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(v);
const date=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const reason=(v:unknown)=>typeof v==='string'&&v.length>=5&&v.length<=1000&&v===v.trim();
export function validNotificationCommand(v:unknown):v is {reason:string}{return obj(v)&&Object.keys(v).length===1&&typeof v.reason==='string'&&v.reason.trim().length>=5&&v.reason.trim().length<=1000;}
export function validOwnerChangeProposal(v:unknown):v is OwnerChangeProposal{return obj(v)&&Object.keys(v).length===3&&['NORMAL','EMERGENCY'].includes(String(v.mode))&&id(v.proposedUserId)&&reason(v.reason);}
export function validOwnerChangeDecisionCommand(v:unknown):v is OwnerChangeDecisionCommand{return obj(v)&&Object.keys(v).length===2&&['APPROVE','REJECT'].includes(String(v.decision))&&reason(v.reason);}
const validOwnerChangeDecision=(v:unknown,requestId:string):v is OwnerChangeDecision=>obj(v)&&Object.keys(v).length===6&&id(v.id)&&v.requestId===requestId&&id(v.operatorId)&&['APPROVE','REJECT'].includes(String(v.decision))&&reason(v.reason)&&date(v.createdAt);
export function validOwnerChangeRequest(v:unknown,target:string):v is OwnerChangeRequest{if(!obj(v)||Object.keys(v).length!==11||!id(v.id)||v.targetTenantId!==target||!id(v.proposedUserId)||!id(v.createdByOperatorId)||!['NORMAL','EMERGENCY'].includes(String(v.mode))||!['AWAITING_CONSENT','AWAITING_APPROVAL','AWAITING_IDENTITY_PROOF','REJECTED','EXECUTED'].includes(String(v.status))||!reason(v.reason)||!date(v.expiresAt)||!date(v.createdAt)||!date(v.updatedAt)||!Array.isArray(v.decisions)||v.decisions.length>2||new Date(String(v.expiresAt))<=new Date(String(v.createdAt)))return false;
 if(v.mode==='NORMAL'&&(!['AWAITING_CONSENT','AWAITING_IDENTITY_PROOF','REJECTED','EXECUTED'].includes(String(v.status))||v.decisions.length!==0))return false;
 if(v.mode==='EMERGENCY'&&v.status==='AWAITING_CONSENT')return false;
 const seen=new Set<string>();return v.decisions.every(d=>{if(!validOwnerChangeDecision(d,String(v.id))||seen.has(d.operatorId)||d.operatorId===v.createdByOperatorId)return false;seen.add(d.operatorId);return true;})&&!(v.mode==='EMERGENCY'&&['AWAITING_IDENTITY_PROOF','EXECUTED'].includes(String(v.status))&&v.decisions.filter(d=>d.decision==='APPROVE').length<2);
}
export function validOwnerChangeDirectory(v:unknown,target:string):v is OwnerChangeDirectory{return obj(v)&&Object.keys(v).length===2&&v.targetTenantId===target&&Array.isArray(v.items)&&v.items.length<=20&&v.items.every(item=>validOwnerChangeRequest(item,target))&&new Set(v.items.map(item=>item.id)).size===v.items.length;}
export function validOwnerChangeProposalAck(v:unknown,target:string,body:OwnerChangeProposal):v is {request:Omit<OwnerChangeRequest,'decisions'>}{if(!obj(v)||Object.keys(v).length!==1||!obj(v.request))return false;const req={...v.request,decisions:[]};return validOwnerChangeRequest(req,target)&&req.proposedUserId===body.proposedUserId&&req.mode===body.mode&&req.reason===body.reason&&req.status===(body.mode==='NORMAL'?'AWAITING_CONSENT':'AWAITING_APPROVAL');}
export function validOwnerChangeDecisionAck(v:unknown,requestId:string,actorId:string,decision:OwnerChangeDecisionCommand):v is {requestId:string;decision:OwnerChangeDecision;approvals:number;status:OwnerChangeRequest['status']}{return obj(v)&&Object.keys(v).length===4&&v.requestId===requestId&&validOwnerChangeDecision(v.decision,requestId)&&v.decision.operatorId===actorId&&v.decision.decision===decision.decision&&v.decision.reason===decision.reason&&Number.isInteger(v.approvals)&&Number(v.approvals)>=0&&Number(v.approvals)<=2&&['AWAITING_APPROVAL','AWAITING_IDENTITY_PROOF','REJECTED'].includes(String(v.status))&&(decision.decision==='REJECT'?v.status==='REJECTED':v.status===(v.approvals===2?'AWAITING_IDENTITY_PROOF':'AWAITING_APPROVAL'));}
export function validOwnerTransferExecutionCommand(v:unknown):v is {confirm:true}{return obj(v)&&Object.keys(v).length===1&&v.confirm===true;}
export function validOwnerTransferReceipt(v:unknown,target:string,requestId:string,candidate:string):v is OwnerTransferReceipt{return obj(v)&&Object.keys(v).length===7&&v.requestId===requestId&&v.targetTenantId===target&&id(v.previousOwnerId)&&v.previousOwnerId!==candidate&&v.currentOwnerId===candidate&&id(v.newMembershipId)&&Number.isInteger(v.revokedSessions)&&Number(v.revokedSessions)>=0&&v.status==='EXECUTED';}
export function validPlatformSession(v:unknown,userId:string):v is PlatformSession{return obj(v)&&id(v.operatorId)&&v.userId===userId&&(v.isGlobalAdmin===undefined||typeof v.isGlobalAdmin==='boolean')&&Array.isArray(v.capabilities)&&new Set(v.capabilities).size===v.capabilities.length&&v.capabilities.every(c=>platformCaps.includes(c));}
export function validPlatformShop(v:unknown):v is PlatformShop{return obj(v)&&Object.keys(v).every(k=>['id','name','slug','status','isolationReady','createdAt','updatedAt'].includes(k))&&id(v.id)&&typeof v.name==='string'&&!!v.name.trim()&&typeof v.slug==='string'&&['PROVISIONING','ACTIVE','SUSPENDED','ARCHIVED'].includes(String(v.status))&&typeof v.isolationReady==='boolean'&&date(v.createdAt)&&date(v.updatedAt);}
export function validPlatformCommand(v:unknown):v is PlatformCommand{return obj(v)&&Object.keys(v).length===3&&['ACTIVE','SUSPENDED'].includes(String(v.status))&&date(v.expectedUpdatedAt)&&typeof v.reason==='string'&&v.reason.trim().length>=5&&v.reason.length<=1000;}
export function validShopNameCommand(v:unknown):v is ShopNameCommand{return obj(v)&&Object.keys(v).length===3&&typeof v.name==='string'&&name(v.name)&&v.name.trim()===v.name&&date(v.expectedUpdatedAt)&&typeof v.reason==='string'&&v.reason.trim().length>=5&&v.reason.length<=1000;}
export function validShopNameEvent(v:unknown,target:string):v is ShopNameEvent{return obj(v)&&Object.keys(v).length===8&&id(v.id)&&v.targetTenantId===target&&id(v.operatorId)&&v.kind==='SHOP_DISPLAY_NAME_EDIT'&&typeof v.reason==='string'&&v.reason.trim().length>=5&&v.reason.length<=1000&&obj(v.before)&&Object.keys(v.before).length===1&&name(v.before.name)&&obj(v.after)&&Object.keys(v.after).length===1&&name(v.after.name)&&date(v.createdAt);}
const contactEmail=(v:unknown):v is string=>typeof v==='string'&&v.length<=254&&v===v.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const contactPhone=(v:unknown):v is string|null=>v===null||typeof v==='string'&&v.length>=7&&v.length<=32&&v===v.trim()&&/^[+0-9 ()-]+$/.test(v);
const contactName=(v:unknown):v is string=>typeof v==='string'&&name(v)&&v===v.trim();
export function validShopContact(v:unknown,target:string):v is ShopContact{return obj(v)&&Object.keys(v).length===7&&v.targetTenantId===target&&contactName(v.contactName)&&contactEmail(v.contactEmail)&&contactPhone(v.contactPhone)&&Number.isInteger(v.revision)&&Number(v.revision)>=1&&date(v.createdAt)&&date(v.updatedAt);}
export function validShopContactCommand(v:unknown):v is ShopContactCommand{return obj(v)&&Object.keys(v).length===5&&contactName(v.contactName)&&contactEmail(v.contactEmail)&&contactPhone(v.contactPhone)&&Number.isInteger(v.expectedRevision)&&Number(v.expectedRevision)>=0&&typeof v.reason==='string'&&v.reason.trim().length>=5&&v.reason.length<=1000;}
export function validShopContactAck(v:unknown,target:string,revision:number):v is ShopContactAck{return obj(v)&&Object.keys(v).length===2&&v.targetTenantId===target&&v.revision===revision+1;}
export function validShopOwnerAccess(v:unknown,target:string):v is ShopOwnerAccess{
 if(!obj(v)||Object.keys(v).length!==7||v.targetTenantId!==target||!['PROVISIONING','ACTIVE','SUSPENDED','ARCHIVED'].includes(String(v.shopStatus))||typeof v.isolationReady!=='boolean'||!['CANONICAL','ACCEPTANCE','UNRESOLVED'].includes(String(v.authoritySource))||!Number.isSafeInteger(v.acceptedCount)||Number(v.acceptedCount)<0||!Array.isArray(v.acceptedAccounts)||v.acceptedAccounts.length>20||Number(v.acceptedCount)<v.acceptedAccounts.length)return false;
 const validIdentity=(item:unknown,historical:boolean):boolean=>{if(!obj(item)||Object.keys(item).length!==(historical?6:5)||!id(item.userId)||typeof item.username!=='string'||!item.username||typeof item.fullName!=='string'||!item.fullName.trim()||typeof item.identityActive!=='boolean'||historical&&!date(item.acceptedAt))return false;
  const m=item.membership;return m===null||obj(m)&&Object.keys(m).length===6&&id(m.id)&&['INVITED','ACTIVE','SUSPENDED','REVOKED'].includes(String(m.status))&&typeof m.allBranches==='boolean'&&typeof m.roleName==='string'&&!!m.roleName.trim()&&typeof m.systemRole==='boolean'&&date(m.updatedAt);
 };
 if(v.authoritySource==='UNRESOLVED'?v.currentOwner!==null:!validIdentity(v.currentOwner,false))return false;
 if(v.authoritySource==='ACCEPTANCE'&&Number(v.acceptedCount)<1)return false;
 const seen=new Set<string>();return v.acceptedAccounts.every(item=>{if(!validIdentity(item,true)||seen.has(item.userId))return false;seen.add(item.userId);return true;});
}
export function validPlatformAudit(v:unknown,target?:string):v is PlatformAudit{return obj(v)&&Object.keys(v).every(k=>['id','operatorId','targetTenantId','action','reason','beforeStatus','afterStatus','createdAt'].includes(k))&&id(v.id)&&id(v.operatorId)&&id(v.targetTenantId)&&(!target||v.targetTenantId===target)&&typeof v.reason==='string'&&v.reason.length>=5&&v.reason.length<=1000&&date(v.createdAt)&&(v.action==='SUSPEND'?v.beforeStatus==='ACTIVE'&&v.afterStatus==='SUSPENDED':v.action==='RESUME'?v.beforeStatus==='SUSPENDED'&&v.afterStatus==='ACTIVE':v.action==='ONBOARD'?v.beforeStatus==='NONE'&&v.afterStatus==='PROVISIONING':v.action==='ACTIVATE'?v.beforeStatus==='PROVISIONING'&&v.afterStatus==='ACTIVE':v.action==='PROVISION'?v.beforeStatus==='PENDING_SETUP'&&v.afterStatus==='PROVISIONED':v.action==='OWNER_INVITE'&&v.beforeStatus==='PENDING_SETUP'&&v.afterStatus==='INVITED');}
export type ShopIntake={name:string;slug:string;ownerName:string;ownerEmail:string;branchName:string;reason:string};
export type ShopOnboarding={id:string;targetTenantId:string;operatorId:string;ownerName:string;ownerEmail:string;branchName:string;state:'PENDING_SETUP';createdAt:string};
const email=(v:unknown)=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const name=(v:unknown)=>typeof v==='string'&&!!v.trim()&&v.length<=150;
export function validShopIntake(v:unknown):v is ShopIntake{return obj(v)&&Object.keys(v).length===6&&name(v.name)&&name(v.ownerName)&&name(v.branchName)&&email(v.ownerEmail)&&typeof v.slug==='string'&&v.slug.length>=3&&v.slug.length<=80&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.slug)&&!['platform','api','admin','shops','login','billing','support','system'].includes(v.slug)&&typeof v.reason==='string'&&v.reason.trim().length>=5&&v.reason.length<=1000;}
export function validShopOnboarding(v:unknown,target:string):v is ShopOnboarding{return obj(v)&&Object.keys(v).every(k=>['id','targetTenantId','operatorId','ownerName','ownerEmail','branchName','state','createdAt'].includes(k))&&id(v.id)&&v.targetTenantId===target&&id(v.operatorId)&&name(v.ownerName)&&name(v.branchName)&&email(v.ownerEmail)&&v.state==='PENDING_SETUP'&&date(v.createdAt);}
export function validShopIntakeResult(v:unknown,body:ShopIntake):v is {shop:PlatformShop;onboarding:ShopOnboarding}{return obj(v)&&validPlatformShop(v.shop)&&v.shop.name===body.name&&v.shop.slug===body.slug&&v.shop.status==='PROVISIONING'&&!v.shop.isolationReady&&validShopOnboarding(v.onboarding,v.shop.id)&&v.onboarding.ownerName===body.ownerName&&v.onboarding.ownerEmail===body.ownerEmail.toLowerCase()&&v.onboarding.branchName===body.branchName;}
export function validPlatformPage<T>(v:unknown,page:number,validate:(row:unknown)=>row is T):v is PlatformPage<T>{return obj(v)&&Array.isArray(v.data)&&validCatalogPage({data:v.data,meta:v.pagination},page,validate);}

export function validOperatorStatusCommand(v: unknown): boolean {
 return obj(v) && Object.keys(v).length === 3 && (v.status === 'ACTIVE' || v.status === 'DISABLED') &&
  date(v.expectedUpdatedAt) && typeof v.reason === 'string' && v.reason.trim().length >= 5 && v.reason.length <= 1000;
}

export function validOperatorCapabilitiesCommand(v: unknown): boolean {
 return obj(v) && Object.keys(v).length === 3 && date(v.expectedUpdatedAt) &&
  typeof v.reason === 'string' && v.reason.trim().length >= 5 && v.reason.length <= 1000 &&
  Array.isArray(v.capabilities) && v.capabilities.length <= platformCaps.length &&
  new Set(v.capabilities).size === v.capabilities.length &&
  v.capabilities.every(value => platformCaps.includes(value));
}

export function validOperatorCreateCommand(v: unknown): boolean {
 return obj(v) && Object.keys(v).length === 3 &&
  typeof v.username === 'string' && v.username.trim().length >= 1 && v.username.length <= 128 &&
  typeof v.reason === 'string' && v.reason.trim().length >= 5 && v.reason.length <= 1000 &&
  Array.isArray(v.capabilities) && v.capabilities.length >= 1 && v.capabilities.length <= platformCaps.length &&
  new Set(v.capabilities).size === v.capabilities.length &&
  v.capabilities.every(value => value !== 'platform:operators:manage' && platformCaps.includes(value));
}

export function validSupportCommand(action: string, v: unknown): boolean {
 return obj(v) && Object.keys(v).length===2 && typeof v.reason==='string' &&
  v.reason.trim().length>=5 && v.reason.length<=1000 &&
  (action==='grant' ? typeof v.minutes==='number' && Number.isInteger(v.minutes) && v.minutes>=15 && v.minutes<=120 :
   action==='revoke' && typeof v.grantId==='string' && /^[0-9a-f-]{36}$/i.test(v.grantId));
}
