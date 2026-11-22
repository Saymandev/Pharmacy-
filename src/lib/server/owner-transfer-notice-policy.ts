/** Keep this identity-only backend endpoint pinned to the already configured service. */
export function ownerTransferNoticeTarget(path:string[],method:string,config={
 enabled:process.env.OWNER_TRANSFER_NOTIFICATIONS_ENABLED,
 base:process.env.OWNER_INVITATION_BACKEND_API_URL,
}):string|null{
 if(config.enabled!=='true'||!config.base||!((method==='GET'&&path.length===0)||(method==='POST'&&path.length===1&&path[0]==='socket-ticket')))return null;
 try{
  const url=new URL(config.base);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||!url.pathname.replace(/\/$/,'').endsWith('/owner-invitations'))return null;
  // HTTP is allowed only for a local development backend.
  if(url.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))return null;
  url.pathname=url.pathname.replace(/\/owner-invitations\/?$/,'/owner-transfer-notifications')+(path.length?'/socket-ticket':'');
  return url.toString().replace(/\/$/,'');
 }catch{return null;}
}
