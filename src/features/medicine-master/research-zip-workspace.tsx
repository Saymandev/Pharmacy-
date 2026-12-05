'use client';
import {useCallback,useEffect,useState} from 'react';
import {UploadCloud,ShieldAlert} from 'lucide-react';
type Kind='LOCALIZATION'|'CLINICAL_DRAFT'|'CLINICAL_TASK';
type Report={mode:string;type:string;sourceSha256:string;scanned:number;eligible:number;unmatched:number;alreadyImported:number;newCandidates:number;inserted:number;shopPublished:number;clinicalApproved:number;localization:number;clinicalDrafts:number;researchTasks:number};
type Row={kind:Kind;recordKey:string;contentHash:string;payload:Record<string,unknown>};
type ApprovedRow={recordKey:string;contentHash:string;localizedNames:Record<string,string|string[]>;confirmed:true;reason:string};
type Coverage={catalog:{total:number;banglaBrand:number;banglaGeneric:number;banglaManufacturer:number;banglaStrength:number;banglaForm:number;banglish:number;clinicalPublished:number};staging:{localizationRows:number;localizationMedicines:number;localizationLinked:number;clinicalDrafts:number;clinicalTasks:number};prices?:{reviewed:number;historical:number;withoutPrice:number}|null;priceEvidence?:{pendingMedicines:number;unknownBasisMedicines:number;knownBasisMedicines:number;rejectedMedicines:number}|null;manufacturerReferences?:{matched:number;eligible:number;productDefinitions:number;ingredientMatched?:number;ingredientDefinitions?:number;openFdaDefinitions?:number;openFdaMatched?:number;anyReferenceMatched?:number};checkedAt:string};
type Page={data:Row[];pagination:{totalItems:number;totalPages:number}};
const fields=['brandName','genericName','manufacturer','strength','dosageForm'] as const;
const labels=['Brand name','Generic name','Manufacturer','Strength','Dosage form'];
const asObject=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const msg=(err:unknown)=>err instanceof Error?err.message:'Request failed.';
async function responseData<T>(response:Response):Promise<T>{
 const result=await response.json();if(!response.ok||result.success!==true||!result.data)throw new Error(result.message||'Request failed.');return result.data as T;
}
const base='/api/backend/platform/medicine-master/research-uploads';
export function MedicineResearchZipWorkspace({disabled}:{disabled:boolean}){
 const [type,setType]=useState<'bangla'|'clinical'>('bangla'),[archive,setArchive]=useState<File|null>(null),[preview,setPreview]=useState<Report|null>(null),[report,setReport]=useState<Report|null>(null);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[note,setNote]=useState('');
 const [kind,setKind]=useState<Kind>('LOCALIZATION'),[page,setPage]=useState(1),[query,setQuery]=useState(''),[search,setSearch]=useState(''),[result,setResult]=useState<Page|null>(null),[refresh,setRefresh]=useState(0),[loading,setLoading]=useState(false);
 const [coverage,setCoverage]=useState<Coverage|null>(null),[coverageError,setCoverageError]=useState(''),[coverageLoading,setCoverageLoading]=useState(true);
 const [aliases,setAliases]=useState('');
 const [batch,setBatch]=useState<ApprovedRow[]>([]);
 const [selected,setSelected]=useState<Row|null>(null),[names,setNames]=useState<Record<string,string>>({}),[confirmed,setConfirmed]=useState(false),[reason,setReason]=useState('');
 const load=useCallback(async(signal:AbortSignal)=>{
  const q=new URLSearchParams({kind,page:String(page),limit:'20',...(search?{search}:{})});
  const data=await responseData<Page>(await fetch(base+'?'+q,{credentials:'same-origin',cache:'no-store',signal}));
  if(!Array.isArray(data.data)||!data.pagination)throw Error('Invalid review queue response.');
  return data;
 },[kind,page,search]);
 useEffect(()=>{const controller=new AbortController();let active=true;queueMicrotask(()=>{if(!active)return;setLoading(true);setResult(null);void load(controller.signal).then(v=>{if(active)setResult(v);}).catch(e=>{if(active)setError(msg(e));}).finally(()=>{if(active)setLoading(false);});});return()=>{active=false;controller.abort();};},[load,refresh]);
 useEffect(()=>{
  const controller=new AbortController();let active=true;
  queueMicrotask(()=>{if(!active)return;setCoverageLoading(true);setCoverageError('');setCoverage(null);
   void fetch(base+'/coverage',{credentials:'same-origin',cache:'no-store',signal:controller.signal}).then(responseData<Coverage>).then(data=>{
    if(!data.catalog||!data.staging||!Object.values(data.catalog).every(Number.isFinite)||!Object.values(data.staging).every(Number.isFinite))throw Error('Invalid coverage response.');
    if(active)setCoverage(data);
   }).catch(e=>{if(active)setCoverageError(msg(e));}).finally(()=>{if(active)setCoverageLoading(false);});
  });
  return()=>{active=false;controller.abort();};
 },[refresh]);
 function choose(next:'bangla'|'clinical'){
  setType(next);setArchive(null);setPreview(null);setReport(null);setError('');setNotice('');setSelected(null);setPage(1);setQuery('');setSearch('');setKind(next==='bangla'?'LOCALIZATION':'CLINICAL_DRAFT');
 }
 async function upload(mode:'preview'|'import'){
  if(disabled||busy||!archive||archive.size>10*1024*1024||mode==='import'&&!preview)return;
  setBusy(mode);setError('');setNotice('');
  try{
   const form=new FormData();form.set('archive',archive);form.set('type',type);form.set('mode',mode);
   if(mode==='import'&&preview){form.set('sourceSha256',preview.sourceSha256);if(note.trim())form.set('reason',note.trim());}
   const data=await responseData<Report>(await fetch(base+'/import',{method:'POST',body:form,credentials:'same-origin',cache:'no-store'}));
   if(mode==='preview'){setPreview(data);setReport(null);}else{setReport(data);setPreview(null);setRefresh(v=>v+1);setNotice('ZIP imported into internal review queue. No unreviewed data published.');}
  }catch(e){setError(msg(e));}finally{setBusy('');}
 }
 function open(row:Row){
  setSelected(row);setAliases('');setConfirmed(false);setReason('');setNotice('');
  const draft=asObject(row.payload.localizedNames);
  setNames(Object.fromEntries(fields.map(key=>[key,typeof draft[key]==='string'?draft[key] as string:''])));
 }
 async function approve(queue=false){
  if(!selected||selected.kind!=='LOCALIZATION'||!confirmed||reason.trim().length<10||disabled||busy)return;
  const reviewedAliases=[...new Set(aliases.split(',').map(v=>v.trim()).filter(Boolean))];
  if(reviewedAliases.length>20||reviewedAliases.some(v=>v.length<2||v.length>80||!/^[a-zA-Z][a-zA-Z .'-]*$/.test(v))){setError('Use 1–20 comma-separated reviewed Latin-script aliases.');return;}
  const localizedNames:Record<string,string|string[]>=Object.fromEntries(Object.entries(names).filter(([,v])=>v.trim()).map(([k,v])=>[k,v.trim()]));
  if(reviewedAliases.length)localizedNames.aliases=reviewedAliases;
  if(!Object.keys(localizedNames).length)return;
  const entry:ApprovedRow={recordKey:selected.recordKey,contentHash:selected.contentHash,localizedNames,confirmed:true,reason:reason.trim()};
  if(queue){if(batch.length>=10&&!batch.some(r=>r.recordKey===entry.recordKey)){setError('Save this batch before adding more than 10 records.');return;}setBatch(rows=>[...rows.filter(r=>r.recordKey!==entry.recordKey),entry]);setSelected(null);setNotice('Reviewed fields added to batch; not yet published.');return;}
  setBusy('approve');setError('');setNotice('');
  try{
   const data=await responseData<{updated:number}>(await fetch(base+'/approve-localization',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify(entry)}));
   setNotice(data.updated?'Reviewed Bengali names saved. Original English identity and prices unchanged.':'No changes needed.');setSelected(null);setRefresh(v=>v+1);
  }catch(e){setError(msg(e));}finally{setBusy('');}
 }
 async function saveBatch(){
  if(disabled||busy||!batch.length)return;
  const body=JSON.stringify({rows:batch});
  if(new TextEncoder().encode(body).length>30000){setError('Batch exceeds size limit; remove some entries.');return;}
  setBusy('batch');setError('');setNotice('');
  try{
   const data=await responseData<{reviewed:number;updated:number}>(await fetch(base+'/approve-localization-batch',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body}));
   setBatch([]);setNotice(`Reviewed ${data.reviewed} medicines; updated ${data.updated}. No clinical data published.`);setRefresh(v=>v+1);
  }catch(e){setError(msg(e));}finally{setBusy('');}
 }
 const stat=report??preview;
 return <section className="master-card" aria-label="Bangla and clinical ZIP uploads">
  <h3><UploadCloud size={19}/> Research ZIP imports / গবেষণা ZIP ইমপোর্ট</h3>
  <section className="master-card" aria-label="Live medicine data coverage">
   <div className="master-actions"><h3>Live data coverage / ডেটা যাচাই</h3><button type="button" disabled={coverageLoading||!!busy} onClick={()=>setRefresh(v=>v+1)}>Refresh coverage</button></div>
   {coverageLoading?<p role="status">Checking database coverage…</p>:coverageError?<p role="alert">{coverageError}</p>:coverage&&<>
    <div className="master-import-summary"><strong>Imported research</strong><span>Medicine Master total: {coverage.catalog.total.toLocaleString()}</span><span>Distinct Bengali medicine drafts: {coverage.staging.localizationMedicines.toLocaleString()}</span><span>Drafts linked by existing ID: {coverage.staging.localizationLinked.toLocaleString()}</span><span>Unlinked draft IDs: {(coverage.staging.localizationMedicines-coverage.staging.localizationLinked).toLocaleString()}</span><span>All Bengali draft versions: {coverage.staging.localizationRows.toLocaleString()}</span><span>Clinical generic drafts: {coverage.staging.clinicalDrafts.toLocaleString()}</span><span>Clinical research tasks: {coverage.staging.clinicalTasks.toLocaleString()}</span></div>
    <div className="master-import-summary"><strong>Saved catalog information</strong><span>Bengali brand: {coverage.catalog.banglaBrand.toLocaleString()}</span><span>Bengali generic: {coverage.catalog.banglaGeneric.toLocaleString()}</span><span>Bengali manufacturer: {coverage.catalog.banglaManufacturer.toLocaleString()}</span><span>Bengali strength: {coverage.catalog.banglaStrength.toLocaleString()}</span><span>Bengali dosage form: {coverage.catalog.banglaForm.toLocaleString()}</span><span>Banglish aliases: {coverage.catalog.banglish.toLocaleString()}</span><span>Published clinical medicine records: {coverage.catalog.clinicalPublished.toLocaleString()}</span></div>
    {coverage.manufacturerReferences&&<div className="master-import-summary"><strong>Manufacturer reference coverage</strong><span>Exact matched medicine records: {coverage.manufacturerReferences.matched.toLocaleString()}</span><span>Human allopathic records: {coverage.manufacturerReferences.eligible.toLocaleString()}</span><span>Source-backed formulation definitions: {coverage.manufacturerReferences.productDefinitions.toLocaleString()}</span>{coverage.manufacturerReferences.ingredientMatched!==undefined&&<span>General ingredient references: {coverage.manufacturerReferences.ingredientMatched.toLocaleString()}</span>}{coverage.manufacturerReferences.ingredientDefinitions!==undefined&&<span>Ingredient source definitions: {coverage.manufacturerReferences.ingredientDefinitions.toLocaleString()}</span>}{coverage.manufacturerReferences.openFdaDefinitions!==undefined&&<span>Offline openFDA ingredient definitions: {coverage.manufacturerReferences.openFdaDefinitions.toLocaleString()}</span>}{coverage.manufacturerReferences.openFdaMatched!==undefined&&<span>Records matched by openFDA index: {coverage.manufacturerReferences.openFdaMatched.toLocaleString()}</span>}{coverage.manufacturerReferences.anyReferenceMatched!==undefined&&<span>Total records with either reference (deduplicated): {coverage.manufacturerReferences.anyReferenceMatched.toLocaleString()}</span>}<small>Manufacturer matches and general ingredient links are different evidence levels. Neither count represents pharmacist-approved clinical profiles.</small></div>}
    {coverage.prices?<div className="master-import-summary"><strong>Reference price coverage</strong><span>Reviewed prices: {coverage.prices.reviewed.toLocaleString()}</span><span>Historical observations: {coverage.prices.historical.toLocaleString()}</span><span>No published reference price: {coverage.prices.withoutPrice.toLocaleString()}</span><small>Historical values are not certified MRP or shop selling prices.</small></div>:<p>Reference price schema unavailable for coverage check.</p>}
    {coverage.priceEvidence&&<div className="master-import-summary"><strong>Price source evidence</strong><span>Medicines with pending evidence: {coverage.priceEvidence.pendingMedicines.toLocaleString()}</span><span>Pending unit/pack basis: {coverage.priceEvidence.knownBasisMedicines.toLocaleString()}</span><span>Pending unknown basis: {coverage.priceEvidence.unknownBasisMedicines.toLocaleString()}</span><span>Medicines with rejected evidence: {coverage.priceEvidence.rejectedMedicines.toLocaleString()}</span><small>Groups may overlap. Pending evidence is not confirmed MRP.</small></div>}
    <p className="master-muted">Linked IDs do not prove current identity hashes or translation accuracy. Saved fields are counted separately; clinical tasks and drafts are not published medicine records.</p><small>Checked: {new Date(coverage.checkedAt).toLocaleString()}</small>
   </>}
  </section>
  <div className="master-actions"><button type="button" aria-pressed={type==='bangla'} disabled={!!busy} onClick={()=>choose('bangla')}>Bangla Medicine Update</button><button type="button" aria-pressed={type==='clinical'} disabled={!!busy} onClick={()=>choose('clinical')}>Clinical Research Import</button></div>
  <p className="master-muted">{type==='bangla'?'Upload the full Bangla review ZIP. Matching identity hashes are required. Review individual names before applying to Medicine Master.':'Upload bilingual research drafts and research tasks. These are internal evidence only, not approved clinical profiles.'}</p>
  <div className="master-import-field"><label htmlFor="research-review-archive">Select ZIP (max 10 MB)</label><input key={type} id="research-review-archive" type="file" accept=".zip,application/zip" disabled={disabled||!!busy} onChange={e=>{setArchive(e.target.files?.[0]??null);setPreview(null);setReport(null);setError('');setNotice('');}}/></div>
  <div className="master-actions"><button disabled={disabled||!!busy||!archive||archive.size>10*1024*1024} type="button" onClick={()=>void upload('preview')}>{busy==='preview'?'Validating ZIP…':'Preview and validate ZIP'}</button></div>
  {stat&&<div className="master-import-summary" role="status"><strong>{report?'Import result':'ZIP preview'}</strong><span>Scanned: {stat.scanned.toLocaleString()}</span><span>Eligible: {stat.eligible.toLocaleString()}</span><span>Unmatched / changed: {stat.unmatched.toLocaleString()}</span><span>Already staged: {stat.alreadyImported.toLocaleString()}</span><span>New: {stat.newCandidates.toLocaleString()}</span>{type==='clinical'&&<><span>Clinical drafts: {stat.clinicalDrafts}</span><span>Research tasks: {stat.researchTasks}</span></>}{report&&<span>Inserted: {report.inserted.toLocaleString()}</span>}<small>Published to shops: 0</small></div>}
  {preview&&<><div className="master-import-field"><label htmlFor="research-note">Import note (optional)</label><textarea id="research-note" value={note} maxLength={1000} disabled={!!busy} onChange={e=>setNote(e.target.value)}/></div><div className="master-actions"><button disabled={disabled||!!busy||preview.newCandidates===0} type="button" onClick={()=>void upload('import')}>{busy==='import'?'Importing review rows…':'Import into review queue'}</button></div></>}
  {busy==='import'&&<p role="status">Importing in one database transaction. Keep this page open.</p>}
  {error&&<p role="alert" className="master-notice"><ShieldAlert size={16}/>{error}</p>}
  {notice&&<p role="status" className="master-notice">{notice}</p>}
  {batch.length>0&&<section className="master-card"><h3>Reviewed Bengali batch ({batch.length}/10)</h3><p>Only individually confirmed fields are included. Saving applies the whole batch atomically.</p>{batch.map(row=><div key={row.recordKey}><strong>{row.recordKey}</strong><p>{Object.entries(row.localizedNames).map(([key,value])=>key+': '+(Array.isArray(value)?value.join(', '):value)).join(' · ')}</p><button type="button" disabled={!!busy} onClick={()=>setBatch(items=>items.filter(item=>item.recordKey!==row.recordKey))}>Remove</button></div>)}<button type="button" disabled={disabled||!!busy} onClick={()=>void saveBatch()}>Save reviewed batch</button></section>}
  <h3>Internal review queue</h3>
  <div className="master-actions"><label>Type <select value={kind} onChange={e=>{setKind(e.target.value as Kind);setPage(1);setSelected(null);}}><option value="LOCALIZATION">Bengali medicine drafts</option><option value="CLINICAL_DRAFT">Bilingual clinical drafts</option><option value="CLINICAL_TASK">Clinical research tasks</option></select></label><input aria-label="Search review queue" value={query} maxLength={120} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){setSearch(query.trim());setPage(1);}}}/><button type="button" onClick={()=>{setSearch(query.trim());setPage(1);}}>Search</button><button type="button" onClick={()=>setRefresh(v=>v+1)}>Refresh</button></div>
  {loading?<p role="status">Loading review queue…</p>:result&&<><p>{result.pagination.totalItems.toLocaleString()} review records</p><div style={{overflowX:'auto'}}><table><thead><tr><th>Medicine / Generic</th><th>Kind</th><th>Action</th></tr></thead><tbody>{result.data.map(r=><tr key={r.recordKey+r.contentHash}><td>{String(asObject(r.payload.original).brandName??r.payload.genericName??r.recordKey)}</td><td>{r.kind}</td><td><button type="button" disabled={!!busy} onClick={()=>open(r)}>Review</button></td></tr>)}</tbody></table></div><div className="master-actions"><button type="button" disabled={page<=1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>{page} / {Math.max(1,result.pagination.totalPages)}</span><button type="button" disabled={page>=result.pagination.totalPages} onClick={()=>setPage(v=>v+1)}>Next</button></div></>}
  {selected&&<section aria-label="Selected review record"><h3>Review record</h3><button type="button" disabled={!!busy} onClick={()=>setSelected(null)}>Close</button>
   {selected.kind==='LOCALIZATION'?<><p>Compare English identity and Bengali candidates. Unreviewed machine suggestions are not preselected. Clear fields you have not reviewed.</p>
    {fields.map((key,i)=><div className="master-import-field" key={key}><label>{labels[i]} — {String(asObject(selected.payload.original)[key]??'Unavailable')}<input maxLength={300} value={names[key]??''} disabled={disabled||!!busy} onChange={e=>{setNames(v=>({...v,[key]:e.target.value}));setConfirmed(false);}}/></label>{typeof asObject(selected.payload.machineSuggestions)[key]==='string'&&<small>Machine suggestion (unverified): {String(asObject(selected.payload.machineSuggestions)[key])}</small>}</div>)}
    <div className="master-import-field"><label>Reviewed Banglish search aliases (comma separated)<input value={aliases} maxLength={1620} disabled={disabled||!!busy} onChange={e=>{setAliases(e.target.value);setConfirmed(false);}} placeholder="e.g. parasitamol"/></label><small>Only spellings verified for this exact product; leave blank to keep existing aliases.</small></div>
    <label><input type="checkbox" checked={confirmed} disabled={disabled||!!busy} onChange={e=>setConfirmed(e.target.checked)}/> I verified every non-empty Bengali value and Banglish alias against this exact medicine identity.</label><div className="master-import-field"><label>Review note (at least 10 characters)<textarea value={reason} maxLength={1000} disabled={disabled||!!busy} onChange={e=>setReason(e.target.value)}/></label></div><button type="button" disabled={disabled||!!busy||!confirmed||reason.trim().length<10||!Object.values(names).some(v=>v.trim())&&!aliases.trim()} onClick={()=>void approve()}>Save reviewed Bengali names</button><button type="button" disabled={disabled||!!busy||!confirmed||reason.trim().length<10||!Object.values(names).some(v=>v.trim())&&!aliases.trim()} onClick={()=>void approve(true)}>Add reviewed fields to batch</button></>
    :<><p>Internal research only. No approval or publication action is available here. Professional review, local formulation matching and rights clearance are required before publication.</p>
      <h4>{String(selected.payload.genericName??selected.recordKey)}</h4>
      {typeof selected.payload.genericNameBn==='string'&&<p lang="bn">{selected.payload.genericNameBn}</p>}
      {typeof selected.payload.referenceFormulation==='string'&&<p>Reference formulation: {selected.payload.referenceFormulation}</p>}
      {selected.kind==='CLINICAL_DRAFT'&&Object.entries(asObject(selected.payload.sections)).map(([name,value])=>{
        const section=asObject(value);
        return <details key={name} className="master-filter-more"><summary>{name}</summary><div className="master-details-grid"><div><strong>English</strong><p style={{whiteSpace:'pre-wrap'}}>{String(section.en??'')}</p></div><div lang="bn"><strong>বাংলা</strong><p style={{whiteSpace:'pre-wrap'}}>{String(section.bn??'')}</p></div></div>{Array.isArray(section.sources)&&<div><strong>References</strong>{section.sources.filter((url):url is string=>typeof url==='string').map((url,i)=><p key={i} style={{overflowWrap:'anywhere'}}>{url}</p>)}</div>}</details>;
      })}
      <details className="master-filter-more"><summary>Original research payload</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:420,overflow:'auto'}}>{JSON.stringify(selected.payload,null,2)}</pre></details>
    </>}
  </section>}
 </section>;
}
