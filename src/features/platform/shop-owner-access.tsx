"use client";
import {useEffect,useState} from 'react';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createPlatformClient} from './platform-client';
import {validShopOwnerAccess,type ShopOwnerAccess} from './platform-policy';

export function ShopOwnerAccess({target}:{target:string}){
 const {t,language}=useLanguage(),[value,setValue]=useState<ShopOwnerAccess|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[version,setVersion]=useState(0);
 useEffect(()=>{let active=true;const client=createPlatformClient(sessionBoundary.capture().signal);queueMicrotask(()=>{if(!active)return;setLoading(true);setValue(null);setError('');void client.shopOwnerAccess(target).then(data=>{if(!active)return;if(!validShopOwnerAccess(data,target))throw new Error('Owner access response could not be verified.');setValue(data);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Owner access could not be loaded.');}).finally(()=>{if(active)setLoading(false);});});return()=>{active=false;client.dispose();};},[target,version]);
 return <section className="platform-onboarding-summary" aria-label={t('Current owner access')}><h3>{t('Current owner access')}</h3><p>{t('Current authority is shown separately from historical invitation acceptances. Membership checks are not a live login test.')}</p>
 {error&&<p role="alert">{t(error)}</p>}{loading?<DataSkeleton rows={2}>{t('Loading…')}</DataSkeleton>:value?<>
 <p>{t('Shop security status')}: <strong>{t(value.shopStatus)}</strong> · {t('Isolation readiness')}: {t(value.isolationReady?'Ready':'Not ready')}</p>
 <h4>{t('Authoritative current owner')}</h4>
 <p>{t('Authority basis')}: <strong>{t(value.authoritySource==='CANONICAL'?'Recorded owner handover':value.authoritySource==='ACCEPTANCE'?'Original accepted owner':'Unresolved owner identity')}</strong></p>
 {value.currentOwner?(()=>{const account=value.currentOwner,m=account.membership,eligible=value.shopStatus==='ACTIVE'&&value.isolationReady&&account.identityActive&&m?.status==='ACTIVE'&&m.allBranches&&m.systemRole&&m.roleName==='Shop owner';return <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] p-4">
  <strong>{account.fullName} ({account.username})</strong>
  <p>{t('Current owner account ID')}: <code>{account.userId}</code></p>
  <p>{t('Account status')}: <strong>{t(account.identityActive?'Enabled':'Disabled')}</strong></p>
  <p>{t('Current membership')}: <strong>{m?t(m.status):t('No membership')}</strong>{m&&<> · {t('Role')}: {m.roleName} · {t(m.allBranches?'All branches':'Restricted branches')}</>}</p>
  {m&&<p>{t('Membership updated')}: {new Date(m.updatedAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</p>}
  <p role="status">{t(eligible?'Required access conditions appear satisfied; login remains unverified.':'Owner access conditions are not all satisfied; review before any action.')}</p>
  {m&&!m.systemRole&&<p role="status">{t('Owner membership is not assigned a system role. Review the role before treating it as ownership.')}</p>}
 </div>;})():value.shopStatus==='PROVISIONING'?<p role="status">{t('No owner has accepted an invitation for this pending shop yet.')}</p>:<p role="alert">{t('No unambiguous current owner is recorded. Reconcile ownership before taking action.')}</p>}
 <details className="shops-history"><summary>{t('Historical owner invitation acceptances')} ({value.acceptedCount.toLocaleString(language==='bn'?'bn-BD':'en-BD')})</summary>
 <p>{t('Acceptance history is not current ownership authority after a handover.')}</p>
 {value.acceptedAccounts.length===0?<p>{t('No accepted owner account found. An onboarding contact does not prove owner access.')}</p>:<ul className="platform-audit-list">{value.acceptedAccounts.map(account=>{
  const m=account.membership;
  return <li key={account.userId}><strong>{account.fullName} ({account.username})</strong><p>{t('Accepted account ID')}: <code>{account.userId}</code></p>
   <p>{t('Accepted at')}: {new Date(account.acceptedAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</p>
   <p>{t('Historical account status')}: <strong>{t(account.identityActive?'Enabled':'Disabled')}</strong></p>
   <p>{t('Current membership')}: <strong>{m?t(m.status):t('No membership')}</strong>{m&&<> · {t('Role')}: {m.roleName} · {t(m.allBranches?'All branches':'Restricted branches')}</>}</p>
   {account.userId===value.currentOwner?.userId?<p>{t('This historical account is also the authoritative current owner.')}</p>:<p>{t('Historical acceptance only — not the authoritative current owner.')}</p>}
  </li>;
 })}</ul>}
 {value.acceptedCount>value.acceptedAccounts.length&&<p role="status">{t('Only the 20 latest accepted accounts are shown. A full audit is required.')}</p>}
 </details>
 </>:null}
 <div className="platform-actions"><button type="button" disabled={loading} onClick={()=>setVersion(v=>v+1)}>{t('Reload owner access')}</button></div>
 <p>{t('Owner membership changes are protected. A verified handoff and recovery workflow is required before any Super Admin transfer or revocation.')}</p>
 </section>;
}
