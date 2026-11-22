"use client";
import {useEffect,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {DataSkeleton} from '@/components/ui/skeleton';
import {createPlatformClient} from './platform-client';
import {validPlatformAudit,validPlatformPage,type PlatformAudit,type PlatformPage} from './platform-policy';
import './platform-audit-directory.css';

export function PlatformAuditDirectory({canOpenShop,onOpenShop}:{canOpenShop:boolean;onOpenShop:(id:string)=>void}){
 const {t,language}=useLanguage();
 const [filter,setFilter]=useState(''),[target,setTarget]=useState(''),[page,setPage]=useState(1),[revision,setRevision]=useState(0);
 const [data,setData]=useState<PlatformPage<PlatformAudit>|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;const client=createPlatformClient(sessionBoundary.capture().signal);
  queueMicrotask(()=>{if(!active)return;setLoading(true);setData(null);setError('');
   void client.auditDirectory(page,target).then(value=>{
    if(!active)return;
    if(!validPlatformPage(value,page,(row):row is PlatformAudit=>validPlatformAudit(row,target||undefined)))throw new Error('Platform audit directory could not be verified.');
    setData(value);
   }).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Platform audit directory could not be loaded.');}).finally(()=>{if(active)setLoading(false);});
  });return()=>{active=false;client.dispose();};
 },[page,target,revision]);
 function apply(e:FormEvent){e.preventDefault();const next=filter.trim();if(next&&!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(next)){setError('Enter a valid shop ID or clear the filter.');return;}setPage(1);setTarget(next);setRevision(v=>v+1);}
 return <section className="platform-audit-directory" aria-label={t('Platform audit directory')}>
  <div className="platform-section-heading"><div><h2>{t('All-shop security activity')}</h2><p>{t('Platform security events across shops, newest first. Business records are not included.')}</p></div><button type="button" onClick={()=>setRevision(v=>v+1)}>{t('Refresh audit')}</button></div>
  <form className="platform-audit-filter" onSubmit={apply}><label>{t('Filter by exact shop ID')}<input value={filter} maxLength={128} placeholder={t('Leave empty for all shops')} onChange={e=>setFilter(e.target.value)}/></label><button type="submit">{t('Apply filter')}</button><button type="button" onClick={()=>{setFilter('');setTarget('');setPage(1);setRevision(v=>v+1);}}>{t('Clear filter')}</button></form>
  {target&&<p className="platform-audit-target">{t('Showing shop ID')}: <code>{target}</code></p>}
  {error&&<p role="alert">{t(error)}</p>}
  {loading?<DataSkeleton rows={5}>{t('Loading security activity…')}</DataSkeleton>:data&&<><p>{t('Audit events')}: {data.pagination.totalItems}</p><ol className="platform-audit-directory-list">{data.data.map(row=><li key={row.id}>
   <div><strong>{t(row.action)}</strong><time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time></div>
   <p>{row.reason}</p><dl><div><dt>{t('Shop ID')}</dt><dd><code>{row.targetTenantId}</code></dd></div><div><dt>{t('Operator ID')}</dt><dd><code>{row.operatorId}</code></dd></div><div><dt>{t('Status change')}</dt><dd>{t(row.beforeStatus)} → {t(row.afterStatus)}</dd></div></dl>
   {canOpenShop&&<button type="button" onClick={()=>onOpenShop(row.targetTenantId)}>{t('Open shop')}</button>}
  </li>)}</ol>{!data.data.length&&<p>{t('No security activity matches this filter.')}</p>}<nav aria-label={t('Audit pages')}><button type="button" disabled={!data.pagination.hasPreviousPage} onClick={()=>setPage(p=>p-1)}>{t('Previous')}</button><span>{page} / {Math.max(1,data.pagination.totalPages)}</span><button type="button" disabled={!data.pagination.hasNextPage} onClick={()=>setPage(p=>p+1)}>{t('Next')}</button></nav></>}
 </section>;
}
