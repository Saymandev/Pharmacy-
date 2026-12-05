'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {Database,Eye,ShieldCheck} from 'lucide-react';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {useLanguage} from '@/lib/i18n/language-provider';
import {createCommercialClient} from './commercial-client';
import {
  validMasterPage,validMasterRecord,validMasterRequest,
  masterCatalogQuery,masterFilterDefaults,type MasterFilters,
  type MasterPage,type MasterRecord,type MasterAccessRequest,
} from '../medicine-master/contract';
import {MasterFilterBar} from '../medicine-master/master-filter-bar';
import {MedicineMasterImportWorkspace} from '../medicine-master/import-workspace';
import {MedicineClinicalWorkspace} from '../medicine-master/clinical-workspace';
import {MedicineVerificationWorkspace} from '../medicine-master/verification-workspace';
import {MasterRecordDialog} from '../medicine-master/master-record-dialog';
import '../medicine-master/master-workspace.css';

type Tab='catalog'|'requests'|'import'|'clinical'|'verification';
type Client=ReturnType<typeof createCommercialClient>;
const fallback=(error:unknown)=>error instanceof Error?error.message:'Medicine Master could not be loaded.';
const statusOf=(value:string)=>value.toLowerCase();
const fmt=(value:string)=>new Date(value).toLocaleDateString('en-BD',{timeZone:'Asia/Dhaka'});

export function PlatformMedicineMasterWorkspace({canManage,blocked}:{canManage:boolean;blocked:boolean}){
  const {t}=useLanguage();
  const client=useRef<Client|null>(null),live=useRef(false);
  const [tab,setTab]=useState<Tab>('catalog'),[page,setPage]=useState(1);
  const [filters,setFilters]=useState<MasterFilters>({...masterFilterDefaults});
  const [activeFilters,setActiveFilters]=useState<MasterFilters>({...masterFilterDefaults});
  const [catalog,setCatalog]=useState<MasterPage<MasterRecord>|null>(null);
  const [requests,setRequests]=useState<MasterPage<MasterAccessRequest>|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [revision,setRevision]=useState(0);
  const [selected,setSelected]=useState<MasterRecord|null>(null),[decisionId,setDecisionId]=useState('');
  const [reason,setReason]=useState(''),[saving,setSaving]=useState(false);
  const [reviewSearch,setReviewSearch]=useState('');

  const reload=useCallback(async(transport:Client,activeTab:Tab,activePage:number,query:MasterFilters)=>{
    if(activeTab==='import'||activeTab==='clinical'||activeTab==='verification')return;
    if(activeTab==='catalog'){
      const data=await transport.request<unknown>('medicine-master/catalog?'+masterCatalogQuery(activePage,query,true));
      if(!validMasterPage(data,validMasterRecord))throw new Error('Catalog response did not pass validation.');
      if(live.current&&client.current===transport)setCatalog(data);
    }else{
      const data=await transport.request<unknown>('medicine-master/access-requests?'+new URLSearchParams({page:String(activePage),limit:'20'}));
      if(!validMasterPage(data,validMasterRequest))throw new Error('Access request response did not pass validation.');
      if(live.current&&client.current===transport)setRequests(data);
    }
  },[]);
  useEffect(()=>{
    const transport=createCommercialClient(sessionBoundary.capture().signal);
    client.current=transport;live.current=true;
    queueMicrotask(()=>{if(client.current!==transport)return;setLoading(true);setError('');if(tab==='catalog')setCatalog(null);void reload(transport,tab,page,activeFilters)
      .catch(e=>{if(live.current&&client.current===transport)setError(fallback(e));})
      .finally(()=>{if(live.current&&client.current===transport)setLoading(false);});});
    return()=>{live.current=false;client.current=null;transport.dispose();};
  },[tab,page,activeFilters,revision,reload]);

  const list=tab==='catalog'?catalog:requests;
  function applyFilters(next:MasterFilters){setFilters(next);setPage(1);setActiveFilters(next);setSelected(null);}
  function changeTab(next:Tab){setSelected(null);setTab(next);setPage(1);setDecisionId('');setReason('');setNotice('');setError('');if(next==='verification')setReviewSearch('');}
  async function review(row:MasterAccessRequest,decision:'APPROVED'|'REJECTED'|'REVOKED'){
    if(!client.current||!canManage||blocked||saving||reason.trim().length<5)return;
    setSaving(true);setError('');setNotice('');
    try{
      await client.current.request('medicine-master/access-requests/'+encodeURIComponent(row.id)+'/decision',
        'POST',{decision,revision:row.revision,reason:reason.trim()},crypto.randomUUID());
      await reload(client.current,tab,page,activeFilters);
      setDecisionId('');setReason('');setNotice(`Access request ${decision.toLowerCase()} successfully.`);
    }catch(cause){setError(fallback(cause));}
    finally{setSaving(false);}
  }

  return <section className="master-workspace" aria-label={t('Medicine Master administration')}>
    <header className="master-hero">
      <div><span className="master-eyebrow"><Database size={13} style={{verticalAlign:'middle'}}/> {t('Central reference library')}</span>
        <h2>{t('Medicine Master')}</h2>
        <p>{t('Review medicine records centrally and approve access per shop. This is separate from shop stock, MRP and POS sales.')}</p>
      </div>
      <span className="master-pill"><ShieldCheck size={15}/>{t('Super Admin controlled')}</span>
    </header>
    <nav className="master-tabs" aria-label={t('Medicine Master sections')}>
      <button type="button" role="tab" aria-selected={tab==='catalog'} onClick={()=>changeTab('catalog')}>{t('Medicine database')}</button>
      <button type="button" role="tab" aria-selected={tab==='requests'} onClick={()=>changeTab('requests')}>{t('Shop access requests')}</button>
      {canManage&&<button type="button" role="tab" aria-selected={tab==='import'} onClick={()=>changeTab('import')}>{t('Import data')}</button>}
      <button type="button" role="tab" aria-selected={tab==='clinical'} onClick={()=>changeTab('clinical')}>{t('Clinical drafts')}</button>
      <button type="button" role="tab" aria-selected={tab==='verification'} onClick={()=>changeTab('verification')}>{t('Registry & prices')}</button>
    </nav>
    {notice&&<p className="master-notice" role="status">{t(notice)}</p>}
    {error&&<p className="master-notice" role="alert">{t(error)} <button type="button" onClick={()=>setRevision(r=>r+1)}>{t('Retry')}</button></p>}
    {tab==='import'?<MedicineMasterImportWorkspace disabled={blocked||!canManage}
      onImported={()=>{setTab('catalog');setRevision(r=>r+1);}}/>:tab==='clinical'?<MedicineClinicalWorkspace canManage={canManage} blocked={blocked}/>:tab==='verification'?<MedicineVerificationWorkspace canManage={canManage} blocked={blocked} initialSearch={reviewSearch}/>:<div className="master-card">
      {tab==='catalog'?<>
        <h3>{t('Reference medicine records')}</h3>
        <p className="master-muted">{t('After Super Admin approves a shop request, that shop can browse basic medicine identity fields. INTERNAL/PENDING records do not expose unreviewed clinical details.')}</p>
        <MasterFilterBar value={filters} onChange={setFilters} onApply={applyFilters} admin loading={loading} totalItems={catalog?.pagination.totalItems} approximateSearch={catalog?.approximateSearch}/>
        <div className="master-table-wrap"><table className="master-table"><thead><tr><th>{t('Medicine')}</th><th>{t('Generic / strength')}</th><th>{t('Manufacturer')}</th><th>{t('Review')}</th><th>{t('Details')}</th></tr></thead>
          <tbody>{catalog?.data.map(row=><tr key={row.id}><td><strong>{row.brandName}</strong>{row.localizedNames?.brandName&&<small lang="bn">{row.localizedNames.brandName}</small>}<small>{row.medicineSystem} · {row.usageScope} · {row.sourceDar}</small></td>
            <td>{row.genericName??'—'}{row.localizedNames?.genericName&&<small lang="bn">{row.localizedNames.genericName}</small>}<small>{[row.strength,row.dosageForm].filter(Boolean).join(' · ')}</small></td><td>{row.manufacturer}{row.localizedNames?.manufacturer&&<small lang="bn">{row.localizedNames.manufacturer}</small>}</td>
            <td><span className="master-pill" data-status={statusOf(row.publicationStatus)}>{row.publicationStatus}</span><small>{t('Rights')}: {row.rightsStatus} · {t('Clinical')}: {row.clinicalReviewStatus}</small></td>
            <td><button type="button" className="master-view-button" aria-haspopup="dialog" aria-label={`${t('View details')}: ${row.brandName}`} onClick={()=>setSelected(row)}><Eye size={15} aria-hidden="true"/> {t('View')}</button></td></tr>)}</tbody></table></div>
        {!loading&&catalog?.data.length===0&&<p className="master-muted">{t('No medicine records found.')}</p>}
      </>:<>
        <h3>{t('Shop access review')}</h3><p className="master-muted">{t('Only explicitly approved shops may browse the published reference catalog. Approval does not import medicines into inventory.')}</p>
        <div className="master-table-wrap"><table className="master-table"><thead><tr><th>{t('Shop')}</th><th>{t('Request')}</th><th>{t('Status')}</th><th>{t('Decision')}</th></tr></thead><tbody>{requests?.data.map(row=><tr key={row.id}>
          <td><strong>{row.shopName}</strong><small>{row.tenantId}</small></td><td>{row.reason}<small>{fmt(row.requestedAt)}</small></td>
          <td><span className="master-pill" data-status={statusOf(row.status)}>{row.status}</span></td>
          <td>{canManage&&['PENDING','APPROVED'].includes(row.status)?<>
            <button type="button" disabled={blocked||saving} onClick={()=>{setDecisionId(v=>v===row.id?'':row.id);setReason('');}}>{t(decisionId===row.id?'Cancel':'Review')}</button>
            {decisionId===row.id&&<div className="master-review-form"><label htmlFor={'review-'+row.id}>{t('Reason (audit log)')}</label><textarea id={'review-'+row.id} value={reason} maxLength={1000} minLength={5} onChange={e=>setReason(e.target.value)}/>
              <div className="master-actions">{row.status==='PENDING'?<><button disabled={saving||reason.trim().length<5} onClick={()=>void review(row,'APPROVED')}>{t('Approve')}</button><button disabled={saving||reason.trim().length<5} onClick={()=>void review(row,'REJECTED')}>{t('Reject')}</button></>:<button disabled={saving||reason.trim().length<5} onClick={()=>void review(row,'REVOKED')}>{t('Revoke access')}</button>}</div>
            </div>}</>:<span className="master-muted">{t('Read-only')}</span>}</td>
        </tr>)}</tbody></table></div>{!loading&&requests?.data.length===0&&<p className="master-muted">{t('No access requests yet.')}</p>}
      </>}
      {loading&&<p className="master-muted" role="status">{t('Loading…')}</p>}
      <div className="master-pagination"><button type="button" disabled={loading||page<=1} onClick={()=>setPage(p=>p-1)}>{t('Previous')}</button><span>{page} / {Math.max(1,list?.pagination.totalPages??1)}</span><button type="button" disabled={loading||page>=(list?.pagination.totalPages??1)} onClick={()=>setPage(p=>p+1)}>{t('Next')}</button></div>
    </div>}
    {tab==='catalog'&&selected&&<MasterRecordDialog record={selected} onClose={()=>setSelected(null)}
       onOpenReview={()=>{setReviewSearch(selected.brandName);setSelected(null);setTab('verification');}}/>}
  </section>;
}
