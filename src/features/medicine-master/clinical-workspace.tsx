'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {Download,Eye,FileJson,ShieldAlert,UploadCloud,X} from 'lucide-react';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createCommercialClient} from '../platform/commercial-client';
import {
  validClinicalPage,validClinicalDetail,validClinicalReport,validClinicalSourceCheck,
  type ClinicalDraftDetail,type ClinicalDraftSummary,type ClinicalImportReport,type ClinicalPage,
  type ClinicalReviewStatus,
} from './clinical-contract';
import './clinical-workspace.css';

type Client=ReturnType<typeof createCommercialClient>;
type Envelope<T>={success:boolean;message?:string;data?:T};
const titles:Record<string,string>={uses:'Uses / Indications',dosage:'Dosage & administration',
  sideEffects:'Adverse reactions / Side effects',warnings:'Warnings & precautions',
  contraindications:'Contraindications',drugInteractions:'Drug interactions',
  pregnancyAndLactation:'Pregnancy & lactation',storage:'Storage'};
const detailKeys=Object.keys(titles) as (keyof ClinicalDraftDetail['payload']['clinical'])[];
const message=(err:unknown)=>err instanceof Error?err.message:'Clinical drafts could not be loaded.';
const params=(page:number,search:string,status:string)=>new URLSearchParams({page:String(page),limit:'20',
  ...(search.trim()?{search:search.trim()}:{}),...(status?{status}:{})}).toString();

export function MedicineClinicalWorkspace({canManage,blocked}:{canManage:boolean;blocked:boolean}){
  const client=useRef<Client|null>(null);
  const [file,setFile]=useState<File|null>(null),[note,setNote]=useState('');
  const [busy,setBusy]=useState<'preview'|'import'|'download'|'review'|'source'|null>(null);
  const [preview,setPreview]=useState<ClinicalImportReport|null>(null);
  const [report,setReport]=useState<ClinicalImportReport|null>(null);
  const [query,setQuery]=useState(''),[search,setSearch]=useState(''),[status,setStatus]=useState('');
  const [page,setPage]=useState(1),[revision,setRevision]=useState(0);
  const [result,setResult]=useState<ClinicalPage|null>(null),[loading,setLoading]=useState(true);
  const [detail,setDetail]=useState<ClinicalDraftDetail|null>(null),[detailBusy,setDetailBusy]=useState(false);
  const [triage,setTriage]=useState<ClinicalReviewStatus>('FLAGGED'),[reason,setReason]=useState('');
  const [error,setError]=useState(''),[notice,setNotice]=useState('');

  const load=useCallback(async(transport:Client,activePage:number,term:string,filter:string)=>{
    const data=await transport.request<unknown>('medicine-master/clinical-drafts?'+params(activePage,term,filter));
    if(!validClinicalPage(data))throw new Error('Clinical listing response failed validation.');
    setResult(data);
  },[]);
  useEffect(()=>{
    const transport=createCommercialClient(sessionBoundary.capture().signal);
    client.current=transport;let live=true;
    queueMicrotask(()=>{setLoading(true);setError('');void load(transport,page,search,status)
      .catch(err=>{if(live)setError(message(err));})
      .finally(()=>{if(live)setLoading(false);});});
    return()=>{live=false;client.current=null;transport.dispose();};
  },[load,page,search,status,revision]);

  async function inspect(row:ClinicalDraftSummary){
    if(!client.current||detailBusy)return;
    setError('');setNotice('');setDetailBusy(true);setReason('');
    try{
      const data=await client.current.request<unknown>('medicine-master/clinical-drafts/'+encodeURIComponent(row.id));
      if(!validClinicalDetail(data))throw new Error('Clinical draft details failed validation.');
      setDetail(data);setTriage(data.reviewStatus==='PENDING'?'FLAGGED':'PENDING');
    }catch(err){setError(message(err));}
    finally{setDetailBusy(false);}
  }

  async function upload(mode:'preview'|'import'){
    if(!file||busy||blocked||!canManage||file.size>10*1024*1024||file.size<80)return;
    if(mode==='import'&&!preview)return;
    setError('');setNotice('');setBusy(mode);setReport(null);
    try{
      const form=new FormData();form.set('draftFile',file);form.set('mode',mode);
      if(note.trim())form.set('reason',note.trim());
      const response=await fetch('/api/backend/platform/medicine-master/clinical-drafts/import',{
        method:'POST',body:form,credentials:'same-origin',cache:'no-store'});
      const envelope=await response.json() as Envelope<unknown>;
      if(!response.ok||envelope.success!==true||!validClinicalReport(envelope.data))
        throw new Error(envelope.message??'Clinical JSON upload failed.');
      if(mode==='preview')setPreview(envelope.data);
      else{setReport(envelope.data);setPreview(null);setRevision(v=>v+1);setNotice('Clinical drafts imported for internal review. No shop publication.');}
    }catch(err){setError(message(err));}
    finally{setBusy(null);}
  }

  async function review(){
    if(!detail||!client.current||!canManage||blocked||busy||reason.trim().length<5||triage===detail.reviewStatus)return;
    setBusy('review');setError('');setNotice('');
    try{
      await client.current.request('medicine-master/clinical-drafts/'+encodeURIComponent(detail.id)+'/decision',
        'POST',{decision:triage,revision:detail.revision,reason:reason.trim()},crypto.randomUUID());
      setNotice(`Draft moved to ${triage}. This does not approve or publish clinical information.`);
      setDetail(null);setRevision(v=>v+1);
    }catch(err){setError(message(err));}
    finally{setBusy(null);}
  }

  async function checkSource(){
    if(!detail||!client.current||!canManage||blocked||busy)return;
    const selected=detail;const transport=client.current;
    setBusy('source');setError('');setNotice('');
    try{
      const response=await transport.request<{sourceCheck:unknown;revision:number}>('medicine-master/clinical-drafts/'+encodeURIComponent(selected.id)+'/source-check',
        'POST',{revision:selected.revision},crypto.randomUUID());
      if(!validClinicalSourceCheck(response.sourceCheck)||!Number.isInteger(response.revision))throw new Error('Invalid source verification result.');
      const sourceCheck=response.sourceCheck;
      setDetail(current=>current?.id===selected.id?{...current,sourceCheck,revision:response.revision}:current);
      setNotice('Source check completed. No clinical approval or shop publication.');
      setRevision(v=>v+1);
    }catch(err){setError(message(err));}
    finally{setBusy(null);}
  }

  async function download(){
    if(busy)return;
    setBusy('download');setError('');
    try{
      const response=await fetch('/api/backend/platform/medicine-master/clinical-drafts/export?'+params(page,search,status),{
        method:'GET',credentials:'same-origin',cache:'no-store'});
      if(!response.ok)throw new Error('Clinical export was unavailable.');
      const blob=await response.blob();
      if(blob.size>10*1024*1024)throw new Error('Export exceeded 10 MB; narrow filters.');
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download=`medicine-clinical-review-page-${page}.json`;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(err){setError(message(err));}
    finally{setBusy(null);}
  }

  return <div className="clinical-workspace">
    <div className="master-card clinical-alert" role="note"><ShieldAlert size={20} aria-hidden="true"/>
      <div><strong>Internal clinical review drafts — not approved for shops</strong>
        <p>FDA/DailyMed labels are US sources. Strength, formulation, local indications and Bangladesh prescribing guidance must be checked by a licensed pharmacist. Import, Flag and Reject do not publish clinical content.</p></div>
    </div>
    {error&&<div className="master-notice" role="alert">{error} <button onClick={()=>setRevision(v=>v+1)}>Retry list</button></div>}
    {notice&&<div className="master-notice" role="status">{notice}</div>}
    {canManage&&<section className="master-card clinical-import" aria-label="Import clinical draft JSON">
      <h3><UploadCloud size={18}/> Import FDA / DailyMed clinical drafts</h3>
      <p className="master-muted">Upload the provided <code>medicine-clinical-drafts-002.json</code> file. Preview first; repeated imports skip duplicate set IDs. No terminal needed.</p>
      <label htmlFor="clinical-draft-file">1. Select JSON file (max 10 MB)</label>
      <input id="clinical-draft-file" type="file" accept=".json,application/json" disabled={blocked||!!busy}
        onChange={e=>{setFile(e.target.files?.[0]??null);setPreview(null);setReport(null);}}/>
      <div className="master-actions"><button type="button" disabled={blocked||!!busy||!file||file.size<80||file.size>10*1024*1024}
        onClick={()=>void upload('preview')}>{busy==='preview'?'Checking file…':'Preview JSON'}</button></div>
      {preview&&<div className="clinical-stat-block" role="status">
        <span>Valid drafts <strong>{preview.valid}</strong></span>
        <span>Already imported <strong>{preview.alreadyImported}</strong></span>
        <span>New drafts <strong>{preview.newCandidates}</strong></span>
        <span>Generic matched to catalog <strong>{preview.catalogMatched}</strong></span>
        <span>Unmatched (still stored internally) <strong>{preview.catalogUnmatched}</strong></span>
        <small>Preview only. Source checksum: <code>{preview.sourceSha256}</code></small>
      </div>}
      {preview&&<><label htmlFor="clinical-import-note">2. Import note (optional)</label>
        <textarea id="clinical-import-note" maxLength={1000} rows={2} value={note} disabled={blocked||!!busy}
          onChange={e=>setNote(e.target.value)} placeholder="Source, audit note or reviewer context"/>
        <div className="master-actions"><button type="button" disabled={blocked||!!busy}
          onClick={()=>void upload('import')}>{busy==='import'?'Staging drafts…':'Import into internal review queue'}</button></div></>}
      {report&&<p className="master-notice" role="status">Imported <strong>{report.inserted}</strong> new drafts; {report.alreadyImported} were already present. Shop published: {report.shopPublished}.</p>}
    </section>}
    <section className="master-card" aria-label="Clinical drafts review queue">
      <div className="clinical-toolbar"><div><h3><FileJson size={18}/> Clinical review queue</h3>
        <p className="master-muted">Search by generic, filter review state, open source labels and download the current page.</p></div>
        <button type="button" disabled={!!busy||loading} onClick={()=>void download()}><Download size={15}/> {busy==='download'?'Preparing…':'Download page JSON'}</button>
      </div>
      <form className="clinical-filters" onSubmit={e=>{e.preventDefault();setPage(1);setSearch(query);}}>
        <label htmlFor="clinical-search">Generic name<input id="clinical-search" value={query} maxLength={120}
          placeholder="Search e.g. amoxicillin" onChange={e=>setQuery(e.target.value)}/></label>
        <label htmlFor="clinical-status">Review status<select id="clinical-status" value={status} onChange={e=>{setPage(1);setStatus(e.target.value);}}>
          <option value="">All statuses</option><option value="PENDING">Pending</option><option value="FLAGGED">Flagged</option><option value="REJECTED">Rejected</option>
        </select></label><button type="submit">Search</button>
      </form>
      <div className="master-table-wrap"><table className="master-table"><thead><tr><th>Generic</th><th>FDA label</th><th>Review</th><th>Details</th></tr></thead>
        <tbody>{result?.data.map(row=><tr key={row.id}>
          <td><strong>{row.genericName}</strong><small>Set ID: {row.setId}</small></td>
          <td>{row.payload.label.brand??'—'}<small>{row.payload.label.manufacturer??'Manufacturer not provided'}</small></td>
          <td><span className="master-pill" data-status={row.reviewStatus.toLowerCase()}>{row.reviewStatus}</span><small>Source: {row.sourceCheck?.state??'NOT CHECKED'} · Shop: hidden</small></td>
          <td><button className="master-view-button" type="button" disabled={detailBusy}
            onClick={()=>void inspect(row)}><Eye size={15}/> View</button></td>
        </tr>)}</tbody></table></div>
      {loading&&<p className="master-muted" role="status">Loading clinical drafts…</p>}
      {!loading&&result?.data.length===0&&<p className="master-muted">No clinical drafts in this filter. Import your JSON above.</p>}
      <div className="master-pagination"><button type="button" disabled={loading||page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button>
        <span>{page} / {Math.max(1,result?.pagination.totalPages??1)} · {result?.pagination.totalItems??0} drafts</span>
        <button type="button" disabled={loading||!result?.pagination.hasNextPage} onClick={()=>setPage(p=>p+1)}>Next</button></div>
    </section>
    {detail&&<div className="clinical-dialog-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null);}}>
      <section className="clinical-dialog" role="dialog" aria-modal="true" aria-labelledby="clinical-detail-heading">
        <header className="clinical-detail-header"><div><span className="master-pill" data-status={detail.reviewStatus.toLowerCase()}>{detail.reviewStatus}</span>
          <h2 id="clinical-detail-heading">{detail.genericName}</h2><p>{detail.payload.label.brand??'Unnamed label'} · {detail.payload.label.manufacturer??'Unknown manufacturer'}</p></div>
          <button type="button" aria-label="Close details" onClick={()=>setDetail(null)}><X size={20}/></button></header>
        <div className="clinical-dialog-body">
          <p className="clinical-warning">Unapproved US source text for pharmacist verification only. Do not use for prescribing, pharmacy counseling, POS recommendations or shop publication.</p>
          <dl className="clinical-provenance"><div><dt>DailyMed SPL</dt><dd>{detail.payload.provenance.dailyMedVerified?'Source-reported verified':'Not verified'}</dd></div>
            <div><dt>FDA set ID</dt><dd><code>{detail.setId}</code></dd></div>
            <div><dt>Clinical approval</dt><dd>Not approved</dd></div></dl>
          <div className="clinical-links">
            {detail.payload.provenance.fdaLabelUrl&&<a target="_blank" rel="noopener noreferrer" href={detail.payload.provenance.fdaLabelUrl}>FDA source label ↗</a>}
            {detail.payload.provenance.dailyMedSplUrl&&<a target="_blank" rel="noopener noreferrer" href={detail.payload.provenance.dailyMedSplUrl}>DailyMed SPL ↗</a>}
          </div>
          <div className="clinical-review-box"><h3>Level 2 — Clinical source verification</h3>
            <p><strong>{detail.sourceCheck?.state??'NOT CHECKED'}</strong></p>
            <p>{detail.sourceCheck?.reason??'Recheck the exact US label version and clinical text against the official sources.'}</p>
            {detail.sourceCheck&&<small>Checked: {new Date(detail.sourceCheck.checkedAt).toLocaleString('en-BD')}</small>}
            {canManage&&<button type="button" disabled={blocked||!!busy} onClick={()=>void checkSource()}>{busy==='source'?'Checking official sources…':'Recheck FDA and DailyMed'}</button>}
            <p className="master-muted">A source match is not confirmation of Bangladesh-approved use, formulation or dose.</p>
            <h3>Level 3 — Pharmacist approval</h3>
            <p>Pending. A licensed pharmacist must verify the specific Bangladesh product. This draft cannot be published.</p>
          </div>
          {detailKeys.map(key=><details className="clinical-section" key={key} open={key==='uses'}>
            <summary>{titles[key]} {detail.payload.clinical[key]?'':'(not provided)'}</summary>
            <p>{detail.payload.clinical[key]||'No source text in this draft.'}</p>
          </details>)}
          {detail.reviewNote&&<p className="master-muted">Last review note: {detail.reviewNote}</p>}
          {canManage&&<div className="clinical-review-box"><h3>Review triage (not pharmacist approval)</h3>
            <label htmlFor="clinical-triage">Move to<select id="clinical-triage" value={triage}
              onChange={e=>setTriage(e.target.value as ClinicalReviewStatus)}>
                {detail.reviewStatus!=='PENDING'&&<option value="PENDING">Reopen as Pending</option>}
                {detail.reviewStatus!=='FLAGGED'&&<option value="FLAGGED">Flag for attention</option>}
                {detail.reviewStatus!=='REJECTED'&&<option value="REJECTED">Reject draft</option>}
              </select></label>
            <label htmlFor="clinical-review-reason">Audit reason (minimum 5 characters)<textarea id="clinical-review-reason"
              value={reason} maxLength={1000} rows={3} disabled={blocked||!!busy}
              onChange={e=>setReason(e.target.value)}/></label>
            <button type="button" disabled={blocked||!!busy||reason.trim().length<5||triage===detail.reviewStatus}
              onClick={()=>void review()}>{busy==='review'?'Saving…':'Save review state'}</button>
          </div>}
        </div>
      </section>
    </div>}
  </div>;
}
