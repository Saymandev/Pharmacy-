import {validOwnerChangeId} from '../../features/platform/owner-change-consent-policy.ts';
/** Existing restricted identity backend origin, never a caller-controlled destination. */
export function ownerChangeConsentTarget(path:string[],method:string,config={enabled:process.env.OWNER_INVITATION_PREVIEW_ENABLED,base:process.env.OWNER_INVITATION_BACKEND_API_URL}):string|null{
 if(config.enabled!=='true'||!config.base||!validOwnerChangeId(path[0])||!(method==='GET'&&path.length===1||method==='POST'&&path.length===2&&path[1]==='decision'))return null;
 try{const b=new URL(config.base);if(!['http:','https:'].includes(b.protocol)||b.username||b.password||b.search||b.hash||!b.pathname.replace(/\/$/,'').endsWith('/owner-invitations'))return null;
  b.pathname=b.pathname.replace(/\/owner-invitations\/?$/,'/owner-change-consents');return `${b.toString().replace(/\/$/,'')}/${path.map(encodeURIComponent).join('/')}`;
 }catch{return null;}
}
