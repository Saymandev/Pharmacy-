"use client";
import {useEffect,useRef,useState} from 'react';
import {ArrowDownLeft,ArrowUpRight,X} from 'lucide-react';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createWorkspaceClient} from './workspace-client';
import {validFinanceTransaction,type FinanceTransaction} from './finance-ledger-policy';
import './finance-ledger-detail.css';

const currency=new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT'});
const references=[['saleId','Sale reference'],['purchaseId','Purchase reference'],['saleReturnId','Sale return reference'],['purchaseReturnId','Purchase return reference'],['customerId','Customer reference'],['expenseId','Expense reference'],['incomeId','Income reference'],['transferId','Transfer reference'],['cashRegisterSessionId','Cash register reference']] as const;

export function FinanceLedgerDetail({tenantId,branchId,id,onClose}:{tenantId:string;branchId:string;id:string;onClose:()=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null);
 const [row,setRow]=useState<FinanceTransaction|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>{node?.close();};},[]);
 useEffect(()=>{let active=true;const client=createWorkspaceClient(tenantId,sessionBoundary.capture().signal);queueMicrotask(()=>{if(!active)return;setBusy(true);setError('');void client.financeTransaction(id).then(value=>{
  if(!active)return;if(!validFinanceTransaction(value,tenantId,branchId)||value.id!==id)throw new Error('Transaction details could not be verified.');setRow(value);
 }).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Transaction details could not be loaded.');}).finally(()=>{if(active)setBusy(false);});});return()=>{active=false;client.dispose();};},[tenantId,branchId,id]);
 return <dialog ref={dialog} className="tenant-finance-ledger-dialog" aria-label={t('Transaction details')} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target!==event.currentTarget)return;const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)onClose();}}>
  <header><div><small>{t('Ledger entry')}</small><h2>{row?.txnId??t('Transaction details')}</h2><p>{row?`${t(row.txnType)} · ${new Date(row.createdAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})}`:t('Loading…')}</p></div><button type="button" onClick={onClose} aria-label={t('Close transaction details')}><X size={19}/></button></header>
  <div className="tenant-finance-ledger-body">{busy?<DataSkeleton rows={4}>{t('Loading…')}</DataSkeleton>:error?<p role="alert">{t(error)}</p>:row&&<>
   <div className="tenant-finance-ledger-summary" data-flow={row.flowType}><span>{row.flowType==='in'?<ArrowDownLeft size={20}/>:<ArrowUpRight size={20}/>} {t(row.flowType==='in'?'In':'Out')}</span><strong>{row.flowType==='in'?'+':'−'} {currency.format(Number(row.amount))}</strong><small>{t('Recorded transaction amount, not a running balance.')}</small></div>
   <dl className="tenant-finance-ledger-details">
    <div><dt>{t('Account')}</dt><dd>{row.account.name} <small>({t(row.account.type)})</small></dd></div>
    <div><dt>{t('Transaction type')}</dt><dd>{t(row.txnType)}</dd></div>
    <div><dt>{t('Payment method')}</dt><dd>{row.paymentMethod?t(row.paymentMethod):'—'}</dd></div>
    <div><dt>{t('Direction')}</dt><dd>{t(row.flowType==='in'?'In':'Out')}</dd></div>
    <div><dt>{t('Date')}</dt><dd>{new Date(row.createdAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})}</dd></div>
    <div><dt>{t('Transaction ID')}</dt><dd className="tenant-finance-ledger-ref">{row.txnId}</dd></div>
    {references.map(([field,label])=>row[field]&&<div key={field}><dt>{t(label)}</dt><dd className="tenant-finance-ledger-ref">{row[field]}</dd></div>)}
   </dl>
   {row.note&&<div className="tenant-finance-ledger-note"><strong>{t('Note')}</strong><p>{row.note}</p></div>}
  </>}
  </div>
 </dialog>;
}
