"use client";

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Select} from '@/components/ui/select';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {validCatalogPage,type CatalogMeta} from './catalog-contract';
import {financeMovementPreflight,validFinanceMovement,validFinanceMovementResult,type FinanceMovement,type FinanceMovementKind} from './finance-posting-policy';
import {supplierPaymentMethods,paymentAccountType,type PaymentAccount,type SupplierPayment} from './purchase-payment-policy';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import type {ShopContext} from './shop-contract';

type AccountChoice=PaymentAccount&{isActive:true;currentBalance?:string|number|null};
function validAccount(value:unknown,tenantId:string):value is AccountChoice{
 if(!value||typeof value!=='object')return false;
 const row=value as Record<string,unknown>;
 return row.tenantId===tenantId&&typeof row.id==='string'&&typeof row.name==='string'&&['cash','bank','mfs'].includes(row.type as string)&&row.isActive===true
  &&(row.currentBalance==null||((typeof row.currentBalance==='number'||typeof row.currentBalance==='string'&&row.currentBalance.trim()!=='')&&Number.isFinite(Number(row.currentBalance))&&Math.abs(Number(row.currentBalance)*100-Math.round(Number(row.currentBalance)*100))<.00001));
}

export function FinanceMovementDialog({context,branchId,kind,onClose,onSaved}:{context:ShopContext;branchId:string;kind:FinanceMovementKind;onClose:()=>void;onSaved:()=>void}){
 const {t}=useLanguage();
 const dialog=useRef<HTMLDialogElement>(null);
 const client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null);
 const inFlight=useRef(false);
 const attempt=useRef<{body:FinanceMovement;key:string}|null>(null);
 const [working,setWorking]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const [accounts,setAccounts]=useState<AccountChoice[]>([]),[meta,setMeta]=useState<CatalogMeta|null>(null);
 const [source,setSource]=useState(''),[target,setTarget]=useState('');
 const [amount,setAmount]=useState('');
 const [search,setSearch]=useState(''),[query,setQuery]=useState({page:1,search:''});
 const [method,setMethod]=useState<SupplierPayment['paymentMethod']>('cash');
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
   setLoading(true);setError('');setAccounts([]);setMeta(null);
   try{
    const result=await client.current.financeAccounts(query.page,query.search,true);
    if(!active)return;
    if(!validCatalogPage(result,query.page,(row):row is AccountChoice=>validAccount(row,context.tenant.id)))throw new Error('Finance options could not be verified.');
    setAccounts(result.data.filter(row=>['cash','bank','mfs'].includes(row.type)));setMeta(result.meta);
   }catch(cause){if(active)setError(cause instanceof Error?cause.message:'Finance options could not be loaded.');}
   finally{if(active)setLoading(false);}
  });
  return()=>{active=false;};
 },[context.tenant.id,query]);
 const [chosen,setChosen]=useState<AccountChoice[]>([]);
 function choose(id:string,update:(id:string)=>void){
  update(id);
  const option=accounts.find(row=>row.id===id);
  if(option)setChosen(previous=>[...previous.filter(row=>row.id!==id&&[source,target].includes(row.id)),option]);
 }
 async function save(event?:FormEvent<HTMLFormElement>){
  event?.preventDefault();
  const transport=client.current;
  if(!transport||inFlight.current)return;
  if(!attempt.current){
   if(!event||loading)return;
   const data=new FormData(event.currentTarget);
   const check=financeMovementPreflight(selectedSource,amount,kind==='transfer'?selectedTarget:undefined,kind==='withdraw'?paymentAccountType(method):undefined);
   if(check){setError(check);return;}
   const fields={branchId,amount:Number(data.get('amount')),note:String(data.get('note')??'').trim()};
   const body=kind==='transfer'?{...fields,fromAccountId:source,toAccountId:target}:{...fields,accountId:source,paymentMethod:method};
   if(!validFinanceMovement(body,kind)){setError('Check the accounts, amount and note.');return;}
   attempt.current={body,key:crypto.randomUUID()};
  }
  const pending=attempt.current;
  inFlight.current=true;setWorking(true);setError('');
  try{
   const result=await transport.recordFinanceMovement(kind,pending.body,pending.key);
   if(client.current!==transport)return;
   if(!validFinanceMovementResult(result,context.tenant.id,pending.body))throw new WorkspaceError('Finance save could not be verified.',502);
   onSaved();
  }catch(cause){
   if(client.current!==transport)return;
   const unknown=!(cause instanceof WorkspaceError)||cause.status>=500;
   if(!unknown)attempt.current=null;
   setUncertain(unknown);setError(cause instanceof Error?cause.message:'Finance entry could not be saved.');
  }finally{inFlight.current=false;if(client.current===transport)setWorking(false);}
 }
 const title=t(kind==='transfer'?'Transfer funds':'Withdraw funds');
 const options=[...new Map([...accounts,...chosen.filter(row=>[source,target].includes(row.id))].map(row=>[row.id,row])).values()];
 const sourceOptions=kind==='withdraw'?options.filter(row=>row.type===paymentAccountType(method)):options;
 const selectedSource=options.find(row=>row.id===source),selectedTarget=options.find(row=>row.id===target);
 const preflight=amount&&selectedSource?financeMovementPreflight(selectedSource,amount,kind==='transfer'?selectedTarget:undefined,kind==='withdraw'?paymentAccountType(method):undefined):'';
 const balance=selectedSource?.currentBalance;
 return <dialog ref={dialog} className="pos-add-customer-dialog tenant-finance-dialog tenant-finance-movement-dialog" aria-label={title} onCancel={event=>{event.preventDefault();if(!locked)onClose();}}>
  <form className="customer-profile-form" onSubmit={save}>
   <h3>{title}</h3>
   <p className="tenant-finance-form-hint">{t(kind==='transfer'?'Move money between two accounts; both sides will appear in the ledger.':'Record money leaving the selected account.')}</p>
   {error&&<p role="alert">{t(error)}</p>}
   {uncertain&&<button type="button" disabled={working} onClick={()=>void save()}>{t('Retry same request')}</button>}
   <fieldset disabled={locked}>
    {kind==='withdraw'&&<label>{t('Payment method')}<Select value={method} onChange={event=>{setMethod(event.target.value as SupplierPayment['paymentMethod']);setSource('');}}>{supplierPaymentMethods.map(value=><option key={value} value={value}>{t(value)}</option>)}</Select></label>}
    <label>{t('Search accounts')}<input value={search} maxLength={200} onChange={event=>setSearch(event.target.value)}/></label>
    <button type="button" disabled={loading} onClick={()=>setQuery({page:1,search:search.trim()})}>{t('Search')}</button>
    {meta&&<div className="tenant-catalog-pages"><button type="button" disabled={loading||!meta.hasPreviousPage} onClick={()=>setQuery({...query,page:query.page-1})}>{t('Previous')}</button><button type="button" disabled={loading||!meta.hasNextPage} onClick={()=>setQuery({...query,page:query.page+1})}>{t('Next')}</button></div>}
    <label>{t('From account')}<Select aria-label={t('From account')} required value={source} disabled={loading} onChange={event=>choose(event.target.value,setSource)}><option value="">{t('Select an account')}</option>{sourceOptions.map(row=><option key={row.id} value={row.id} disabled={row.id===target}>{row.name} · {t(row.type)}</option>)}</Select></label>
    {kind==='transfer'&&<label>{t('To account')}<Select aria-label={t('To account')} required value={target} disabled={loading} onChange={event=>choose(event.target.value,setTarget)}><option value="">{t('Select an account')}</option>{options.map(row=><option key={row.id} value={row.id} disabled={row.id===source}>{row.name}</option>)}</Select></label>}
    {source&&<div className="tenant-finance-source-balance"><span>{t('Available source balance')}</span><strong>{balance==null?t('Checked by the server when saving'):new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT'}).format(Number(balance))}</strong></div>}
    <label>{t('Amount')}<input required name="amount" type="number" min="0.01" max="99999999.99" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)}/></label>
    {preflight&&<p className="tenant-finance-preflight" role="alert">{t(preflight)}</p>}
    <label className="customer-profile-wide">{t('Note')}<textarea required name="note" maxLength={2000}/></label>
   </fieldset>
   <footer><button type="button" disabled={locked} onClick={onClose}>{t('Cancel')}</button><button type="submit" disabled={locked||loading||!source||kind==='transfer'&&!target||!!preflight}>{t('Save')}</button></footer>
  </form>
 </dialog>;
}
