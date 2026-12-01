'use client';

import {useState} from 'react';
import {UploadCloud,ShieldAlert,CheckCircle2} from 'lucide-react';
import './import-workspace.css';

type Report={mode:string;scanned:number;eligible:number;skipped:number;inserted:number;shopPublished:number;sourceSha256?:string};
type Envelope={success?:boolean;message?:string;data?:Report};

export function MedicineMasterImportWorkspace({onImported,disabled}:{onImported:()=>void;disabled:boolean}){
  const [archive,setArchive]=useState<File|null>(null);
  const [permission,setPermission]=useState<File|null>(null);
  const [reason,setReason]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState<'preview'|'import'|null>(null);
  const [preview,setPreview]=useState<Report|null>(null);
  const [result,setResult]=useState<Report|null>(null);
  const [error,setError]=useState('');

  async function submit(mode:'preview'|'import'){
    if(!archive||busy||disabled)return;
    if(mode==='import'&&(!preview||!confirmed||reason.trim().length<10||!!(permission&&permission.size>2*1024*1024)))return;
    setBusy(mode);setError('');setResult(null);
    try{
      const data=new FormData();
      data.set('archive',archive);data.set('mode',mode);
      if(mode==='import'){
        if(permission)data.set('rightsDocument',permission);
        data.set('confirmInternalOnly','true');data.set('reason',reason.trim());
      }
      const response=await fetch('/api/backend/platform/medicine-master/import',{
        method:'POST',body:data,credentials:'same-origin',cache:'no-store'});
      const envelope=await response.json() as Envelope;
      if(!response.ok||envelope.success!==true||!envelope.data)throw new Error(envelope.message||'Medicine import failed.');
      if(mode==='preview')setPreview(envelope.data);
      else{setResult(envelope.data);onImported();}
    }catch(cause){setError(cause instanceof Error?cause.message:'Medicine import failed.');}
    finally{setBusy(null);}
  }

  return <div className="master-import-workspace">
    <div className="master-card">
      <h3><UploadCloud size={19} aria-hidden="true"/> Medicine data import</h3>
      <p className="master-muted">Upload the Phase 3 research ZIP. Preview its record counts before staging the data. No terminal commands needed.</p>
      <div className="master-import-field">
        <label htmlFor="medicine-master-archive">1. Select import ZIP (max 10 MB)</label>
        <input id="medicine-master-archive" type="file" accept=".zip,application/zip"
          disabled={disabled||!!busy} onChange={e=>{setArchive(e.target.files?.[0]??null);setPreview(null);setResult(null);setError('');}}/>
      </div>
      <div className="master-actions">
        <button type="button" disabled={disabled||!archive||!!busy||archive.size>10*1024*1024}
          onClick={()=>void submit('preview')}>{busy==='preview'?'Validating archive…':'Preview and validate'}</button>
      </div>
      {preview&&<div className="master-import-summary" role="status">
        <strong><CheckCircle2 size={18} aria-hidden="true"/> File validated</strong>
        <span>Scanned: <b>{preview.scanned.toLocaleString('en-BD')}</b></span>
        <span>Eligible: <b>{preview.eligible.toLocaleString('en-BD')}</b></span>
        <span>Skipped: <b>{preview.skipped.toLocaleString('en-BD')}</b></span>
        <small>No medicines were inserted during preview.</small>
      </div>}
      {preview&&<>
        <h3>2. Internal research import</h3>
        <p className="master-muted">Written source permission is optional for internal research staging. Without verified rights and clinical review, medicines stay INTERNAL/PENDING and cannot be published to shops. An audit reason is required.</p>
        <div className="master-import-field">
          <label htmlFor="medicine-import-rights">Written source permission (optional; PDF, PNG or JPG; max 2 MB)</label>
          <input id="medicine-import-rights" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            disabled={disabled||!!busy} onChange={e=>setPermission(e.target.files?.[0]??null)}/>
        </div>
        <div className="master-import-field">
          <label htmlFor="medicine-import-reason">Audit reason</label>
          <textarea id="medicine-import-reason" value={reason} maxLength={1000} disabled={disabled||!!busy}
            placeholder="Research source, snapshot and reason for internal staging" onChange={e=>setReason(e.target.value)}/>
        </div>
        <label className="master-import-confirm">
          <input type="checkbox" checked={confirmed} disabled={disabled||!!busy} onChange={e=>setConfirmed(e.target.checked)}/>
          I understand this import is internal-only. Source rights and clinical details remain unverified until reviewed.
        </label>
        <div className="master-actions">
          <button type="button" disabled={disabled||!!busy||!confirmed||reason.trim().length<10||!!(permission&&permission.size>2*1024*1024)}
            onClick={()=>void submit('import')}>{busy==='import'?'Importing into internal staging…':'Import into internal staging'}</button>
        </div>
      </>}
      {busy==='import'&&<p role="status" className="master-muted">Please keep this page open while the database transaction completes (up to 3 minutes).</p>}
      {error&&<p className="master-notice" role="alert"><ShieldAlert size={16} aria-hidden="true"/> {error}</p>}
      {result&&<p className="master-notice" role="status">Import finished: {result.inserted.toLocaleString('en-BD')} new internal records, {result.skipped} skipped, {result.shopPublished} published to shops.</p>}
    </div>
  </div>;
}
