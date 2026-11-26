"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowUpRight,ReceiptText,X} from 'lucide-react';
import {Select} from '@/components/ui/select';
import {DataSkeleton} from '@/components/ui/skeleton';
import {FilterButton,FilterModal} from '@/components/ui/filter-modal';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {type ShopContext} from './shop-contract';
import {type WorkspaceBranch} from './workspace-contract';
import {createWorkspaceClient} from './workspace-client';
import {validCatalogPage,type CatalogMeta} from './catalog-contract';
import {validSaleDetail,validSaleRecord,type SaleDetail,type SaleRecord} from './sales-policy';
import './customer-sales-history.css';

const money=(value:number|string)=>`BDT ${Number(value).toFixed(2)}`;
const dateTime=(value:string)=>new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'});
const statuses=['pending','completed','rejected','returned'] as const;

export function CustomerSalesHistory({context,branch,customerId,refresh}:{context:ShopContext;branch:WorkspaceBranch;customerId:string;refresh:number}){
 const {t}=useLanguage(),client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),invoiceDialog=useRef<HTMLDialogElement>(null),invoiceTrigger=useRef<HTMLButtonElement|null>(null),filterTrigger=useRef<HTMLButtonElement>(null);
 const [draft,setDraft]=useState({search:'',status:'',startDate:'',endDate:''}),[query,setQuery]=useState({page:1,filters:{customerId} as Record<string,string>}),[rows,setRows]=useState<SaleRecord[]>([]),[meta,setMeta]=useState<CatalogMeta|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[filtersOpen,setFiltersOpen]=useState(false);
 const [invoice,setInvoice]=useState<SaleDetail|null>(null),[invoiceBusy,setInvoiceBusy]=useState(false),[invoiceError,setInvoiceError]=useState('');
 const revision=useRef(0);
 useEffect(()=>{const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal),sequence=revision;client.current=transport;return()=>{sequence.current++;transport.dispose();};},[context.tenant.id]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;setBusy(true);setError('');setRows([]);setMeta(null);void client.current!.sales(branch.id,query.page,query.filters).then(value=>{
  if(!active)return;
  if(!validCatalogPage(value,query.page,(row):row is SaleRecord=>validSaleRecord(row,context.tenant.id,branch.id)&&row.customerId===customerId))throw new Error('Customer sales could not be verified.');
  setRows(value.data);setMeta(value.meta);
 }).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Customer sales could not be loaded.');}).finally(()=>{if(active)setBusy(false);});});return()=>{active=false;};},[context.tenant.id,branch.id,customerId,query,refresh]);
 useEffect(()=>{const node=invoiceDialog.current;if(!node)return;if(invoiceBusy||invoice||invoiceError){if(!node.open)node.showModal();}else if(node.open)node.close();},[invoiceBusy,invoice,invoiceError]);
 function closeInvoice(){revision.current++;setInvoice(null);setInvoiceBusy(false);setInvoiceError('');invoiceTrigger.current?.focus({preventScroll:true});}
 async function openInvoice(id:string,trigger:HTMLButtonElement){if(!client.current)return;invoiceTrigger.current=trigger;const current=++revision.current;setInvoice(null);setInvoiceError('');setInvoiceBusy(true);try{
  const value=await client.current.sale(id);
  if(current!==revision.current)return;
  if(!validSaleDetail(value,context.tenant.id,branch.id)||value.customerId!==customerId||value.id!==id)throw new Error('Customer invoice could not be verified.');
  setInvoice(value);
 }catch(cause){if(current===revision.current)setInvoiceError(cause instanceof Error?cause.message:'Invoice could not be loaded.');}finally{if(current===revision.current)setInvoiceBusy(false);}}
 const activeFilters=['status','startDate','endDate'].filter(key=>(query.filters[key]??'').trim()).length;
 function openFilters(){setDraft(value=>({...value,status:query.filters.status??'',startDate:query.filters.startDate??'',endDate:query.filters.endDate??''}));setFiltersOpen(true);}
 function closeFilters(){setDraft(value=>({...value,status:query.filters.status??'',startDate:query.filters.startDate??'',endDate:query.filters.endDate??''}));setFiltersOpen(false);}
 function apply(){if(draft.startDate&&draft.endDate&&draft.startDate>draft.endDate){setError('Start date must be on or before end date.');return;}setError('');setQuery({page:1,filters:{customerId,...Object.fromEntries(Object.entries(draft).filter(([,value])=>!!value.trim()))}});setFiltersOpen(false);}
 function submitSearch(event:FormEvent){event.preventDefault();apply();}
 function clear(){setDraft({search:'',status:'',startDate:'',endDate:''});setQuery({page:1,filters:{customerId}});setFiltersOpen(false);setError('');}
 return <section className="customer-sales-history" aria-label={t('Customer sales history')}>
  <div className="customer-section-heading"><div><h3>{t('Customer sales history')}</h3><p>{t('Invoices in the selected branch only.')}</p></div><span className="customer-section-count">{meta?.totalItems??'—'} {t('invoices')}</span></div>
  <form className="customer-sales-toolbar" onSubmit={submitSearch}>
   <label>{t('Invoice search')}<input type="search" maxLength={200} value={draft.search} onChange={event=>setDraft(v=>({...v,search:event.target.value}))} placeholder={t('Invoice number')}/></label>
   <button type="submit">{t('Search')}</button>
   <FilterButton count={activeFilters} onClick={openFilters} expanded={filtersOpen} buttonRef={filterTrigger}/>
   <button type="button" onClick={clear}>{t('Clear')}</button>
  </form>
  {filtersOpen&&<FilterModal open={filtersOpen} onClose={closeFilters} title={t('Customer sales filters')} activeCount={activeFilters} onApply={apply} onClear={clear}>
   <label>{t('Status')}<Select aria-label={t('Status')} value={draft.status} onChange={event=>setDraft(v=>({...v,status:event.target.value}))}><option value="">{t('All')}</option>{statuses.map(status=><option value={status} key={status}>{t(status)}</option>)}</Select></label>
   <label>{t('From date')}<input type="date" value={draft.startDate} onChange={event=>setDraft(v=>({...v,startDate:event.target.value}))}/></label>
   <label>{t('To date')}<input type="date" value={draft.endDate} onChange={event=>setDraft(v=>({...v,endDate:event.target.value}))}/></label>
  </FilterModal>}
  {error&&<p role="alert">{t(error)}</p>}
  {busy?<DataSkeleton rows={3}>{t('Loading…')}</DataSkeleton>:<><ul className="customer-sales-list">{rows.map(row=><li key={row.id}><button type="button" onClick={event=>void openInvoice(row.id,event.currentTarget)} aria-label={`${t('Open invoice')} ${row.invoiceNumber}`}>
   <span className="customer-sale-icon"><ReceiptText size={20}/></span><span className="customer-sale-main"><strong>{row.invoiceNumber}</strong><small>{dateTime(row.createdAt)}</small><span className="customer-sale-status" data-status={row.status}>{t(row.status)}</span></span><span className="customer-sale-amounts"><strong>{money(row.netPrice)}</strong><small>{t('Paid')}: {money(row.paidAmount)}</small><small className={Number(row.dueAmount)>0?'customer-sale-due':undefined}>{t('Outstanding due')}: {money(row.dueAmount)}</small></span><ArrowUpRight size={17} aria-hidden="true"/>
  </button></li>)}</ul>{!rows.length&&<p className="customer-sales-empty">{t('No sales found for this customer in the selected branch.')}</p>}
  <nav aria-label={t('Customer sales pages')}><button type="button" disabled={!meta?.hasPreviousPage} onClick={()=>setQuery(v=>({...v,page:v.page-1}))}>{t('Previous')}</button><span>{query.page} / {Math.max(1,meta?.totalPages??0)}</span><button type="button" disabled={!meta?.hasNextPage} onClick={()=>setQuery(v=>({...v,page:v.page+1}))}>{t('Next')}</button></nav></>}
  <dialog ref={invoiceDialog} className="tenant-customer-dialog customer-invoice-dialog" aria-label={t('Invoice details')} onCancel={event=>{event.preventDefault();closeInvoice();}} onClick={event=>{if(event.target!==event.currentTarget)return;const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeInvoice();}}>
   <header><div><h2>{invoice?.invoiceNumber??t('Invoice details')}</h2><p>{invoice?`${dateTime(invoice.createdAt)} · ${t(invoice.status)} · ${t(invoice.paymentStatus)}`:t('Loading invoice…')}</p></div><button type="button" onClick={closeInvoice} aria-label={t('Close invoice details')}><X size={18}/></button></header>
   <div className="tenant-customer-body">{invoiceBusy?<DataSkeleton rows={3}>{t('Loading invoice…')}</DataSkeleton>:invoiceError?<p role="alert">{t(invoiceError)}</p>:invoice&&<>
    <div className="customer-invoice-metrics">{[[t('Net total'),invoice.netPrice],[t('Paid'),invoice.paidAmount],[t('Outstanding due'),invoice.dueAmount],[t('Advance applied'),invoice.advanceApplied]].map(([label,value])=><div key={label}><span>{label}</span><strong>{money(value)}</strong></div>)}</div>
    <h3>{t('Invoice items')}</h3><ul className="customer-invoice-lines">{invoice.saleItems.map(line=><li key={line.id}><div><strong>{line.itemName}</strong><small>{line.quantity} {line.unit} × {money(line.price)}</small></div><strong>{money(line.totalPrice)}</strong></li>)}</ul>
    {invoice.transactions.length>0&&<><h3>{t('Payment transactions')}</h3><ul className="customer-invoice-lines">{invoice.transactions.map(item=><li key={item.id}><div><strong>{t(item.paymentMethod)}</strong><small>{dateTime(item.createdAt)}</small></div><strong>{money(item.amount)}</strong></li>)}</ul></>}
    {Number(invoice.returnTotal)>0&&<p>{t('Returns total')}: {money(invoice.returnTotal)} · {t('Due reduced by returns')}: {money(invoice.returnDueReduction)}</p>}
    {invoice.note&&<p>{t('Note')}: {invoice.note}</p>}
    </>}
   </div>
  </dialog>
 </section>;
}
