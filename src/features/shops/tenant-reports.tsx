"use client";
import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {FilterPopover} from '@/components/ui/filter-popover';
import {Select} from '@/components/ui/select';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import type {ShopContext} from './shop-contract';
import {validWorkspaceBootstrap,type WorkspaceBranch} from './workspace-contract';
import {createWorkspaceClient} from './workspace-client';
import {reportDatasets,reportTitles,reportLabels,reportColumns,reportWindow,reportCents,validTenantSummary,validTenantReport,validReportDocument,type ReportDataset,type ReportSelection,type TenantSummary,type TenantReport} from './report-policy';
import {exportTenantReport,summaryMetrics} from './tenant-report-export';
import './tenant-reports.css';
type Kind='summary'|ReportDataset;
function defaults(branchId:string):ReportSelection{const endDate=new Date(Date.now()+21600000).toISOString().slice(0,10);return {branchId,startDate:new Date(Date.parse(endDate)-29*86400000).toISOString().slice(0,10),endDate,search:''};}
export function TenantReports({context,branch,onOpenChange}:{context:ShopContext;branch:WorkspaceBranch;onOpenChange:(open:boolean)=>void}){const {t}=useLanguage(),[open,setOpen]=useState(false);return <><div className="tenant-inline-toolbar"><p>{t('Explore branch reports and download verified PDF or CSV exports.')}</p><button onClick={()=>{onOpenChange(true);setOpen(true);}}>{t('Open tenant reports')}</button></div><ReportManager key={open?'modal':'inline'} context={context} branch={branch} inline={!open} onClose={()=>{onOpenChange(false);setOpen(false);}}/></>;}
function ReportManager({context,branch,onClose,inline=false}:{context:ShopContext;branch:WorkspaceBranch;onClose:()=>void;inline?:boolean}){
 const {t:translate,language}=useLanguage(),dialog=useRef<HTMLDialogElement>(null),client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),alive=useRef(false),exportGuard=useRef(false),abort=useRef<AbortController|null>(null),filterId=useId();
 const t=(s:string)=>s.split(' · ').map(part=>translate(part)).join(' · ');
 const [kind,setKind]=useState<Kind>('summary'),[draft,setDraft]=useState(()=>defaults(branch.id)),[query,setQuery]=useState({selection:defaults(branch.id),page:1}),[reload,setReload]=useState(0),[stored,setSnapshot]=useState<TenantSummary|TenantReport|null>(null),[loadedKey,setLoadedKey]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState(''),[exportError,setExportError]=useState(''),[exporting,setExporting]=useState(false);
 const filterTrigger=useRef<HTMLButtonElement>(null);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [filterError,setFilterError]=useState('');
 const [branchSearch,setBranchSearch]=useState('');
 const [reportBranches,setReportBranches]=useState<WorkspaceBranch[]>([branch]);
 const [branchLookup,setBranchLookup]=useState('');
 const [branchError,setBranchError]=useState('');
 const [branchLoading,setBranchLoading]=useState(false);
 const dateFormatter=new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-BD',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const selectedBranch=reportBranches.find(row=>row.id===query.selection.branchId)??branch;
 function closeFilters(){setFilterError('');setFiltersOpen(false);filterTrigger.current?.focus({preventScroll:true});}
 useEffect(()=>{
  if(!filtersOpen)return;
  let active=true;
  queueMicrotask(async()=>{
   if(!active||!client.current)return;
   setBranchLoading(true);setBranchError('');
   try{
    const value=await client.current.bootstrap(undefined,branchLookup);
    if(!active)return;
    if(!validWorkspaceBootstrap(value,context))throw new Error('Report branches could not be verified.');
    setReportBranches(previous=>[...new Map([...previous,...value.branches.items].map(row=>[row.id,row])).values()]);
   }catch(cause){if(active)setBranchError(cause instanceof Error?cause.message:'Report branches could not be loaded.');}
   finally{if(active)setBranchLoading(false);}
  });
  return()=>{active=false;};
 },[filtersOpen,branchLookup,context]);
 const reportKey=JSON.stringify([context.tenant.id,kind,query,reload]),snapshot=loadedKey===reportKey?stored:null;
 const dirty=draft.branchId!==query.selection.branchId||draft.startDate!==query.selection.startDate||draft.endDate!==query.selection.endDate||kind!=='summary'&&draft.search!==query.selection.search,canExport=context.permissions.includes('report:export')&&!loading&&!dirty&&!!snapshot&&!error;
 useEffect(()=>{const node=dialog.current;if(!inline)node?.showModal();const session=sessionBoundary.capture().signal,controller=new AbortController(),transport=createWorkspaceClient(context.tenant.id,session);abort.current=controller;const cancel=()=>controller.abort();session.addEventListener('abort',cancel,{once:true});client.current=transport;alive.current=true;return()=>{alive.current=false;controller.abort();session.removeEventListener('abort',cancel);transport.dispose();if(!inline)node?.close();};},[context.tenant.id,inline]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;setLoading(true);setSnapshot(null);setError('');setExportError('');void client.current!.report(kind,query.selection,query.page).then(value=>{if(!active)return;if(!(kind==='summary'?validTenantSummary(value,context.tenant.id,query.selection):validTenantReport(value,context.tenant.id,query.selection,kind,query.page)))throw new Error('Report scope or totals could not be verified.');setSnapshot(value as TenantSummary|TenantReport);setLoadedKey(reportKey);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Report could not be loaded.');}).finally(()=>{if(active)setLoading(false);});});return()=>{active=false;};},[context.tenant.id,kind,query,reload,reportKey]);
 function apply(e:FormEvent){e.preventDefault();if(exportGuard.current)return;const selection={...draft,search:kind==='summary'?'':draft.search};if(!reportWindow(selection)){setFilterError('Choose a valid report window of at most 366 days ending today or earlier');return;}setQuery({selection,page:1});closeFilters();}
 function change(value:Kind){if(exportGuard.current)return;setKind(value);setDraft(q=>({...q,search:''}));setQuery(q=>({...q,page:1,selection:{...q.selection,search:''}}));}
 async function download(format:'csv'|'pdf'|'print'){if(exportGuard.current||!canExport||!client.current)return;exportGuard.current=true;setExporting(true);setExportError('');try{const value=await client.current.report(kind,query.selection,1,true);if(!alive.current)return;if(!(kind==='summary'?validTenantSummary(value,context.tenant.id,query.selection):validReportDocument(value,context.tenant.id,query.selection,kind)))throw new Error('Export scope or rows could not be verified.');await exportTenantReport(kind,value as Parameters<typeof exportTenantReport>[1],format,{tenantName:context.tenant.name,branchName:selectedBranch.name,startDate:query.selection.startDate,endDate:query.selection.endDate,search:query.selection.search,language},t,abort.current!.signal);}catch(cause){if(alive.current)setExportError(cause instanceof Error?cause.message:'Report export failed.');}finally{exportGuard.current=false;if(alive.current)setExporting(false);}}
 function close(){if(!exportGuard.current)onClose();}
 const number=(value:string)=>{const c=reportCents(value),n=c<BigInt(0)?-c:c;return `${c<BigInt(0)?'− ':''}BDT ${new Intl.NumberFormat(language==='bn'?'bn-BD':'en-BD').format(n/BigInt(100))}.${String(n%BigInt(100)).padStart(2,'0')}`;};
 function cell(key:string,value:unknown){if(value===null||value===undefined)return '—';if(['net','paidAtEnd','dueReductionAtEnd','dueAtEnd','amount'].includes(key))return number(String(value));if(['eventAt','documentDate','completedAt'].includes(key))return new Date(String(value)).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'});return t(String(value));}
 return <dialog ref={dialog} open={inline||undefined} className={`tenant-reports-dialog${inline?' tenant-inline-panel':''}`} aria-label={inline?t('Reports workspace'):t('Tenant reports')} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget&&!inline){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}}>
 <header><div><h2>{t('Reports')}</h2><p>{context.tenant.name} · {selectedBranch.name}</p></div>{!inline&&<button aria-label={t('Close reports')} disabled={exporting} onClick={close}>×</button>}</header>
 <div className="tenant-reports-body"><div className="tenant-report-toolbar"><label>{t('Report type')}<Select aria-label={t('Report type')} value={kind} disabled={exporting} onChange={e=>change(e.target.value as Kind)}><option value="summary">{t('Pharmacy summary')}</option>{reportDatasets.map(k=><option key={k} value={k}>{t(reportTitles[k])}</option>)}</Select></label><button ref={filterTrigger} type="button" aria-expanded={filtersOpen} onClick={()=>filtersOpen?closeFilters():setFiltersOpen(true)} disabled={exporting}>{t('Date filters')}</button><button disabled={loading||exporting||dirty} onClick={()=>setReload(r=>r+1)}>{t('Reload report')}</button><button disabled={!canExport||exporting} onClick={()=>void download('pdf')}>{t(exporting?'Preparing export…':'Download PDF')}</button><button disabled={!canExport||exporting} onClick={()=>void download('csv')}>{t('Export CSV')}</button><button disabled={!canExport||exporting} onClick={()=>void download('print')}>{t('Print report')}</button></div>
 {filtersOpen&&<FilterPopover className="tenant-report-filters" id={filterId} width={380} anchorRef={filterTrigger} onClose={closeFilters}><form onSubmit={apply}>
 <label>{t('Report branch')}<Select aria-label={t('Report branch')} value={draft.branchId} disabled={branchLoading} onChange={e=>setDraft(q=>({...q,branchId:e.target.value}))}>{reportBranches.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>
 <label>{t('Search branches')}<input value={branchSearch} maxLength={100} onChange={e=>setBranchSearch(e.target.value)}/></label>
 <button type="button" onClick={()=>setBranchLookup(branchSearch.trim())}>{t('Search branches')}</button>
 {branchError&&<p role="alert">{t(branchError)}</p>}
<label>{t('From date')}<input type="date" required value={draft.startDate} onChange={e=>setDraft(q=>({...q,startDate:e.target.value}))}/></label><label>{t('To date')}<input type="date" required value={draft.endDate} onChange={e=>setDraft(q=>({...q,endDate:e.target.value}))}/></label>{filterError&&<p role="alert">{t(filterError)}</p>}<p>{t('Use up to 366 days. Times are shown in Asia/Dhaka.')}</p><button type="submit">{t('Apply report filters')}</button></form></FilterPopover>}
 <p className="tenant-report-period">{dateFormatter.formatRange(new Date(query.selection.startDate),new Date(query.selection.endDate))} · Asia/Dhaka</p>
 {kind!=='summary'&&<form className="tenant-report-search" onSubmit={apply}><label>{t('Search report reference')}<input maxLength={200} disabled={exporting} value={draft.search} onChange={e=>setDraft(q=>({...q,search:e.target.value}))}/></label><button type="submit" disabled={exporting}>{t('Search')}</button></form>}
 {!filtersOpen&&filterError&&<p role="alert">{t(filterError)}</p>}{dirty&&<p role="status">{t('Filters changed. Apply them before downloading.')}</p>}{error&&<p role="alert">{t(error)}</p>}{exportError&&<p role="alert">{t(exportError)}</p>}
 <aside>{t('Sales use completion date. Old invoice payments count as collections on payment day. Advance application is not a new receipt.')}</aside>
 {loading?<DataSkeleton rows={6}>{t('Loading reports…')}</DataSkeleton>:snapshot&&<><p className="tenant-report-snapshot">{t('As of')}: {new Date(snapshot.meta.asOf).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</p>
 {kind==='summary'?<><div className="tenant-report-metrics">{summaryMetrics(snapshot as TenantSummary).map(metric=><article key={metric.label}><span>{t(metric.label)}</span><strong>{metric.key==='count'?String(metric.value):number(String(metric.value))}</strong></article>)}</div><p>{t('Outstanding due includes earlier invoices. Net collections are receipts minus refunds, not profit or account balance.')}</p></>:<><div className="tenant-report-table tenant-report-responsive-table" tabIndex={0}><table><caption>{t(reportTitles[kind])} · {t('Amounts in BDT')}</caption><thead><tr>{reportColumns[kind].map(k=><th key={k} scope="col">{t(reportLabels[k]??k)}</th>)}</tr></thead><tbody>{(snapshot as TenantReport).data.map(row=><tr key={row.id}>{reportColumns[kind].map(k=><td key={k} data-label={t(reportLabels[k]??k)} data-direction={k==='flowType'?row[k]:undefined}>{cell(k,row[k])}</td>)}</tr>)}</tbody></table></div>{!(snapshot as TenantReport).data.length&&<p role="status">{t('No report records for this branch and period.')}</p>}<nav aria-label={t('Report pages')}><span>{t('Records')}: {(snapshot as TenantReport).pagination.totalItems}</span><button disabled={exporting||loading||!(snapshot as TenantReport).pagination.hasPreviousPage} onClick={()=>setQuery(q=>({...q,page:q.page-1}))}>{t('Previous')}</button><span>{query.page} / {Math.max(1,(snapshot as TenantReport).pagination.totalPages)}</span><button disabled={exporting||loading||!(snapshot as TenantReport).pagination.hasNextPage} onClick={()=>setQuery(q=>({...q,page:q.page+1}))}>{t('Next')}</button></nav><p>{t('Downloads include all matching rows, up to 5000. Larger exports require narrower filters.')}</p></>}
 </>}
 </div></dialog>;
}
