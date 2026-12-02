'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {BadgeCheck,ClipboardCheck,Eye,Search,ShieldAlert,X} from 'lucide-react';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {registryBatchCandidates,runRegistryBatch,type RegistryBatchResult} from './registry-batch';
import {calculatePackComparison} from './price-basis-calculator';
import {BulkPriceImport} from './bulk-price-import';
import {createCommercialClient} from '../platform/commercial-client';
import {validVerificationPage,validPriceEvidencePage,validPriceDraft,
  type VerificationPage,type VerificationRecord,type PriceEvidence,type PriceDraft} from './verification-contract';
import './verification-workspace.css';

type Client=ReturnType<typeof createCommercialClient>;
const errorMessage=(e:unknown)=>e instanceof Error&&e.message==='Service unavailable'
  ?'Registry and price verification are unavailable. Check the backend deployment and pending database migrations.'
  :e instanceof Error?e.message:'The medicine verification service is unavailable.';
const fmt=(s:string)=>new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT'}).format(Number(s));
const defaults:PriceDraft={amountBdt:'',priceBasis:'UNIT',packDescription:'',
  sourceType:'MANUFACTURER_LABEL',sourceReference:'',effectiveDate:new Date().toISOString().slice(0,10),reason:''};
const filters=(page:number,search:string,registry:string,price:string)=>new URLSearchParams({
  page:String(page),limit:'20',...(search?{search}:{ }),...(registry?{registry}:{ }),...(price?{price}:{ }),
}).toString();

export function MedicineVerificationWorkspace({canManage,blocked,initialSearch=''}:{canManage:boolean;blocked:boolean;initialSearch?:string}){
  const client=useRef<Client|null>(null);
  const [searchText,setSearchText]=useState(initialSearch),[search,setSearch]=useState(initialSearch),[registry,setRegistry]=useState(''),[price,setPrice]=useState('');
  const [page,setPage]=useState(1),[tick,setTick]=useState(0);
  const [records,setRecords]=useState<VerificationPage|null>(null),[loading,setLoading]=useState(true);
  const [batchResults,setBatchResults]=useState<RegistryBatchResult[]>([]);
  const [selected,setSelected]=useState<VerificationRecord|null>(null),[prices,setPrices]=useState<PriceEvidence[]>([]);
  const [draft,setDraft]=useState<PriceDraft>(defaults),[reason,setReason]=useState(''),[rightsReference,setRightsReference]=useState('');
  const [packQuantity,setPackQuantity]=useState('');
  const comparison=calculatePackComparison(draft.amountBdt,draft.priceBasis,packQuantity);
  const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const load=useCallback(async(transport:Client,p:number,s:string,r:string,pr:string)=>{
    const data=await transport.request<unknown>('medicine-master/verification?'+filters(p,s,r,pr));
    if(!validVerificationPage(data))throw new Error('Medicine verification response was invalid.');
    setRecords(data);
  },[]);
  useEffect(()=>{
    const transport=createCommercialClient(sessionBoundary.capture().signal);client.current=transport;let live=true;
    queueMicrotask(()=>{setLoading(true);setError('');void load(transport,page,search,registry,price)
      .catch(e=>{if(live)setError(errorMessage(e));})
      .finally(()=>{if(live)setLoading(false);});});
    return()=>{live=false;client.current=null;transport.dispose();};
  },[page,search,registry,price,tick,load]);

  async function open(row:VerificationRecord){
    if(!client.current||busy)return;
    setSelected(row);setDraft(defaults);setPackQuantity('');setPrices([]);setReason('');setError('');setNotice('');
    try{
      const value=await client.current.request<unknown>(`medicine-master/verification/${encodeURIComponent(row.id)}/prices`);
      if(!validPriceEvidencePage(value))throw new Error('Price history response was invalid.');
      setPrices(value.data);
    }catch(e){setError(errorMessage(e));}
  }
  async function check(row:VerificationRecord){
    if(!canManage||blocked||busy||!client.current||!row.candidateCode)return;
    setBusy('registry');setError('');setNotice('');
    try{
      const response=await client.current.request<{registryState:string}>(
        `medicine-master/verification/${encodeURIComponent(row.id)}/registry-check`,'POST',{},crypto.randomUUID());
      setNotice(`DGHS registry lookup: ${response.registryState}. An unavailable response is not evidence of deregistration.`);
      setTick(t=>t+1);setSelected(null);
    }catch(e){setError(errorMessage(e));}
    finally{setBusy('');}
  }
  async function checkPage(){
    const transport=client.current;
    const eligible=registryBatchCandidates(records?.data??[]);
    if(!transport||!canManage||blocked||busy||loading||!eligible.length)return;
    setBusy('registry-batch');setError('');setNotice('');setBatchResults([]);
    try{
      const results=await runRegistryBatch(eligible,
        row=>transport.request<{registryState:string}>(`medicine-master/verification/${encodeURIComponent(row.id)}/registry-check`,'POST',{},crypto.randomUUID()),
        ()=>new Promise<void>(resolve=>setTimeout(resolve,1200)),
        item=>setBatchResults(previous=>[...previous,item]));
      setNotice(`Checked ${results.length} of ${eligible.length} candidates. ${results.filter(r=>r.state==='CONFIRMED').length} official matches. ${results.some(r=>r.state==='UNAVAILABLE'||r.state==='ERROR')?'Stopped because the source or request was unavailable; remaining records were not checked.':''}`);
    }catch(e){setError(errorMessage(e));}
    finally{setBusy('');setTick(t=>t+1);}
  }

  async function addPrice(){
    if(!selected||!canManage||blocked||busy||!client.current||!validPriceDraft(draft))return;
    setBusy('price');setError('');setNotice('');
    try{
      await client.current.request(`medicine-master/verification/${encodeURIComponent(selected.id)}/prices`,'POST',draft,crypto.randomUUID());
      setNotice('Price evidence saved for review. No Shop MRP or POS price was changed.');
      const current=await client.current.request<unknown>(`medicine-master/verification/${encodeURIComponent(selected.id)}/prices`);
      if(validPriceEvidencePage(current))setPrices(current.data);
      setDraft(defaults);setPackQuantity('');setTick(t=>t+1);
    }catch(e){setError(errorMessage(e));}
    finally{setBusy('');}
  }
  async function reviewPrice(row:PriceEvidence,decision:'ACCEPTED'|'REJECTED'|'HISTORICAL_ACCEPTED'){
    if(!client.current||!canManage||blocked||busy||reason.trim().length<5)return;
    setBusy('review');setError('');setNotice('');
    try{
      await client.current.request(`medicine-master/verification/prices/${encodeURIComponent(row.id)}/decision`,
        'POST',{decision,revision:row.revision,reason:reason.trim(),...(decision==='HISTORICAL_ACCEPTED'?{rightsReference:rightsReference.trim()}: {})},crypto.randomUUID());
      setNotice(`Price evidence ${decision.toLowerCase()}. This is not a change to shop selling prices.`);
      const next=await client.current.request<unknown>(`medicine-master/verification/${encodeURIComponent(row.masterRecordId)}/prices`);
      if(validPriceEvidencePage(next))setPrices(next.data);
      setReason('');setRightsReference('');setTick(t=>t+1);
    }catch(e){setError(errorMessage(e));}
    finally{setBusy('');}
  }
  return <div className="verify-workspace">
    {canManage&&<BulkPriceImport records={records?.data??[]} client={()=>client.current} blocked={blocked||!!busy} onImported={()=>setTick(v=>v+1)}/>}
    <div className="master-card verify-note"><ShieldAlert size={19}/><div>
      <strong>DGHS registration matching and Bangladesh price evidence</strong>
      <p>DAR + brand gives a candidate code, not proof of registration. A record is Confirmed only after an exact official lookup. Price entries require evidence and a separate review step; they never overwrite a shop's purchase, sale or MRP fields.</p>
      <small>Official code system: <a href="https://fhir.dghs.gov.bd/core/CodeSystem-dgda-drug-registry.html" target="_blank" rel="noopener noreferrer">DGHS/DGDA Registry</a></small>
    </div></div>
    {error&&<p className="master-notice" role="alert">{error} <button type="button" disabled={!!busy} onClick={()=>setTick(t=>t+1)}>Retry</button></p>}
    {notice&&<p className="master-notice" role="status">{notice}</p>}
    <section className="master-card">
      <h3><ClipboardCheck size={19}/> Registration & price verification</h3>
      {canManage&&<div className="master-actions">
        <button type="button" disabled={blocked||!!busy||loading||!registryBatchCandidates(records?.data??[]).length} onClick={()=>void checkPage()}>
          {busy==='registry-batch'?'Checking candidates…':'Check up to 5 registry candidates on this page'}
        </button>
        <small>Checks unchecked or unavailable human medicine candidates only. Stops on source failure; no guessed registrations.</small>
      </div>}
      {batchResults.length>0&&<div aria-live="polite" className="master-notice">
        {batchResults.map(item=><p key={item.id}>{item.brandName}: <strong>{item.state}</strong>{item.message? ` — ${item.message}`:''}</p>)}
      </div>}
      <form className="verify-filters" onSubmit={e=>{e.preventDefault();if(busy)return;setPage(1);setSearch(searchText.trim());}}>
        <label>Brand, generic, manufacturer or DAR
          <input value={searchText} maxLength={120} placeholder="Search medicine" onChange={e=>setSearchText(e.target.value)}/>
        </label>
        <label>Registry state<select disabled={!!busy} value={registry} onChange={e=>{setPage(1);setRegistry(e.target.value);}}>
          <option value="">All</option><option value="UNCHECKED">Not checked</option>
          <option value="CONFIRMED">Confirmed</option><option value="NEEDS_REVIEW">Needs review</option><option value="UNAVAILABLE">Unavailable</option>
        </select></label>
        <label>Price evidence<select disabled={!!busy} value={price} onChange={e=>{setPage(1);setPrice(e.target.value);}}>
          <option value="">All</option><option value="MISSING">No price evidence</option>
          <option value="PENDING">Pending</option><option value="ACCEPTED">Reviewed unit/pack</option><option value="HISTORICAL_ACCEPTED">Published historical</option><option value="REJECTED">Rejected</option>
        </select></label>
        <button type="submit"><Search size={15}/> Search</button>
      </form>
      <div className="master-table-wrap"><table className="master-table"><thead><tr>
        <th>Medicine</th><th>DAR / candidate</th><th>DGHS registry</th><th>Reference price</th><th>Review</th>
      </tr></thead><tbody>{records?.data.map(row=><tr key={row.id}>
        <td><strong>{row.brandName}</strong><small>{row.genericName??'—'} · {row.strength??'—'}</small><small>{row.manufacturer}</small></td>
        <td>{row.sourceDar}<small>{row.candidateCode??'No candidate available'}</small></td>
        <td><span className="master-pill" data-status={(row.registryState??'unchecked').toLowerCase()}>
          {row.registryState??'UNCHECKED'}</span></td>
        <td>{row.priceAmountBdt?fmt(row.priceAmountBdt):'—'}
          <small>{row.priceStatus??'No evidence'}{row.priceBasis?` · ${row.priceBasis.toLowerCase()}`:''}</small></td>
        <td><button type="button" className="master-view-button" disabled={!!busy} onClick={()=>void open(row)}><Eye size={15}/> View</button></td>
      </tr>)}</tbody></table></div>
      {loading&&<p className="master-muted" role="status">Loading medicine verification…</p>}
      {!loading&&records?.data.length===0&&<p className="master-muted">No medicines match these filters.</p>}
      <div className="master-pagination"><button type="button" disabled={loading||!!busy||page===1} onClick={()=>setPage(v=>v-1)}>Previous</button>
        <span>{page} / {Math.max(1,records?.pagination.totalPages??1)} · {records?.pagination.totalItems??0} medicines</span>
        <button type="button" disabled={loading||!!busy||!records?.pagination.hasNextPage} onClick={()=>setPage(v=>v+1)}>Next</button></div>
    </section>
    {selected&&<div className="verify-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}>
      <section className="verify-dialog" role="dialog" aria-modal="true" aria-labelledby="verify-heading">
        <header><div><h2 id="verify-heading">{selected.brandName}</h2>
          <p>{selected.genericName??'—'} · {selected.strength??'—'} · {selected.manufacturer}</p></div>
          <button type="button" aria-label="Close verification" onClick={()=>setSelected(null)}><X size={20}/></button></header>
        <div className="verify-dialog-body">
          <h3><BadgeCheck size={17}/> DGHS / DGDA registration</h3>
          <p>Candidate: <code>{selected.candidateCode??'Not available'}</code></p>
          <p>Last check: <strong>{selected.registryState??'UNCHECKED'}</strong>. {selected.registryDisplay??''}</p>
          {canManage&&<button type="button" disabled={blocked||!!busy||!selected.candidateCode} onClick={()=>void check(selected)}>
            {busy==='registry'?'Checking official registry…':'Check DGHS OCL'}</button>}
          <p className="master-muted">A failed/unavailable lookup does not mean the product is unregistered. The code-system lookup requires the public DGHS OCL endpoint to be accessible.</p>
          <hr/>
          <h3>Price evidence history</h3>
          {prices.length===0&&<p className="master-muted">No price has been supplied. Do not guess an MRP.</p>}
          {prices.map(item=><div key={item.id} className="verify-price-item">
            <div><strong>{fmt(item.amountBdt)}</strong> / {item.priceBasis.toLowerCase()} — {item.packDescription}
              <span className="master-pill" data-status={item.reviewStatus.toLowerCase()}>{item.reviewStatus}</span></div>
            <small>{item.sourceType.replace(/_/g,' ')} · {item.sourceType==='DGDA_PRICE_OBSERVATION'?'Observed: '+item.observedDate:'Effective: '+item.effectiveDate}</small>
            <small className="verify-break">Source: {item.sourceReference}</small>
            {item.reviewNote&&<small>Review note: {item.reviewNote}</small>}
            {item.priceBasis==='UNKNOWN'&&<p className="master-muted">Historical amount only — unit/pack and current MRP are not verified. Publish only after confirming the exact medicine/source amount and documented permission to reuse this source in the commercial service.</p>}
            {item.historicalRightsReference&&<small>Reuse permission reference: {item.historicalRightsReference}</small>}
            {canManage&&(item.reviewStatus==='PENDING'||item.reviewStatus==='HISTORICAL_ACCEPTED')&&<div className="verify-price-review"><label>Audit reason
              <input value={reason} maxLength={1000} disabled={blocked||!!busy} onChange={e=>setReason(e.target.value)}/>
            </label>{item.priceBasis==='UNKNOWN'&&item.reviewStatus==='PENDING'&&<label>Commercial reuse permission / license reference
              <input value={rightsReference} maxLength={1000} disabled={blocked||!!busy} onChange={e=>setRightsReference(e.target.value)} placeholder="Document or license reference"/>
            </label>}<div className="master-actions">{item.reviewStatus==='PENDING'&&<button type="button" disabled={blocked||!!busy||reason.trim().length<5||item.priceBasis==='UNKNOWN'}
                onClick={()=>void reviewPrice(item,'ACCEPTED')}>Accept evidence</button>}
              {item.priceBasis==='UNKNOWN'&&item.reviewStatus==='PENDING'&&<button type="button" disabled={blocked||!!busy||reason.trim().length<5||rightsReference.trim().length<8} onClick={()=>void reviewPrice(item,'HISTORICAL_ACCEPTED')}>Publish historical reference</button>}
              <button type="button" disabled={blocked||!!busy||reason.trim().length<5}
                onClick={()=>void reviewPrice(item,'REJECTED')}>{item.reviewStatus==='HISTORICAL_ACCEPTED'?'Revoke historical reference':'Reject'}</button></div></div>}
          </div>)}
          {canManage&&<div className="verify-new-price"><h3>Stage a Bangladesh reference price</h3>
            <p className="master-muted">Enter the actual source price with its date and pack. This is not a POS selling price.</p>
            <div className="verify-price-fields">
              <label>Amount (৳)<input inputMode="decimal" value={draft.amountBdt} placeholder="e.g. 25.50" disabled={blocked||!!busy}
                onChange={e=>setDraft(d=>({...d,amountBdt:e.target.value}))}/></label>
              <label>Price basis<select value={draft.priceBasis} onChange={e=>setDraft(d=>({...d,priceBasis:e.target.value as PriceDraft['priceBasis']}))}>
                <option value="UNIT">Per unit</option><option value="PACK">Per pack</option></select></label>
              <label>Pack description<input value={draft.packDescription} placeholder="e.g. Strip of 10 tablets"
                onChange={e=>setDraft(d=>({...d,packDescription:e.target.value}))}/></label>
              <label>Source<select value={draft.sourceType} onChange={e=>{const sourceType=e.target.value as PriceDraft['sourceType'];setDraft(d=>({...d,sourceType,effectiveDate:sourceType==='DGDA_PRICE_OBSERVATION'?null:'',observedDate:null}));}}>
                <option value="DGDA_MRP_CERTIFICATE">DGDA MRP certificate</option>
                <option value="MANUFACTURER_LABEL">Manufacturer label</option>
                <option value="MANUFACTURER_PRICE_LIST">Manufacturer price list</option><option value="DGDA_PRICE_OBSERVATION">DGDA price observation (not certified MRP)</option></select></label>
              <label>{draft.sourceType==='DGDA_PRICE_OBSERVATION'?'Observed date':'Effective date'}<input type="date" value={(draft.sourceType==='DGDA_PRICE_OBSERVATION'?draft.observedDate:draft.effectiveDate)??''}
                onChange={e=>setDraft(d=>d.sourceType==='DGDA_PRICE_OBSERVATION'?{...d,observedDate:e.target.value,effectiveDate:null}:{...d,effectiveDate:e.target.value,observedDate:null})}/></label>
              <label>Source URL / document reference<input value={draft.sourceReference} placeholder="Public URL or document reference"
                onChange={e=>setDraft(d=>({...d,sourceReference:e.target.value}))}/></label>
            </div>
            <div className="master-card">
              <h4>Unit / pack comparison</h4>
              <label>Actual number of identical sale units in this pack (optional)
                <input inputMode="numeric" value={packQuantity} disabled={blocked||!!busy} maxLength={5}
                  onChange={e=>setPackQuantity(e.target.value)} placeholder="e.g. 10"/>
              </label>
              {comparison?<p role="status"><strong>৳{comparison.unit} per unit · ৳{comparison.pack} per pack</strong>{comparison.unitRounded?' (unit value rounded to nearest paisa)':''}</p>
                :packQuantity&&<p className="master-muted">Enter a valid amount and 1–10,000 identical sale units.</p>}
              <p className="master-muted">Use only a count confirmed on the physical pack or source document. Do not enter strength, millilitres or grams as a unit count. Comparison only; the original source amount and basis are saved, not the calculated amount.</p>
            </div>
            <label>Submission reason<textarea value={draft.reason} maxLength={1000} rows={2} onChange={e=>setDraft(d=>({...d,reason:e.target.value}))}/></label>
            <button type="button" disabled={blocked||!!busy||!validPriceDraft(draft)} onClick={()=>void addPrice()}>
              {busy==='price'?'Saving evidence…':'Save pending evidence'}</button>
          </div>}
        </div>
      </section>
    </div>}
  </div>;
}
