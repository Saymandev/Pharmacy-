"use client";
import {Fragment,useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {ArrowUpRight,Check,Filter,Inbox,RefreshCw,Search} from 'lucide-react';
import {api} from '@/lib/api/client';
import {FilterPopover} from '@/components/ui/filter-popover';
import {Select} from '@/components/ui/select';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {billingRequestLabel,billingStatusLabel} from '../shops/billing-portal-policy';
import {validBillingRequestPage,requestStates,requestKinds,type BillingRequestPage,type BillingRequestRow} from './billing-request-directory-policy';
import {BillingRequestInlineReview} from './billing-request-inline-review';

export function BillingRequestDirectory({blocked,canManage=false,canApprovePlan=false,canViewProofs=false,onLock=()=>{},onSaved=()=>{},onOpenShop,onOpenPlan,revision=0,initialStatus='OPEN'}:{initialStatus?:'OPEN'|'PENDING';blocked:boolean;canManage?:boolean;canApprovePlan?:boolean;canViewProofs?:boolean;onLock?:(locked:boolean)=>void;onSaved?:()=>void;onOpenShop:(id:string)=>void;onOpenPlan?:(id:string)=>void;revision?:number}){
 const {t,language}=useLanguage(),filterId=useId(),filterButton=useRef<HTMLButtonElement>(null),heading=useRef<HTMLHeadingElement>(null);
 const [filtersOpen,setFiltersOpen]=useState(false),[selectedRequest,setSelectedRequest]=useState<BillingRequestRow|null>(null);
 const [search,setSearch]=useState(''),[draftStatus,setDraftStatus]=useState<string>(initialStatus),[draftKind,setDraftKind]=useState('');
 const [query,setQuery]=useState({page:1,search:'',status:initialStatus as string,kind:''}),[reload,setReload]=useState(0);
 const [result,setResult]=useState<{key:string;data:BillingRequestPage|null;error:string}>({key:'',data:null,error:''});
 const key=new URLSearchParams({page:String(query.page),search:query.search,...(query.status?{status:query.status}:{}),...(query.kind?{kind:query.kind}:{})}).toString();
 const current=result.key===key?result:null,data=current?.data,error=current?.error;
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  queueMicrotask(()=>{if(active)setResult({key,data:null,error:''});});
  void api.get<unknown>('/platform/billing-requests?'+key,{signal:controller.signal}).then(value=>{
   if(!active)return;if(!validBillingRequestPage(value,query.page))throw Error('Billing request directory could not be verified.');
   if(query.page>Math.max(1,value.pagination.totalPages)){setQuery(q=>({...q,page:Math.max(1,value.pagination.totalPages)}));return;}
   setResult({key,data:value,error:''});
  }).catch(cause=>{if(active)setResult({key,data:null,error:cause instanceof Error?cause.message:'Billing requests could not be loaded.'});});
  return()=>{active=false;controller.abort();};
 },[key,query.page,reload,revision]);
 function closeFilters(){setFiltersOpen(false);filterButton.current?.focus({preventScroll:true});}
 function apply(event:FormEvent){event.preventDefault();setQuery({page:1,search:search.trim(),status:draftStatus,kind:draftKind});if(filtersOpen)closeFilters();}
 function selectStatus(status:string){setDraftStatus(status);setQuery({page:1,search:search.trim(),status,kind:draftKind});}
 const number=(value:number)=>value.toLocaleString(language==='bn'?'bn-BD':'en-BD');
 const pagination=data&&data.pagination.totalPages>1?<nav aria-label={t('Billing request pages')}><button type="button" disabled={blocked||!data.pagination.hasPreviousPage} onClick={()=>{setQuery(q=>({...q,page:q.page-1}));heading.current?.focus({preventScroll:true});}}>{t('Previous')}</button><span>{number(query.page)} / {number(data.pagination.totalPages)}</span><button type="button" disabled={blocked||!data.pagination.hasNextPage} onClick={()=>{setQuery(q=>({...q,page:q.page+1}));heading.current?.focus({preventScroll:true});}}>{t('Next')}</button></nav>:null;
 return <section className="billing-request-directory" aria-label={t('All shop billing requests')}>
  <header><div><p className="platform-eyebrow">{t('BILLING INBOX')}</p><h2 ref={heading} tabIndex={-1}>{t('All shop billing requests')}</h2><p>{t('Open a specific owner request below to review and respond without leaving this inbox.')}</p></div><button type="button" disabled={blocked||!current||!data&&!error} onClick={()=>setReload(value=>value+1)}><RefreshCw size={15}/>{t('Reload requests')}</button></header>
  <form className="billing-directory-toolbar" onSubmit={apply}>
   <label><Search size={17}/><span className="sr-only">{t('Search billing requests by shop')}</span><input value={search} disabled={blocked} maxLength={200} onChange={event=>setSearch(event.target.value)} placeholder={t('Search shop name or slug…')}/></label>
   <button type="submit" disabled={blocked}>{t('Search')}</button><button ref={filterButton} type="button" disabled={blocked} aria-expanded={filtersOpen} aria-controls={filtersOpen?filterId:undefined} onClick={()=>setFiltersOpen(open=>!open)}><Filter size={15}/>{t('Filters')}{(query.status||query.kind)&&<span className="billing-directory-filter-count">{number(Number(!!query.status)+Number(!!query.kind))}</span>}</button>
  </form>
  {filtersOpen&&<FilterPopover id={filterId} anchorRef={filterButton} width={320} className="shops-filter-popup billing-directory-filter" onClose={closeFilters}><form onSubmit={apply}><label>{t('Request status')}<Select aria-label={t('Request status')} value={draftStatus} disabled={blocked} onChange={event=>setDraftStatus(event.target.value)}><option value="">{t('All statuses')}</option><option value="PENDING">{t('Needs review')}</option>{requestStates.map(state=><option key={state} value={state}>{t(billingStatusLabel(state))}</option>)}</Select></label><label>{t('Request type')}<Select aria-label={t('Request type')} value={draftKind} disabled={blocked} onChange={event=>setDraftKind(event.target.value)}><option value="">{t('All request types')}</option>{requestKinds.map(kind=><option key={kind} value={kind}>{t(billingRequestLabel(kind))}</option>)}</Select></label><button type="submit" disabled={blocked}><Check size={16}/>{t('Apply filters')}</button></form></FilterPopover>}
  <div className="billing-directory-tabs" aria-label={t('Request status shortcuts')}>{['PENDING','OPEN','ACKNOWLEDGED',''].map(status=><button type="button" key={status} disabled={blocked} aria-pressed={query.status===status} onClick={()=>selectStatus(status)}>{t(status==='PENDING'?'Needs review':status?billingStatusLabel(status):'All requests')}</button>)}<button type="button" disabled={blocked} onClick={()=>{setSearch('');setDraftKind('');setDraftStatus('');setQuery({page:1,search:'',kind:'',status:''});}}>{t('Clear filters')}</button></div>
  {error?<div className="billing-directory-empty" role="alert"><Inbox size={24}/><p>{t(error)}</p><button type="button" disabled={blocked} onClick={()=>setReload(value=>value+1)}>{t('Try again')}</button></div>:!data?<DataSkeleton rows={4}>{t('Loading billing requests…')}</DataSkeleton>:<>
   <div className="billing-directory-results" role="status"><span>{t('Matching requests')}: <strong>{number(data.pagination.totalItems)}</strong></span>{pagination}</div>
   {data.data.length?<div className="billing-directory-table"><table><thead><tr>{['Shop','Request type','Request status','Received','Review'].map(label=><th scope="col" key={label}>{t(label)}</th>)}</tr></thead><tbody>{data.data.map(row=><Fragment key={row.id}><tr><td data-label={t('Shop')}><strong>{row.shop.name}</strong><small>{row.shop.slug}</small></td><td data-label={t('Request type')}>{t(billingRequestLabel(row.kind))}</td><td data-label={t('Request status')}><span className="billing-directory-status" data-state={row.status}>{t(billingStatusLabel(row.status))}</span></td><td data-label={t('Received')}><time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleDateString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka',month:'short',day:'numeric',year:'numeric'})}</time></td><td><div className="billing-request-directory-actions"><button type="button" disabled={blocked} aria-expanded={selectedRequest?.id===row.id} aria-label={`${t('Review request')} · ${t(billingRequestLabel(row.kind))} · ${row.shop.name}`} onClick={()=>setSelectedRequest(selectedRequest?.id===row.id?null:row)}>{t('Review request')}</button><button type="button" disabled={blocked} aria-label={`${t('Open billing for')} ${row.shop.name}`} onClick={()=>onOpenShop(row.shop.id)}>{t('Review shop')}<ArrowUpRight size={15}/></button></div></td></tr>{selectedRequest?.id===row.id&&<tr className="billing-directory-review-row"><td colSpan={5}><BillingRequestInlineReview key={row.id} target={row.shop.id} requestId={row.id} kind={row.kind} canManage={canManage} canApprovePlan={canApprovePlan} canViewProofs={canViewProofs} blocked={blocked} onLock={onLock} onSaved={()=>{setSelectedRequest(null);setReload(v=>v+1);onSaved();}} onClose={()=>setSelectedRequest(null)} onOpenShop={()=>onOpenShop(row.shop.id)} onOpenPlan={onOpenPlan?()=>onOpenPlan(row.shop.id):undefined}/></td></tr>}</Fragment>)}</tbody></table></div>:<div className="billing-directory-empty"><Inbox size={28}/><h3>{t('No matching requests')}</h3><p>{t('Try another shop name or clear the filters.')}</p></div>}
   {pagination}
  </>}
 </section>;
}
