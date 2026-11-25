"use client";

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowDownLeft,ArrowUpRight} from 'lucide-react';
import {FilterPopover} from '@/components/ui/filter-popover';
import {DataSkeleton} from '@/components/ui/skeleton';
import {FinanceMovementDialog} from './finance-movement-dialog';
import {Select} from '@/components/ui/select';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {validCatalogPage,type CatalogMeta} from './catalog-contract';
import {paymentAccountType,supplierPaymentMethods,validPaymentAccount,type PaymentAccount,type SupplierPayment} from './purchase-payment-policy';
import {financeAccountTypes,validFinanceAccountProfile,validFinancePosting,validFinancePostingResult,type FinanceAccountProfile,type FinancePosting} from './finance-posting-policy';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import {FinanceLedgerDetail} from './finance-ledger-detail';
import {financeTransactionTypes,validFinanceTransaction,type FinanceTransaction} from './finance-ledger-policy';
import type {ShopContext} from './shop-contract';
import './shop-finance-ux.css';

type View='accounts'|'ledger'|'income'|'expense';
type FinanceRow={id:string;label:string;detail:string;amount:number;date?:string;account?:FinanceAccountProfile;transaction?:FinanceTransaction};
type Filters={search:string;flowType?:string;txnType?:string;paymentMethod?:string;minAmount?:string;maxAmount?:string;startDate?:string;endDate?:string};
const labels={accounts:'Accounts',ledger:'Ledger',income:'Income',expense:'Expenses'} as const;
const currency=new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT'});

function parseRow(value:unknown,view:View,tenantId:string,branchId:string):FinanceRow|null{
 if(!value||typeof value!=='object')return null;
 const row=value as Record<string,unknown>;
 if(row.tenantId!==tenantId||typeof row.id!=='string')return null;
 const amount=view==='accounts'?row.currentBalance:row.amount;
 if(typeof amount!=='number'&&typeof amount!=='string'||!String(amount).trim()||!Number.isFinite(Number(amount)))return null;
 if(view==='accounts')return typeof row.name==='string'&&typeof row.type==='string'?{id:row.id,label:row.name,detail:row.type,amount:Number(amount),account:typeof row.isActive==='boolean'?{name:row.name,type:row.type,isActive:row.isActive,description:typeof row.description==='string'?row.description:null}:undefined}:null;
 if(!validFinanceTransaction(value,tenantId,branchId))return null;
 if(view!=='ledger'&&value.txnType!==view)return null;
 return {id:value.id,label:value.txnId,detail:value.note??'',amount:(value.flowType==='out'?-1:1)*Number(value.amount),date:value.createdAt,transaction:value};
}

export function ShopFinance({context,branchId,writesEnabled,onOpenChange}:{context:ShopContext;branchId:string;writesEnabled:boolean;onOpenChange:(open:boolean)=>void}){
 const {t,language}=useLanguage();
 const canAccounts=context.allBranches&&context.permissions.includes('account:read');
 const canLedger=context.permissions.includes('transaction:read');
 const [view,setView]=useState<View>(canAccounts?'accounts':'ledger');
 const [movement,setMovement]=useState<'transfer'|'withdraw'|null>(null);
 function closeMovement(){setMovement(null);onOpenChange(false);}
 const [accountForm,setAccountForm]=useState<FinanceRow|null|undefined>(undefined);
 function closeAccountForm(){setAccountForm(undefined);onOpenChange(false);}
 const canCreateAccount=writesEnabled&&canAccounts&&context.permissions.includes('account:create');
 const canEditAccount=writesEnabled&&canAccounts&&context.permissions.includes('account:update');
 const [recording,setRecording]=useState(false);
 const [transactionId,setTransactionId]=useState<string|null>(null);
 const transactionTrigger=useRef<HTMLButtonElement|null>(null);
 function closeTransaction(){setTransactionId(null);onOpenChange(false);queueMicrotask(()=>transactionTrigger.current?.focus({preventScroll:true}));}
 const [notice,setNotice]=useState('');
 function closeRecording(){setRecording(false);onOpenChange(false);}
 const canRecord=writesEnabled&&(view==='income'||view==='expense')&&['account:read',view+':create',view+'-category:read'].every(capability=>context.permissions.includes(capability));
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
 const activeFilterCount=[filters.search,filters.flowType,filters.txnType,filters.paymentMethod,filters.minAmount,filters.maxAmount,filters.startDate,filters.endDate].filter(Boolean).length;
 return <section className="tenant-catalog tenant-finance" aria-label={t('Finance')}>
  <div className="tenant-catalog-tabs" role="group" aria-label={t('Finance views')}>{views.map(kind=><button key={kind} type="button" aria-pressed={view===kind} onClick={()=>{setView(kind);setFiltersOpen(false);setFilters({search:''});setSearch('');setPage(1);}}>{t(labels[kind])}</button>)}</div>
  <header className="tenant-finance-heading">
   <div><h2>{t(labels[view])}</h2><p>{t(view==='accounts'?'Account balances cover all branches.':view==='ledger'?'Money in and out for this branch.':view==='income'?'Recorded income for this branch.':'Recorded expenses for this branch.')}</p></div>
   <div className="tenant-finance-actions">
  {view==='accounts'&&canCreateAccount&&<button type="button" className="tenant-finance-primary" onClick={()=>{onOpenChange(true);setAccountForm(null);}}>{t('Add account')}</button>}
  {canRecord&&<button type="button" className="tenant-finance-primary" onClick={()=>{setNotice('');onOpenChange(true);setRecording(true);}}>{t(view==='income'?'Record income':'Record expense')}</button>}
  {view==='accounts'&&writesEnabled&&canAccounts&&(['transfer','withdraw'] as const).filter(kind=>context.permissions.includes(`transaction:${kind}`)).map(kind=><button key={kind} type="button" onClick={()=>{setNotice('');setMovement(kind);onOpenChange(true);}}>{t(kind==='transfer'?'Transfer funds':'Withdraw funds')}</button>)}
   </div>
  </header>
  {accountForm!==undefined&&<FinanceAccountEditor tenantId={context.tenant.id} account={accountForm} onClose={closeAccountForm} onSaved={()=>{closeAccountForm();setReload(count=>count+1);setNotice('Account saved.');}}/>}
  {movement&&<FinanceMovementDialog context={context} branchId={branchId} kind={movement} onClose={closeMovement} onSaved={()=>{closeMovement();setReload(count=>count+1);setNotice('Finance entry recorded.');}}/>}
  {transactionId&&canLedger&&<FinanceLedgerDetail tenantId={context.tenant.id} branchId={branchId} id={transactionId} onClose={closeTransaction}/>}
  {notice&&<p role="status">{t(notice)}</p>}
  {recording&&canRecord&&(view==='income'||view==='expense')&&<FinanceEntry context={context} branchId={branchId} kind={view} onClose={closeRecording} onSaved={()=>{closeRecording();setReload(count=>count+1);setNotice('Finance entry recorded.');}}/>}
  <div className="tenant-catalog-search tenant-finance-search">
   <form className="tenant-bulk-toolbar" onSubmit={event=>{event.preventDefault();setFilters({...filters,search:search.trim()});setPage(1);}}>
    <label>{t('Search')}<input value={search} maxLength={200} onChange={event=>setSearch(event.target.value)}/></label><button type="submit">{t('Search')}</button>{filters.search&&<button type="button" onClick={()=>{setSearch('');setFilters({...filters,search:''});setPage(1);}}>{t('Clear search')}</button>}
   </form>
   {view!=='accounts'&&<button ref={filterTrigger} type="button" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}>{t('Filters')}{activeFilterCount>0&&<span className="tenant-finance-filter-count" aria-label={`${activeFilterCount} ${t('active filters')}`}>{activeFilterCount}</span>}</button>}
   {view!=='accounts'&&filtersOpen&&<FilterPopover width={420} anchorRef={filterTrigger} onClose={closeFilters}><form className="tenant-finance-filter" onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const startDate=String(data.get('startDate')??''),endDate=String(data.get('endDate')??'');
    if(startDate&&endDate&&startDate>endDate){setError('Start date must be on or before end date');return;}
    const minAmount=String(data.get('minAmount')??''),maxAmount=String(data.get('maxAmount')??'');
    if([minAmount,maxAmount].some(value=>value&&!/^\d+(\.\d{1,2})?$/.test(value)||value&&Number(value)>99999999.99)||minAmount&&maxAmount&&Number(minAmount)>Number(maxAmount)){setError('Check the amount range.');return;}
    setError('');setFilters({search:search.trim(),flowType:String(data.get('flowType')??''),txnType:String(data.get('txnType')??''),paymentMethod:String(data.get('paymentMethod')??''),minAmount,maxAmount,startDate,endDate});setPage(1);closeFilters();
   }}>
    {view==='ledger'&&<label>{t('Direction')}<Select name="flowType" defaultValue={filters.flowType}><option value="">{t('All')}</option><option value="in">{t('In')}</option><option value="out">{t('Out')}</option></Select></label>}
    {view==='ledger'&&<label>{t('Transaction type')}<Select name="txnType" defaultValue={filters.txnType}><option value="">{t('All')}</option>{financeTransactionTypes.map(kind=><option key={kind} value={kind}>{t(kind)}</option>)}</Select></label>}
    <label>{t('Payment method')}<Select name="paymentMethod" defaultValue={filters.paymentMethod}><option value="">{t('All')}</option>{supplierPaymentMethods.map(method=><option key={method} value={method}>{t(method)}</option>)}</Select></label>
    <div className="tenant-finance-amount-range"><label>{t('Minimum amount')}<input name="minAmount" type="number" min="0" max="99999999.99" step="0.01" defaultValue={filters.minAmount}/></label><label>{t('Maximum amount')}<input name="maxAmount" type="number" min="0" max="99999999.99" step="0.01" defaultValue={filters.maxAmount}/></label></div>
    <label>{t('From date')}<input name="startDate" type="date" defaultValue={filters.startDate}/></label>
    <label>{t('To date')}<input name="endDate" type="date" defaultValue={filters.endDate}/></label>
    <button type="submit">{t('Apply filters')}</button>
    <button type="button" onClick={()=>{setFilters({search:search.trim()});setPage(1);closeFilters();}}>{t('Clear filters')}</button>
   </form></FilterPopover>}
  </div>
  {error?<p role="alert">{t(error)} <button onClick={()=>setReload(count=>count+1)}>{t('Retry')}</button></p>:busy?<DataSkeleton rows={4}>{t('Loading…')}</DataSkeleton>:rows.length?<div className="tenant-stock-table tenant-finance-responsive-table" tabIndex={0} aria-label={t(labels[view])}>
   <table><thead><tr><th scope="col">{t(view==='accounts'?'Account':'Reference')}</th><th scope="col">{t('Details')}</th><th scope="col">{t(view==='accounts'?'Balance':'Amount')}</th>{view!=='accounts'&&<th scope="col">{t('Date')}</th>}</tr></thead>
   <tbody>{rows.map(row=><tr key={row.id}>
    <td data-label={t(view==='accounts'?'Account':'Reference')} className="tenant-finance-reference">{canEditAccount&&row.account?<button type="button" aria-label={`${t('Edit account')} ${row.label}`} onClick={()=>{onOpenChange(true);setAccountForm(row);}}>{row.label}</button>:row.transaction?<button type="button" title={t('View transaction details')} onClick={event=>{transactionTrigger.current=event.currentTarget;setTransactionId(row.id);onOpenChange(true);}}>{row.label}</button>:row.label}{row.account&&!row.account.isActive&&<small> · {t('Inactive')}</small>}</td>
    <td data-label={t('Details')}>{row.transaction?<div className="tenant-finance-ledger-row-info"><div><span className="tenant-finance-flow-badge" data-flow={row.transaction.flowType}>{row.transaction.flowType==='in'?<ArrowDownLeft size={14}/>:<ArrowUpRight size={14}/>} {t(row.transaction.flowType==='in'?'In':'Out')}</span><strong>{t(row.transaction.txnType)}</strong></div><small>{row.transaction.account.name} · {row.transaction.paymentMethod?t(row.transaction.paymentMethod):t('No payment method')}</small>{row.detail&&<small>{row.detail}</small>}</div>:t(row.detail)}</td>
    <td data-label={t(view==='accounts'?'Balance':'Amount')}><span className="tenant-finance-amount" data-flow={view==='accounts'?undefined:row.amount<0?'out':'in'}>{currency.format(row.amount)}</span></td>{row.date&&<td data-label={t('Date')}>{new Date(row.date).toLocaleDateString(language==='en'?'en-BD':'bn-BD',{timeZone:'Asia/Dhaka'})}</td>}
   </tr>)}</tbody></table>
  </div>:<p role="status" className="tenant-finance-empty">{t('No matching records.')}</p>}
  {meta&&<nav className="tenant-catalog-pages" aria-label={t('Results pages')}><span>{meta.totalItems} {t('records')}</span>{meta.totalPages>1&&<><button disabled={!meta.hasPreviousPage} onClick={()=>setPage(page-1)}>{t('Previous')}</button><span>{page} / {meta.totalPages}</span><button disabled={!meta.hasNextPage} onClick={()=>setPage(page+1)}>{t('Next')}</button></>}</nav>}
 </section>;
}

function FinanceEntry({context,branchId,kind,onClose,onSaved}:{context:ShopContext;branchId:string;kind:'income'|'expense';onClose:()=>void;onSaved:()=>void}){
 const {t}=useLanguage();
 const dialog=useRef<HTMLDialogElement>(null);
 const client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null);
 const saving=useRef(false);
 const attempt=useRef<{body:FinancePosting;key:string}|null>(null);
 const [working,setWorking]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const [method,setMethod]=useState<SupplierPayment['paymentMethod']>('cash'),[account,setAccount]=useState(''),[category,setCategory]=useState('');
 const [accounts,setAccounts]=useState<PaymentAccount[]>([]),[categories,setCategories]=useState<{id:string;name:string}[]>([]);
 const [accountSearch,setAccountSearch]=useState(''),[categorySearch,setCategorySearch]=useState('');
 const [lookup,setLookup]=useState({account:'',category:''});
 const [loading,setLoading]=useState(true);
 const locked=working||uncertain;
 useEffect(()=>{
  const node=dialog.current;
  node?.showModal();
  const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);
  client.current=transport;
  return()=>{client.current=null;transport.dispose();node?.close();};
 },[context.tenant.id]);
 useEffect(()=>{
  let active=true;
  queueMicrotask(async()=>{
   if(!active||!client.current)return;
   setLoading(true);setError('');setAccounts([]);setCategories([]);setAccount('');setCategory('');
   try{
    const type=paymentAccountType(method);
    const [accountPage,categoryPage]=await Promise.all([client.current.paymentAccounts(branchId,1,lookup.account,type),client.current.financeCategories(kind,1,lookup.category)]);
    if(!active)return;
    const validCategory=(row:unknown):row is {id:string;name:string}=>!!row&&typeof row==='object'&&'tenantId'in row&&row.tenantId===context.tenant.id&&'parentId'in row&&row.parentId===null&&'id'in row&&typeof row.id==='string'&&'name'in row&&typeof row.name==='string';
    if(!validCatalogPage(accountPage,1,(row):row is PaymentAccount=>validPaymentAccount(row,context.tenant.id,type))||!validCatalogPage(categoryPage,1,validCategory))throw new Error('Finance options could not be verified.');
    setAccounts(accountPage.data);setCategories(categoryPage.data);
   }catch(cause){if(active)setError(cause instanceof Error?cause.message:'Finance options could not be loaded.');}
   finally{if(active)setLoading(false);}
  });
  return()=>{active=false;};
 },[context.tenant.id,branchId,kind,method,lookup]);
 async function save(event?:FormEvent<HTMLFormElement>){
  event?.preventDefault();
  const transport=client.current;
  if(saving.current||!transport)return;
  if(!attempt.current){
   if(!event||loading)return;
   const data=new FormData(event.currentTarget);
   const body={branchId,categoryId:category,accountId:account,amount:Number(data.get('amount')),paymentMethod:method,note:String(data.get('note')??'').trim()};
   if(!accounts.some(row=>row.id===account)||!categories.some(row=>row.id===category)||!validFinancePosting(body)){setError('Choose a category, account and valid amount.');return;}
   attempt.current={body,key:crypto.randomUUID()};
  }
  const pending=attempt.current;
  saving.current=true;setWorking(true);setError('');
  try{
   const value=await transport.recordFinance(kind,pending.body,pending.key);
   if(client.current!==transport)return;
   if(!validFinancePostingResult(value,context.tenant.id,kind,pending.body))throw new WorkspaceError('Finance save could not be verified.',502);
   onSaved();
  }catch(cause){
   if(client.current!==transport)return;
   const unknown=!(cause instanceof WorkspaceError)||cause.status>=500;
   if(!unknown)attempt.current=null;
   setUncertain(unknown);setError(cause instanceof Error?cause.message:'Finance entry could not be saved.');
  }finally{saving.current=false;if(client.current===transport)setWorking(false);}
 }
 const heading=t(kind==='income'?'Record income':'Record expense');
 return <dialog ref={dialog} className="pos-add-customer-dialog tenant-finance-dialog" aria-label={heading} onCancel={event=>{event.preventDefault();if(!locked)onClose();}}>
  <form className="customer-profile-form" onSubmit={save}>
   <h3>{heading}</h3>
   {error&&<p role="alert">{t(error)}</p>}
   {uncertain&&<button type="button" disabled={working} onClick={()=>void save()}>{t('Retry same request')}</button>}
   <fieldset disabled={locked}>
    <label>{t('Payment method')}<Select value={method} onChange={event=>setMethod(event.target.value as SupplierPayment['paymentMethod'])}>{supplierPaymentMethods.map(value=><option key={value} value={value}>{t(value)}</option>)}</Select></label>
    <label>{t('Search categories')}<input maxLength={200} value={categorySearch} onChange={event=>setCategorySearch(event.target.value)}/></label>
    <label>{t('Search payment accounts')}<input maxLength={200} value={accountSearch} onChange={event=>setAccountSearch(event.target.value)}/></label>
    <button type="button" disabled={loading} onClick={()=>setLookup({account:accountSearch.trim(),category:categorySearch.trim()})}>{t('Search')}</button>
    <label>{t('Category')}<Select aria-label={t('Category')} required value={category} disabled={loading} onChange={event=>setCategory(event.target.value)}><option value="">{t('Select category')}</option>{categories.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>
    <label>{t('Payment account')}<Select aria-label={t('Payment account')} required value={account} disabled={loading} onChange={event=>setAccount(event.target.value)}><option value="">{t('Select an account')}</option>{accounts.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>
    <label>{t('Amount')}<input required name="amount" type="number" min="0.01" max="99999999.99" step="0.01"/></label>
    <label className="customer-profile-wide">{t('Note')}<textarea name="note" maxLength={2000}/></label>
   </fieldset>
   <footer><button type="button" disabled={locked} onClick={onClose}>{t('Cancel')}</button><button type="submit" disabled={locked||loading||!category||!account}>{t('Save')}</button></footer>
  </form>
 </dialog>;
}

function FinanceAccountEditor({tenantId,account,onClose,onSaved}:{tenantId:string;account:FinanceRow|null;onClose:()=>void;onSaved:()=>void}){
 const {t}=useLanguage();
 const dialog=useRef<HTMLDialogElement>(null);
 const client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null);
 const inFlight=useRef(false);
 const attempt=useRef<{body:FinanceAccountProfile;key:string}|null>(null);
 const [working,setWorking]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const locked=working||uncertain;
 useEffect(()=>{
  const node=dialog.current;
  node?.showModal();
  const transport=createWorkspaceClient(tenantId,sessionBoundary.capture().signal);
  client.current=transport;
  return()=>{client.current=null;transport.dispose();node?.close();};
 },[tenantId]);
 async function save(event?:FormEvent<HTMLFormElement>){
  event?.preventDefault();
  const transport=client.current;
  if(!transport||inFlight.current)return;
  if(!attempt.current){
   if(!event)return;
   const fields=new FormData(event.currentTarget);
   const body={name:String(fields.get('name')??'').trim(),type:String(fields.get('type')??''),description:String(fields.get('description')??'').trim()||null,isActive:fields.has('isActive'),...(account?{}:{openingBalance:Number(fields.get('openingBalance'))})};
   if(!validFinanceAccountProfile(body,!account)){setError('Check the account fields.');return;}
   attempt.current={body,key:crypto.randomUUID()};
  }
  const pending=attempt.current;
  inFlight.current=true;setWorking(true);setError('');
  try{
   const response=await transport.saveFinanceAccount(account?.id??null,pending.body,pending.key);
   const value=response&&typeof response==='object'?response as Record<string,unknown>:null;
   if(client.current!==transport)return;
   if(!value||typeof value!=='object'||value.tenantId!==tenantId||typeof value.id!=='string'||(account&&value.id!==account.id)
    ||value.name!==pending.body.name||value.type!==pending.body.type||value.isActive!==pending.body.isActive||value.description!==pending.body.description
    ||(!account&&Number(value.openingBalance)!==pending.body.openingBalance))throw new WorkspaceError('Account save could not be verified.',502);
   onSaved();
  }catch(cause){
   if(client.current!==transport)return;
   const unknown=!(cause instanceof WorkspaceError)||cause.status>=500;
   if(!unknown)attempt.current=null;
   setUncertain(unknown);setError(cause instanceof Error?cause.message:'Account could not be saved.');
  }finally{inFlight.current=false;if(client.current===transport)setWorking(false);}
 }
 const title=t(account?'Edit account':'Add account');
 return <dialog ref={dialog} className="pos-add-customer-dialog tenant-finance-dialog" aria-label={title} onCancel={event=>{event.preventDefault();if(!locked)onClose();}}>
  <form className="customer-profile-form" onSubmit={save}>
   <h3>{title}</h3>
   {error&&<p role="alert">{t(error)}</p>}
   {uncertain&&<button type="button" disabled={working} onClick={()=>void save()}>{t('Retry same request')}</button>}
   <fieldset disabled={locked}>
    <label>{t('Account name')}<input name="name" required maxLength={150} defaultValue={account?.account?.name}/></label>
    <label>{t('Account type')}<Select aria-label={t('Account type')} name="type" defaultValue={account?.account?.type??'bank'}>{financeAccountTypes.map(type=><option key={type} value={type}>{t(type)}</option>)}</Select></label>
    {!account&&<label>{t('Opening balance')}<input name="openingBalance" type="number" required defaultValue="0" min="0" max="99999999.99" step="0.01"/></label>}
    <label>{t('Active')}<input name="isActive" type="checkbox" defaultChecked={account?.account?.isActive??true}/></label>
    <label className="customer-profile-wide">{t('Description')}<textarea name="description" maxLength={2000} defaultValue={account?.account?.description??''}/></label>
   </fieldset>
   <footer><button type="button" disabled={locked} onClick={onClose}>{t('Cancel')}</button><button type="submit" disabled={locked}>{t('Save')}</button></footer>
  </form>
 </dialog>;
}
