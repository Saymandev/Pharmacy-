'use client';

import {useEffect,useRef,useState} from 'react';
import {BookOpenCheck,X} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createWorkspaceClient} from './workspace-client';
import {validMasterAccess,validMasterAttachResult,validMasterPage,validMasterRecord,
  masterFilterDefaults,type MasterFilters,type MasterPage,type MasterRecord,type MasterAttachResult} from '../medicine-master/contract';
import {MasterFilterBar} from '../medicine-master/master-filter-bar';
import '../medicine-master/master-workspace.css';

type Client=ReturnType<typeof createWorkspaceClient>;
type Availability='checking'|'approved'|'locked';
const message=(cause:unknown)=>cause instanceof Error?cause.message:'Medicine Reference is temporarily unavailable.';

export function PurchaseMasterLookup({tenantId,onSelected,onClose}:{
  tenantId:string;onSelected:(value:MasterAttachResult)=>Promise<void>;onClose:()=>void;
}){
  const {t}=useLanguage(),transport=useRef<Client|null>(null);
  const [availability,setAvailability]=useState<Availability>('checking');
  const [filters,setFilters]=useState<MasterFilters>({...masterFilterDefaults});
  const [activeFilters,setActiveFilters]=useState<MasterFilters>({...masterFilterDefaults});
  const [page,setPage]=useState(1);
  const [result,setResult]=useState<MasterPage<MasterRecord>|null>(null);
  const [loading,setLoading]=useState(true),[busyId,setBusyId]=useState('');
  const [error,setError]=useState(''),[retry,setRetry]=useState(0);

  useEffect(()=>{
    const current=createWorkspaceClient(tenantId,sessionBoundary.capture().signal);
    transport.current=current;let alive=true;
    queueMicrotask(()=>{if(!alive)return;setLoading(true);setError('');
      void (async()=>{
        const access=await current.medicineMasterAccess();
        if(!validMasterAccess(access))throw new Error('Medicine Master permission could not be verified.');
        if(!alive)return;
        if(!access.allowed){setAvailability('locked');setResult(null);return;}
        setAvailability('approved');
        const data=await current.medicineMasterCatalog(page,activeFilters);
        if(!validMasterPage(data,validMasterRecord))throw new Error('Medicine Master search was not verified.');
        if(alive)setResult(data);
      })().catch(cause=>{if(alive)setError(message(cause));}).finally(()=>{if(alive)setLoading(false);});
    });
    return()=>{alive=false;if(transport.current===current)transport.current=null;current.dispose();};
  },[tenantId,page,activeFilters,retry]);

  function applyFilters(next:MasterFilters){if(busyId)return;setFilters(next);setPage(1);setActiveFilters(next);}
  async function attachMedicine(row:MasterRecord){
    if(busyId||!transport.current||availability!=='approved'||row.usageScope!=='human')return;
    setBusyId(row.id);setError('');
    try{
      const saved=await transport.current.medicineMasterAttach(row.id,crypto.randomUUID());
      if(!validMasterAttachResult(saved))throw new Error('Shop medicine link could not be verified. Refresh before trying again.');
      await onSelected(saved);
    }catch(cause){setError(message(cause));}
    finally{setBusyId('');}
  }
  return <section className="master-purchase-lookup" aria-label={t('Search approved reference medicines')}>
    <header><div><h4><BookOpenCheck size={17}/>{t('Medicine Master lookup')}</h4>
      <p>{t('Search the approved Shop basic reference catalog. Check the actual product label before using an entry in purchase.')}</p></div>
      <button type="button" onClick={onClose} disabled={!!busyId} aria-label={t('Close medicine lookup')}><X size={17}/></button></header>
    {error&&<p role="alert" className="master-purchase-error">{t(error)} <button type="button" onClick={()=>setRetry(n=>n+1)}>{t('Retry search')}</button></p>}
    {loading&&<p role="status" className="master-muted">{t('Checking approved access and searching…')}</p>}
    {!loading&&availability==='locked'&&<p className="master-purchase-error">{t('This shop needs Super Admin approval. Ask the Shop Owner to request access from Medicine Reference.')}</p>}
    {availability==='approved'&&<>
      <MasterFilterBar value={filters} onChange={setFilters} onApply={applyFilters} compact loading={loading} totalItems={result?.pagination.totalItems} approximateSearch={result?.approximateSearch}/>
      <div className="master-purchase-results">{result?.data.map(row=><article key={row.id}>
          <div><strong>{row.brandName}</strong><small>{[row.genericName,row.strength,row.dosageForm].filter(Boolean).join(' · ')}</small>
            <small>{row.manufacturer} · {row.sourceDar} · {row.usageScope}</small>
            {row.clinicalReviewStatus!=='APPROVED'&&<small>{t('Basic reference · Clinical details not verified')}</small>}
            {!!row.approvedPackSizes.length&&<small>{t('Reviewed packs')}: {row.approvedPackSizes.join(', ')}</small>}
            {!!row.reviewedReferencePrices?.length&&<div className="master-purchase-reference-prices" aria-label={t('Reviewed reference prices')}>
              {row.reviewedReferencePrices.map(price=><small key={price.evidenceId}>
                <strong>৳{Number(price.amountBdt).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong> / {t(price.priceBasis==='UNIT'?'Unit':'Pack')} · {price.packDescription} · {price.sourceType==='DGDA_PRICE_OBSERVATION'?`${t('Observed')}: ${price.observedDate}`:`${t('Effective')}: ${price.effectiveDate}`}
              </small>)}
              <small>{t('Reference only — verify current printed MRP and supplier cost.')}</small>
            </div>}
            {!!row.historicalReferencePrices?.length&&<div className="master-purchase-reference-prices" aria-label={t('Historical reference amounts')}>
              {row.historicalReferencePrices.map(p=><small key={p.evidenceId}><strong>৳{Number(p.amountBdt).toFixed(2)}</strong> · {t('Historical amount · Unit/pack unknown · Not MRP')} · {t('Observed')}: {p.observedDate}</small>)}
              <small>{t('Historical amounts must not be used as purchase or selling prices.')}</small>
            </div>}</div>
          <button type="button" disabled={!!busyId||row.usageScope!=='human'} title={row.usageScope!=='human'?t('Only verified human medicines can be attached to a pharmacy purchase'):undefined}
            onClick={()=>void attachMedicine(row)}>{t(row.usageScope!=='human'?'Reference only':busyId===row.id?'Adding…':'Use in purchase')}</button>
        </article>)}</div>
      {!loading&&result?.data.length===0&&<p className="master-muted">{t('No reference medicine matched this search. Use your shop catalog or try other filters.')}</p>}
      <div className="master-purchase-pagination"><button type="button" disabled={!!busyId||page<=1} onClick={()=>setPage(n=>n-1)}>{t('Previous')}</button>
        <span>{page} / {Math.max(1,result?.pagination.totalPages??1)}</span>
        <button type="button" disabled={!!busyId||page>=(result?.pagination.totalPages??1)} onClick={()=>setPage(n=>n+1)}>{t('Next')}</button></div>
      <p className="master-muted">{t('Only the medicine identity is copied, not reference prices or clinical guidance. Verify the physical label and enter the supplier batch, printed expiry and correct purchase/sale prices yourself. No stock is added until you confirm the purchase.')}</p>
    </>}
  </section>;
}
