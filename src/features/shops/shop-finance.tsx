"use client";

import {useEffect,useRef,useState} from 'react';
import {FilterPopover} from '@/components/ui/filter-popover';
import {DataSkeleton} from '@/components/ui/skeleton';
import {Select} from '@/components/ui/select';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {validCatalogPage,type CatalogMeta} from './catalog-contract';
import {createWorkspaceClient} from './workspace-client';
import type {ShopContext} from './shop-contract';

type View='accounts'|'ledger'|'income'|'expense';
type FinanceRow={id:string;label:string;detail:string;amount:number;date?:string};
type Filters={search:string;flowType?:string;startDate?:string;endDate?:string};
const labels={accounts:'Accounts',ledger:'Ledger',income:'Income',expense:'Expenses'} as const;
const currency=new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT'});

function parseRow(value:unknown,view:View,tenantId:string,branchId:string):FinanceRow|null{
 if(!value||typeof value!=='object')return null;
 const row=value as Record<string,unknown>;
 if(row.tenantId!==tenantId||typeof row.id!=='string')return null;
 const amount=view==='accounts'?row.currentBalance:row.amount;
 if(typeof amount!=='number'&&typeof amount!=='string'||!String(amount).trim()||!Number.isFinite(Number(amount)))return null;
 if(view==='accounts')return typeof row.name==='string'&&typeof row.type==='string'?{id:row.id,label:row.name,detail:row.type,amount:Number(amount)}:null;
 if(row.branchId!==branchId||typeof row.txnId!=='string'||typeof row.createdAt!=='string'||!Number.isFinite(Date.parse(row.createdAt))||(row.flowType!=='in'&&row.flowType!=='out'))return null;
 if(view!=='ledger'&&row.txnType!==view)return null;
 return {id:row.id,label:row.txnId,detail:typeof row.note==='string'?row.note:'',amount:(row.flowType==='out'?-1:1)*Number(amount),date:row.createdAt};
}

export function ShopFinance({context,branchId}:{context:ShopContext;branchId:string}){
 const {t,language}=useLanguage();
 const canAccounts=context.allBranches&&context.permissions.includes('account:read');
 const canLedger=context.permissions.includes('transaction:read');
 const [view,setView]=useState<View>(canAccounts?'accounts':'ledger');
 const [filters,setFilters]=useState<Filters>({search:''});
 const [search,setSearch]=useState('');
 const [page,setPage]=useState(1);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const filterTrigger=useRef<HTMLButtonElement>(null);
 function closeFilters(){setFiltersOpen(false);filterTrigger.current?.focus({preventScroll:true});}
 const [reload,setReload]=useState(0);
 const [rows,setRows]=useState<FinanceRow[]>([]);
 const [meta,setMeta]=useState<CatalogMeta|null>(null);
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  const client=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);
  let active=true;
  queueMicrotask(async()=>{
   if(!active)return;
   setBusy(true);setRows([]);setMeta(null);setError('');
   try{
    const value=await(view==='accounts'?client.financeAccounts(page,filters.search):client.financeTransactions(branchId,page,{...filters,txnType:view==='ledger'?'':view}));
    if(!active)return;
    if(!validCatalogPage(value,page,(row):row is Record<string,unknown>=>!!parseRow(row,view,context.tenant.id,branchId)))throw new Error('Finance records could not be verified.');
    setRows(value.data.map(row=>parseRow(row,view,context.tenant.id,branchId)!));setMeta(value.meta);
   }catch(cause){if(active)setError(cause instanceof Error?cause.message:'Finance records could not be loaded.');}
   finally{if(active)setBusy(false);}
  });
  return()=>{active=false;client.dispose();};
 },[context.tenant.id,branchId,view,filters,page,reload]);
 const views=([...(canAccounts?['accounts']:[]),...(canLedger?['ledger','income','expense']:[])] as View[]);
 return <section className="tenant-catalog tenant-finance" aria-label={t('Finance')}>
  <div className="tenant-catalog-tabs" role="group" aria-label={t('Finance views')}>{views.map(kind=><button key={kind} aria-pressed={view===kind} onClick={()=>{setView(kind);setFiltersOpen(false);setFilters({search:''});setSearch('');setPage(1);}}>{t(labels[kind])}</button>)}</div>
  {view==='accounts'&&<p className="tenant-catalog-context">{t('Account balances cover all branches.')}</p>}
  <div className="tenant-catalog-search">
   <form className="tenant-bulk-toolbar" onSubmit={event=>{event.preventDefault();setFilters({...filters,search:search.trim()});setPage(1);}}>
    <label>{t('Search')}<input value={search} maxLength={200} onChange={event=>setSearch(event.target.value)}/></label><button type="submit">{t('Search')}</button>
   </form>
   {view!=='accounts'&&<button ref={filterTrigger} type="button" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}>{t('Filters')}</button>}
   {view!=='accounts'&&filtersOpen&&<FilterPopover width={360} anchorRef={filterTrigger} onClose={closeFilters}><form className="tenant-finance-filter" onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const startDate=String(data.get('startDate')??''),endDate=String(data.get('endDate')??'');
    if(startDate&&endDate&&startDate>endDate){setError('Start date must be on or before end date');return;}
    setFilters({search:search.trim(),flowType:String(data.get('flowType')??''),startDate,endDate});setPage(1);closeFilters();
   }}>
    {view==='ledger'&&<label>{t('Direction')}<Select name="flowType" defaultValue={filters.flowType}><option value="">{t('All')}</option><option value="in">{t('In')}</option><option value="out">{t('Out')}</option></Select></label>}
    <label>{t('From date')}<input name="startDate" type="date" defaultValue={filters.startDate}/></label>
    <label>{t('To date')}<input name="endDate" type="date" defaultValue={filters.endDate}/></label>
    <button type="submit">{t('Apply filters')}</button>
    <button type="button" onClick={()=>{setFilters({search:search.trim()});setPage(1);closeFilters();}}>{t('Clear filters')}</button>
   </form></FilterPopover>}
  </div>
  {error?<p role="alert">{t(error)} <button onClick={()=>setReload(count=>count+1)}>{t('Retry')}</button></p>:busy?<DataSkeleton rows={4}>{t('Loading…')}</DataSkeleton>:rows.length?<div className="tenant-stock-table"><table><thead><tr><th>{t(view==='accounts'?'Account':'Reference')}</th><th>{t('Details')}</th><th>{t(view==='accounts'?'Balance':'Amount')}</th>{view!=='accounts'&&<th>{t('Date')}</th>}</tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{row.label}</td><td>{row.detail||'—'}</td><td>{currency.format(row.amount)}</td>{row.date&&<td>{new Date(row.date).toLocaleDateString(language==='en'?'en-BD':'bn-BD',{timeZone:'Asia/Dhaka'})}</td>}</tr>)}</tbody></table></div>:<p role="status">{t('No matching records.')}</p>}
  {meta&&<nav className="tenant-catalog-pages" aria-label={t('Results pages')}><span>{meta.totalItems} {t('records')}</span><button disabled={!meta.hasPreviousPage} onClick={()=>setPage(page-1)}>{t('Previous')}</button><button disabled={!meta.hasNextPage} onClick={()=>setPage(page+1)}>{t('Next')}</button></nav>}
 </section>;
}
