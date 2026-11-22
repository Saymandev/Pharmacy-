import {validOwnerChangeId} from '../../features/platform/owner-change-consent-policy.ts';
/** Identity-bound password step-up. Never let a request select the upstream host. */
export function ownerPasswordConfirmationTarget(requestId:string,config={enabled:process.env.OWNER_PASSWORD_TRANSFER_ENABLED,base:process.env.OWNER_INVITATION_BACKEND_API_URL}):string|null{
 if(config.enabled!=='true'||!config.base||!validOwnerChangeId(requestId))return null;
 try{
  const b=new URL(config.base);
  if(!['https:','http:'].includes(b.protocol)||b.username||b.password||b.search||b.hash||!b.pathname.replace(/\/$/,'').endsWith('/api/v1/owner-invitations'))return null;
  if(b.protocol==='http:'&&!['127.0.0.1','localhost'].includes(b.hostname))return null;
  b.pathname=b.pathname.replace(/\/owner-invitations\/?$/,'/auth/owner-transfers/'+encodeURIComponent(requestId)+'/password-confirm');
  return b.toString();
 }catch{return null;}
}
export function validOwnerPasswordCommand(v:unknown):v is {currentPassword:string;confirm:true}{
 return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===2&&'currentPassword'in v&&typeof v.currentPassword==='string'&&v.currentPassword.length>=1&&v.currentPassword.length<=72&&'confirm'in v&&v.confirm===true;
}
