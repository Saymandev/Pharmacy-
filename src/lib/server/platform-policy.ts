export function platformTarget(path:string[],method:string,config={enabled:process.env.PLATFORM_ADMIN_PREVIEW_ENABLED,writes:process.env.PLATFORM_ADMIN_WRITES_ENABLED,base:process.env.PLATFORM_BACKEND_API_URL,passwordTransfer:process.env.OWNER_PASSWORD_TRANSFER_ENABLED}):string|null{
 if(config.enabled!=='true'||!config.base)return null;const id=(s:string)=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(s);
 const read=method==='GET'&&(path.length===1&&['session','overview','shops','audit','operators','billing-requests'].includes(path[0])||path.length===2&&path[0]==='shops'&&id(path[1])||path.length===3&&path[0]==='shops'&&id(path[1])&&['onboarding','owner-invitations','setup-readiness','activation-check','contact','owner-access'].includes(path[2])||path.length===4&&path[0]==='shops'&&id(path[1])&&path[2]==='profile-name'&&path[3]==='events');
 const roles=path.length===1&&path[0]==='roles'&&(method==='GET'||config.writes==='true'&&method==='POST');
 const operatorInvite=path[0]==='operator-invitations'&&(
  path.length===1&&(method==='GET'||method==='POST'&&config.writes==='true')||
  config.writes==='true'&&method==='POST'&&path.length===3&&/^[0-9a-f-]{36}$/i.test(path[1])&&path[2]==='revoke'
 );
 const revokeInvite=config.writes==='true'&&method==='POST'&&path.length===5&&path[0]==='shops'&&id(path[1])&&path[2]==='owner-invitations'&&id(path[3])&&path[4]==='revoke';
 const commercialRead=method==='GET'&&(path.length===1&&['plans','subscriptions'].includes(path[0])||path[0]==='shops'&&id(path[1])&&path[2]==='subscription'&&(path.length===3||path.length===4&&path[3]==='events'));
 const commercialWrite=config.writes==='true'&&(path[0]==='plans'&&(method==='POST'&&path.length===1||method==='PATCH'&&path.length===2&&id(path[1])||method==='POST'&&path.length===3&&id(path[1])&&path[2]==='status')||method==='POST'&&path[0]==='shops'&&id(path[1])&&path[2]==='subscription'&&(path.length===3||path.length===4&&['change','renew','cancel','extend','unschedule'].includes(path[3])));
 const write=config.writes==='true'&&(method==='PATCH'&&path.length===3&&path[0]==='operators'&&id(path[1])&&['status','capabilities'].includes(path[2])||method==='PATCH'&&path.length===3&&path[0]==='shops'&&id(path[1])&&['status','profile-name','contact'].includes(path[2])||method==='POST'&&(path.length===1&&['shops','operators'].includes(path[0])||path.length===3&&path[0]==='shops'&&id(path[1])&&['owner-invitations','provision','activate'].includes(path[2])));
 const billingRead=method==='GET'&&path.length===2&&path[0]==='billing-ledger'&&['invoices','payments','credits','refunds','allocations','reconciliation'].includes(path[1])||method==='GET'&&path[0]==='shops'&&id(path[1])&&(path[2]==='billing-requests'&&path.length===3||path[2]==='billing'&&(path.length===3||path.length===5&&['invoices','proofs'].includes(path[3])&&id(path[4])));
 const billingWrite=config.writes==='true'&&method==='POST'&&path[0]==='shops'&&id(path[1])&&path[2]==='billing'&&(path.length===4&&['invoices','payments','allocations','refunds','change-preview'].includes(path[3])||path.length===6&&id(path[4])&&(path[3]==='invoices'&&['edit','issue','void','credit','settle','unsettle'].includes(path[5])||path[3]==='payments'&&['decision','reverse','proofs'].includes(path[5])||path[3]==='allocations'&&path[5]==='release'||path[3]==='refunds'&&path[5]==='decision'||path[3]==='credits'&&['apply','return'].includes(path[5])));
 const entitlementsRead=method==='GET'&&(path.length===1&&path[0]==='addons'||path.length===3&&path[0]==='shops'&&id(path[1])&&path[2]==='entitlements');
 const entitlementsWrite=config.writes==='true'&&(path[0]==='addons'&&(path.length===1&&method==='POST'||path.length===2&&id(path[1])&&method==='PATCH'||path.length===3&&id(path[1])&&path[2]==='status'&&method==='POST')||path[0]==='shops'&&id(path[1])&&path[2]==='addons'&&method==='POST'&&(path.length===3||path.length===5&&id(path[3])&&path[4]==='cancel'));
 const medicineMasterRead=method==='GET'&&path[0]==='medicine-master'&&(
  path.length===2&&['catalog','access-requests','clinical-drafts','verification','research-uploads'].includes(path[1])||
  path.length===3&&path[1]==='research-uploads'&&path[2]==='coverage'||
  path.length===3&&path[1]==='clinical-drafts'&&(path[2]==='export'||id(path[2]))||
   path.length===4&&path[1]==='verification'&&id(path[2])&&path[3]==='prices');
 const medicineMasterWrite=config.writes==='true'&&method==='POST'&&path[0]==='medicine-master'&&(
  path.length===2&&path[1]==='import'||
  path.length===3&&path[1]==='research-uploads'&&['import','approve-localization','approve-localization-batch'].includes(path[2])||
  path.length===3&&path[1]==='clinical-drafts'&&path[2]==='import'||
  path.length===4&&path[1]==='clinical-drafts'&&id(path[2])&&['decision','source-check'].includes(path[3])||
  path.length===4&&path[1]==='access-requests'&&id(path[2])&&path[3]==='decision'||
   path.length===3&&path[1]==='verification'&&path[2]==='bulk-prices'||
   path.length===4&&path[1]==='verification'&&id(path[2])&&['registry-check','prices'].includes(path[3])||
   path.length===5&&path[1]==='verification'&&path[2]==='prices'&&id(path[3])&&path[4]==='decision');
 const customizationRead=method==='GET'&&path.length===1&&path[0]==='customization-catalog';
 const customizationWrite=config.writes==='true'&&method==='POST'&&(path.length===1&&path[0]==='customization-catalog'||path.length===3&&path[0]==='customization-catalog'&&id(path[1])&&path[2]==='status');
 const operationsRead=method==='GET'&&path.length===2&&path[0]==='operations'&&path[1]==='notifications';
 const operationsWrite=config.writes==='true'&&method==='POST'&&path[0]==='operations'&&path[1]==='notifications'&&(path.length===3&&['scan','announcement-preview','announcements'].includes(path[2])||path.length===4&&id(path[2])&&path[3]==='retry');
 const support=path[0]==='shops'&&id(path[1])&&path[2]==='support-access'&&(
  method==='GET'&&(path.length===3||path.length===5&&id(path[3])&&path[4]==='diagnostics')||
  config.writes==='true'&&method==='POST'&&path.length===4&&['grant','revoke'].includes(path[3])
 );
 const review=config.writes==='true'&&method==='POST'&&path.length===5&&path[0]==='shops'&&id(path[1])&&path[2]==='billing-requests'&&id(path[3])&&path[4]==='review';
 const planApproval=config.writes==='true'&&method==='POST'&&path.length===5&&path[0]==='shops'&&id(path[1])&&path[2]==='billing-requests'&&id(path[3])&&path[4]==='approve-plan';
 const requestDetail=method==='GET'&&path.length===4&&path[0]==='shops'&&id(path[1])&&path[2]==='billing-requests'&&id(path[3]);
 const requestProof=method==='GET'&&path[0]==='shops'&&id(path[1])&&(path.length===5&&path[2]==='billing-requests'&&id(path[3])&&path[4]==='proofs'||path.length===4&&['billing-request-proofs','billing-change-quotes'].includes(path[2])&&id(path[3]));
 const ownerReview=path[0]==='shops'&&id(path[1])&&path[2]==='owner-change-requests'&&(path.length===3&&(method==='GET'||method==='POST'&&config.writes==='true')||path.length===5&&id(path[3])&&method==='POST'&&config.writes==='true'&&(path[4]==='decisions'||path[4]==='execute'&&config.passwordTransfer==='true'));
 if(!roles&&!operatorInvite&&!support&&!read&&!write&&!revokeInvite&&!commercialRead&&!commercialWrite&&!billingRead&&!billingWrite&&!entitlementsRead&&!entitlementsWrite&&!medicineMasterRead&&!medicineMasterWrite&&!customizationRead&&!customizationWrite&&!operationsRead&&!operationsWrite&&!review&&!planApproval&&!requestDetail&&!requestProof&&!ownerReview)return null;try{const base=new URL(config.base);if(!['https:','http:'].includes(base.protocol)||base.username||base.password||base.hash||base.search||!base.pathname.replace(/\/$/,'').endsWith('/platform'))return null;return `${base.toString().replace(/\/$/,'')}/${path.map(encodeURIComponent).join('/')}`;}catch{return null;}
}
