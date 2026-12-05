'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {BookOpenCheck,Eye,ShieldCheck} from 'lucide-react';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {useLanguage} from '@/lib/i18n/language-provider';
import {createWorkspaceClient} from './workspace-client';
import {
  canShowReviewedClinical,validMasterAccess,validMasterPage,validMasterRecord,
  masterFilterDefaults,type MasterFilters,
  type MasterAccess,type MasterPage,type MasterRecord,
} from '../medicine-master/contract';
import {MasterFilterBar} from '../medicine-master/master-filter-bar';
import {MasterRecordDialog} from '../medicine-master/master-record-dialog';
import '../medicine-master/master-workspace.css';

type Client=ReturnType<typeof createWorkspaceClient>;
const reasonDefault='We would like access to the basic Medicine Master reference catalog for our pharmacy.';
const sentence=(error:unknown)=>error instanceof Error?error.message:'Medicine reference is currently unavailable.';

export function TenantMedicineMaster({tenantId,canRequest}:{tenantId:string;canRequest:boolean}){
  const {t}=useLanguage();
  const client=useRef<Client|null>(null),live=useRef(false);
  const [access,setAccess]=useState<MasterAccess|null>(null),[page,setPage]=useState(1);
  const [catalog,setCatalog]=useState<MasterPage<MasterRecord>|null>(null);
  const [filters,setFilters]=useState<MasterFilters>({...masterFilterDefaults});
  const [activeFilters,setActiveFilters]=useState<MasterFilters>({...masterFilterDefaults});
  const [reason,setReason]=useState(reasonDefault),[saving,setSaving]=useState(false);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [selected,setSelected]=useState<MasterRecord|null>(null),[revision,setRevision]=useState(0);

  const load=useCallback(async(transport:Client,pageNumber:number,query:MasterFilters)=>{
    const status=await transport.medicineMasterAccess();
    if(!validMasterAccess(status))throw new Error('Medicine access status could not be verified.');
    if(!live.current||client.current!==transport)return;
    setAccess(status);
    if(status.allowed){
      const result=await transport.medicineMasterCatalog(pageNumber,query);
      if(!validMasterPage(result,validMasterRecord))throw new Error('Medicine reference response could not be verified.');
      if(live.current&&client.current===transport)setCatalog(result);
    }else {setCatalog(null);setSelected(null);}
  },[]);
  useEffect(()=>{
    const transport=createWorkspaceClient(tenantId,sessionBoundary.capture().signal);
    client.current=transport;live.current=true;
    queueMicrotask(()=>{if(client.current!==transport)return;setLoading(true);setError('');setCatalog(null);void load(transport,page,activeFilters)
      .catch(cause=>{if(live.current&&client.current===transport)setError(sentence(cause));})
      .finally(()=>{if(live.current&&client.current===transport)setLoading(false);});});
    return()=>{live.current=false;client.current=null;transport.dispose();};
  },[tenantId,page,activeFilters,revision,load]);

  // Revalidate the catalog when returning to this tab, including publication revocations.
  useEffect(()=>{
    const refresh=()=>{if(document.visibilityState==='visible'){setSelected(null);setRevision(n=>n+1);}};
    document.addEventListener('visibilitychange',refresh);
    return()=>document.removeEventListener('visibilitychange',refresh);
  },[]);

  function applyFilters(next:MasterFilters){setFilters(next);setPage(1);setSelected(null);setActiveFilters(next);}
  async function syncBangla(){
    if(!canRequest||saving||!client.current||!access?.allowed)return;
    setSaving(true);setError('');setNotice('');
    try{
      const data=await client.current.medicineMasterSyncBangla(crypto.randomUUID()) as {updated:number;mayHaveMore:boolean};
      if(!Number.isInteger(data.updated)||data.updated<0)throw Error('Invalid synchronization result');
      setNotice(`Updated ${data.updated} linked medicines. Existing Bengali names, stock and prices were preserved.${data.mayHaveMore?' Run sync again for remaining eligible records.':''}`);
    }catch(cause){setError(sentence(cause));}finally{setSaving(false);}
  }
  async function requestAccess(event:FormEvent){
    event.preventDefault();if(!canRequest||saving||!client.current||!access||access.allowed||['PENDING','APPROVED'].includes(access.status)||reason.trim().length<10)return;
    setSaving(true);setError('');setNotice('');
    try{
      await client.current.medicineMasterRequest({reason:reason.trim()},crypto.randomUUID());
      const status=await client.current.medicineMasterAccess();
      if(!validMasterAccess(status))throw new Error('Request was submitted, but current status could not be verified. Refresh to check.');
      setAccess(status);setNotice('Your request has been sent to Super Admin for review.');
    }catch(cause){setError(sentence(cause));}
    finally{setSaving(false);}
  }

  return <section className="master-workspace" aria-label={t('Medicine reference library')}>
    <header className="master-hero"><div>
      <span className="master-eyebrow"><BookOpenCheck size={14} style={{verticalAlign:'middle'}}/> {t('Shop-approved medicine reference')}</span>
      <h2>{t('Medicine Reference')}</h2>
      <p>{t('A separate read-only reference library. It does not change medicines, inventory, batch stock, or sales prices in this shop.')}</p>
    </div><span className="master-pill"><ShieldCheck size={15}/>{t('Shop-specific approval')}</span></header>
    {notice&&<p role="status" className="master-notice">{t(notice)}</p>}
    {error&&<p role="alert" className="master-notice">{t(error)} <button type="button" onClick={()=>setRevision(n=>n+1)}>{t('Retry')}</button></p>}
    {loading&&<div className="master-card"><p role="status" className="master-muted">{t('Checking Medicine Master access…')}</p></div>}
    {!loading&&access&&!access.allowed&&<div className="master-card">
      <h3>{t('Access requires Super Admin approval')}</h3>
      <span className="master-pill" data-status={access.status.toLowerCase()}>{access.status.replaceAll('_',' ')}</span>
      <p className="master-muted">{access.status==='PENDING'?t('Your request is waiting for Super Admin review.'):
        access.status==='REVOKED'?t('Access was revoked. Contact the platform operator for review.'):
        access.status==='REJECTED'?t('Your previous request was rejected. You may submit a new request.'):
        t('Ask Super Admin to enable the Medicine Reference library for this shop.')}</p>
      {canRequest&&!['PENDING','APPROVED'].includes(access.status)&&<form className="master-request-form" onSubmit={event=>void requestAccess(event)}>
        <label htmlFor="medicine-master-request-reason">{t('Reason for requesting access')}</label>
        <textarea id="medicine-master-request-reason" value={reason} onChange={e=>setReason(e.target.value)} minLength={10} maxLength={1000} required/>
        <button type="submit" disabled={saving||reason.trim().length<10}>{t(saving?'Submitting…':'Request access')}</button>
      </form>}
      {!canRequest&&<p className="master-notice">{t('Only a shop owner with write access can request this feature.')}</p>}
    </div>}
    {!loading&&access?.allowed&&<div className="master-card">
      <div className="master-pagination"><h3>{t('Medicine reference catalog')}</h3><button type="button" disabled={loading} onClick={()=>{setSelected(null);setRevision(n=>n+1);}}>{t('Refresh reference data')}</button></div>
      <p className="master-muted">{t('Basic medicine identity fields are available for approved shops. Clinical instructions appear only after professional review. Confirm the actual product label and registration before purchase.')}</p>
      {canRequest&&<div className="master-card"><h3>{t('Sync reviewed Bengali names')}</h3><p className="master-muted">Fill empty Bengali brand and generic names for up to 100 already-linked medicines. Existing local names, stock and prices stay unchanged.</p><button type="button" disabled={saving||loading} onClick={()=>void syncBangla()}>{saving?'Synchronizing…':'Sync missing Bengali names'}</button></div>}
      <MasterFilterBar value={filters} onChange={setFilters} onApply={applyFilters} loading={loading} totalItems={catalog?.pagination.totalItems} approximateSearch={catalog?.approximateSearch}/>
      <div className="master-table-wrap"><table className="master-table"><thead><tr><th>{t('Medicine')}</th><th>{t('Generic')}</th><th>{t('Form and strength')}</th><th>{t('Manufacturer')}</th><th>{t('Reference price')}</th><th>{t('Details')}</th></tr></thead>
        <tbody>{catalog?.data.map(row=><tr key={row.id}>
          <td><strong>{row.brandName}</strong>{row.localizedNames?.brandName&&<small lang="bn">{row.localizedNames.brandName}</small>}<small>{row.sourceDar} · {row.usageScope}</small>{!canShowReviewedClinical(row)&&<small>{t('Basic reference · Clinical review pending')}</small>}</td><td>{row.genericName??'—'}{row.localizedNames?.genericName&&<small lang="bn">{row.localizedNames.genericName}</small>}</td><td>{[row.strength,row.dosageForm].filter(Boolean).join(' · ')||'—'}</td><td>{row.manufacturer}{row.localizedNames?.manufacturer&&<small lang="bn">{row.localizedNames.manufacturer}</small>}</td>
          <td>{(row.reviewedReferencePrices??[]).map(p=><div key={p.evidenceId}><strong>৳{Number(p.amountBdt).toFixed(2)}</strong> / {t(p.priceBasis==='UNIT'?'Unit':'Pack')}<small>{p.packDescription} · {p.sourceType==='DGDA_PRICE_OBSERVATION'?t('Historical observation, not certified MRP'):t('Reviewed reference, not POS price')}</small><small>{p.observedDate??p.effectiveDate}</small></div>)}
            {(row.historicalReferencePrices??[]).map(p=><div key={p.evidenceId}><strong>৳{Number(p.amountBdt).toFixed(2)}</strong><small>{t('Historical amount · Unit/pack unknown · Not MRP')}</small><small>{t('Observed')}: {p.observedDate}</small></div>)}
            {!row.reviewedReferencePrices?.length&&!row.historicalReferencePrices?.length&&<small>{t('No published reference price')}</small>}
          </td>
          <td><button type="button" className="master-view-button" aria-haspopup="dialog" aria-label={`${t('View details')}: ${row.brandName}`} onClick={()=>setSelected(row)}><Eye size={15} aria-hidden="true"/> {t('View')}</button></td>
        </tr>)}</tbody></table></div>
      {catalog?.data.length===0&&<p className="master-muted">{t('No reference medicines matched this search.')}</p>}
      <div className="master-pagination"><button type="button" disabled={page<=1} onClick={()=>{setSelected(null);setPage(n=>n-1);}}>{t('Previous')}</button><span>{page} / {Math.max(1,catalog?.pagination.totalPages??1)}</span><button type="button" disabled={page>=(catalog?.pagination.totalPages??1)} onClick={()=>{setSelected(null);setPage(n=>n+1);}}>{t('Next')}</button></div>
    </div>}
    {access?.allowed&&selected&&<MasterRecordDialog record={selected} onClose={()=>setSelected(null)}/>}
  </section>;
}
