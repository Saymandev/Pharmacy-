'use client';
import {useState} from 'react';
import {validBulkPriceRequest,validBulkPriceResult,type BulkPriceRow,type BulkPriceResult,type VerificationRecord} from './verification-contract';
import type {createCommercialClient} from '../platform/commercial-client';
const legacyColumns=['masterRecordId','amountBdt','priceBasis','packDescription','sourceType','sourceReference','effectiveDate','reason'] as const;
const columns=['masterRecordId','amountBdt','priceBasis','packDescription','sourceType','sourceReference','effectiveDate','observedDate','reason'] as const;
function readCsv(text:string):string[][]{
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false,closed=false;
  const push=()=>{row.push(cell);cell='';closed=false;};
  const end=()=>{push();if(row.some(v=>v.trim()))rows.push(row);row=[];};
  const s=text.replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(quoted){if(ch==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=ch;continue;}
    if(ch==='"'){if(cell||closed)throw Error('Invalid CSV quotation.');quoted=true;}
    else if(ch===',')push();
    else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&s[i+1]==='\n')i++;end();}
    else {if(closed)throw Error('Invalid characters after quoted CSV field.');cell+=ch;}
  }
  if(quoted)throw Error('Unclosed CSV quotation.');
  if(cell||row.length||closed)end();
  return rows;
}
export function parseBulkPriceCsv(text:string):BulkPriceRow[]{
  const [header,...lines]=readCsv(text);
  const active=header?.length===legacyColumns.length?legacyColumns:columns;
  if(!header||header.length!==active.length||active.some((c,i)=>header[i].trim()!==c))throw Error('Use the downloaded CSV template with the exact column headers.');
  if(lines.length>200)throw Error('Maximum 200 data rows per file.');
  const rows=lines.map((line,i)=>{
    if(line.length!==active.length)throw Error('Invalid column count at data row '+(i+1));
    return Object.fromEntries(active.map((c,j)=>[c,(c==='effectiveDate'||c==='observedDate')?line[j].trim()||null:line[j].trim()]));
  }).filter(r=>r.amountBdt!=='');
  const request={mode:'preview',rows};
  if(!validBulkPriceRequest(request))throw Error('Enter at least one valid row: master ID, positive BDT amount, UNIT/PACK, pack, evidence type/reference, date and reason.');
  return request.rows;
}
const quote=(v:string)=>'"'+v.replace(/"/g,'""')+'"';
function downloadTemplate(records:VerificationRecord[]){
  const rows=records.map(r=>[r.id,'','UNIT','','MANUFACTURER_LABEL','','','','']);
  const csv=[columns.join(','),...rows.map(r=>r.map(quote).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='medicine-reference-price-template.csv';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function BulkPriceImport({records,client,blocked,onImported}:{records:VerificationRecord[];client:()=>ReturnType<typeof createCommercialClient>|null;blocked:boolean;onImported:()=>void}){
  const [rows,setRows]=useState<BulkPriceRow[]>([]),[report,setReport]=useState<BulkPriceResult|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [expanded,setExpanded]=useState(false);
  async function select(file:File|null){
    setReport(null);setRows([]);setError('');
    if(!file)return;
    if(file.size>512*1024){setError('CSV exceeds 512 KB.');return;}
    try{setRows(parseBulkPriceCsv(await file.text()));}catch(e){setError(e instanceof Error?e.message:'Invalid CSV.');}
  }
  async function run(mode:'preview'|'import'){
    const transport=client();if(!transport||blocked||busy||!rows.length)return;
    if(mode==='import'&&(!report||report.mode!=='preview'||report.invalid||!report.ready))return;
    setBusy(true);setError('');
    try{
      const response=await transport.request<unknown>('medicine-master/verification/bulk-prices','POST',{mode,rows},crypto.randomUUID());
      if(!validBulkPriceResult(response))throw Error('Invalid import response.');
      setReport(response);if(mode==='import')onImported();
    }catch(e){setError(e instanceof Error?e.message:'Bulk price request failed.');}
    finally{setBusy(false);}
  }
  return <section className="master-card">
    <h3>Bulk reference price import</h3>
    <p className="master-muted">Download a CSV template for the current search page, fill actual source prices in Excel, save as UTF-8 CSV and preview. Empty amounts are skipped. All imported prices are pending evidence, not shop MRP. DGDA_PRICE_OBSERVATION requires observedDate only; other evidence requires effectiveDate only.</p>
    <div className="master-actions"><button type="button" disabled={blocked||busy||!records.length} onClick={()=>downloadTemplate(records)}>Download CSV template</button>
      <button type="button" disabled={blocked||busy} onClick={()=>setExpanded(v=>!v)}>{expanded?'Hide import':'Import CSV'}</button></div>
    {expanded&&<div className="verify-new-price">
      <label>Price evidence CSV (max 200 rows)<input type="file" accept=".csv,text/csv" disabled={blocked||busy} onChange={e=>void select(e.target.files?.[0]??null)}/></label>
      <p className="master-muted">{rows.length} filled rows ready for preview.</p>
      <div className="master-actions"><button type="button" disabled={blocked||busy||!rows.length} onClick={()=>void run('preview')}>Preview prices</button>
        <button type="button" disabled={blocked||busy||report?.mode!=='preview'||!!report?.invalid||!report?.ready} onClick={()=>void run('import')}>Import pending evidence</button></div>
      {error&&<p role="alert" className="master-notice">{error}</p>}
      {busy&&<p role="status">Processing source evidence…</p>}
      {report&&<><p role="status">{report.total} rows · {report.ready} ready · {report.duplicates} duplicate · {report.invalid} invalid · {report.inserted} imported</p>
        <div className="master-table-wrap"><table className="master-table"><thead><tr><th>Medicine</th><th>BDT / pack</th><th>Result</th></tr></thead>
        <tbody>{report.rows.map(r=><tr key={r.row}><td>{r.medicine?.brandName??r.masterRecordId}<small>{r.medicine?.manufacturer} · {r.medicine?.strength} · {r.medicine?.dosageForm}</small></td><td>{r.amountBdt} / {r.priceBasis}<small>{r.packDescription}</small></td><td>{r.state}<small>{r.message}</small></td></tr>)}</tbody></table></div>
      </>}
    </div>}
  </section>;
}
