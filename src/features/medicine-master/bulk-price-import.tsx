'use client';
import {useRef,useState} from 'react';
import {validBulkPriceResult,type BulkPriceResult,type VerificationRecord} from './verification-contract';
import {columns,parsePriceFile,emptyBulkResult,mergeBatchReport,MAX_PRICE_FILE_BYTES,MAX_PRICE_FILE_ROWS,PRICE_BATCH_SIZE,type PriceFile} from './bulk-price-file';
import type {createCommercialClient} from '../platform/commercial-client';
export {parseBulkPriceCsv} from './bulk-price-file';
const quote=(v:string)=>'"'+v.replace(/"/g,'""')+'"';
function downloadTemplate(records:VerificationRecord[]){
  const rows=records.map(r=>[r.id,'','UNIT','','MANUFACTURER_LABEL','','','','']);
  const csv=[columns.join(','),...rows.map(r=>r.map(quote).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='medicine-reference-price-template.csv';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function BulkPriceImport({records,client,blocked,onImported}:{records:VerificationRecord[];client:()=>ReturnType<typeof createCommercialClient>|null;blocked:boolean;onImported:()=>void}){
  const [file,setFile]=useState<PriceFile|null>(null),[report,setReport]=useState<BulkPriceResult|null>(null);
  const [busy,setBusy]=useState<'read'|'preview'|'import'|null>(null),[error,setError]=useState('');
  const [expanded,setExpanded]=useState(false),[page,setPage]=useState(0),[complete,setComplete]=useState(false);
  const [stopping,setStopping]=useState(false);
  const locked=useRef(false),stop=useRef(false);
  const rows=file?.rows??[];
  async function select(selected:File|null){
    if(locked.current)return;
    setReport(null);setFile(null);setError('');setComplete(false);setPage(0);
    if(!selected)return;
    if(selected.size>MAX_PRICE_FILE_BYTES){setError('CSV exceeds 64 MiB.');return;}
    locked.current=true;setBusy('read');
    try{setFile(parsePriceFile(await selected.text()));}
    catch(e){setError(e instanceof Error?e.message:'Invalid CSV.');}
    finally{locked.current=false;setBusy(null);}
  }
  async function run(mode:'preview'|'import'){
    const transport=client();if(!transport||blocked||locked.current||!rows.length)return;
    if(mode==='import'&&(!complete||!report||report.mode!=='preview'||report.invalid||!report.ready||report.total!==rows.length))return;
    locked.current=true;stop.current=false;setStopping(false);setBusy(mode);setError('');setComplete(false);setPage(0);
    let combined=emptyBulkResult(mode);
    setReport(combined);
    try{
      for(let offset=0;offset<rows.length;offset+=PRICE_BATCH_SIZE){
        if(stop.current)throw Error('Stopped before the next batch.');
        const batch=rows.slice(offset,offset+PRICE_BATCH_SIZE);
        const response=await transport.request<unknown>('medicine-master/verification/bulk-prices','POST',{mode,rows:batch},crypto.randomUUID());
        if(!validBulkPriceResult(response))throw Error('Invalid batch response.');
        combined=mergeBatchReport(combined,response,offset,batch);
        setReport(combined);
      }
      setComplete(true);
    }catch(e){
      const detail=e instanceof Error?e.message:'Bulk price request failed.';
      setError(detail+' Processed '+combined.total+' of '+rows.length+' evidence rows. '+(mode==='import'?'Earlier successful batches remain saved; the last request may also have committed. Preview the same file again to skip existing evidence and safely retry.':'Run Preview again before importing.'));
    }finally{
      locked.current=false;setBusy(null);setStopping(false);
      if(mode==='import')onImported();
    }
  }
  const pageSize=50;
  const pageCount=Math.max(1,Math.ceil((report?.rows.length??0)/pageSize));
  const currentPage=Math.min(page,pageCount-1);
  return <section className="master-card">
    <h3>Bulk reference price import</h3>
    <p className="master-muted">Upload one CSV with up to {MAX_PRICE_FILE_ROWS.toLocaleString()} data rows (64 MiB). Both the price template and full matched medicine dataset are supported. Unmatched and unreviewed source rows are skipped, not guessed. All imports remain pending evidence, not shop MRP. UNKNOWN basis is allowed only for historical DGDA observations. Publication is separate and requires documented source reuse permission; it never becomes a verified unit/pack price. DGDA_PRICE_OBSERVATION requires observedDate only; other evidence requires effectiveDate only.</p>
    <div className="master-actions"><button type="button" disabled={blocked||!!busy||!records.length} onClick={()=>downloadTemplate(records)}>Download CSV template</button>
      <button type="button" disabled={blocked||!!busy} onClick={()=>setExpanded(v=>!v)}>{expanded?'Hide import':'Import CSV'}</button></div>
    {expanded&&<div className="verify-new-price">
      <label>Price evidence CSV (up to 50,000 rows)<input type="file" accept=".csv,text/csv" disabled={blocked||!!busy} onChange={e=>void select(e.target.files?.[0]??null)}/></label>
      {file&&<p className="master-muted">{file.sourceRows.toLocaleString()} source rows · {rows.length.toLocaleString()} evidence rows ready for preview · {file.skipped.toLocaleString()} source rows skipped · {file.duplicates.toLocaleString()} duplicate evidence rows removed locally.</p>}
      <div className="master-actions"><button type="button" disabled={blocked||!!busy||!rows.length} onClick={()=>void run('preview')}>Preview prices</button>
        <button type="button" disabled={blocked||!!busy||!complete||report?.mode!=='preview'||!!report?.invalid||!report?.ready||report.total!==rows.length} onClick={()=>void run('import')}>Import pending evidence</button>
        {(busy==='preview'||busy==='import')&&<button type="button" disabled={stopping} onClick={()=>{stop.current=true;setStopping(true);}}>{stopping?'Stopping after current batch…':'Stop after current batch'}</button>}</div>
      {error&&<p role="alert" className="master-notice">{error}</p>}
      {busy==='read'&&<p role="status">Reading CSV…</p>}
      {(busy==='preview'||busy==='import')&&<div role="status"><progress value={report?.total??0} max={rows.length}/><p>{busy==='preview'?'Previewing':'Importing'} {report?.total??0} / {rows.length} evidence rows. Keep this page open.</p></div>}
      {report&&<><p role="status">{report.total} rows · {report.ready} ready · {report.duplicates} duplicate · {report.invalid} invalid · {report.inserted} imported{complete?' · Complete':''}</p>
        <div className="master-table-wrap"><table className="master-table"><thead><tr><th>Medicine</th><th>BDT / pack</th><th>Result</th></tr></thead>
        <tbody>{report.rows.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(r=><tr key={r.row}><td>{r.medicine?.brandName??r.masterRecordId}<small>{r.medicine?.manufacturer} · {r.medicine?.strength} · {r.medicine?.dosageForm}</small></td><td>{r.amountBdt} / {r.priceBasis}<small>{r.packDescription}</small></td><td>{r.state}<small>{r.message}</small></td></tr>)}</tbody></table></div>
        {pageCount>1&&<div className="master-actions"><button type="button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous results</button><span>{currentPage+1} / {pageCount}</span><button type="button" disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)}>Next results</button></div>}
      </>}
    </div>}
  </section>;
}
