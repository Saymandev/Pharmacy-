"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {Select} from '@/components/ui/select';
import {createCommercialClient} from './commercial-client';
import {PlatformError} from './platform-client';
import {billingRequestLabel,billingStatusLabel,validBillingRequest,validBillingReview,type PortalRequest} from '../shops/billing-portal-policy';
import {BillingRequestedQuote} from '../shops/billing-change-request';
import {BillingRequestProofs} from '../shops/billing-request-proofs';
import {BillingPlanApproval} from './billing-plan-approval';

type Detail=PortalRequest&{targetTenantId:string;revision:number};
type Attempt={path:string;body:{revision:number;status:'ACKNOWLEDGED'|'RESOLVED'|'REJECTED';response:string};key:string};
const allowed=['OPEN','ACKNOWLEDGED','RESOLVED','REJECTED'];
function validDetail(value:unknown,target:string,requestId:string,kind:string):value is Detail{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const v=value as Record<string,unknown>;
 return v.id===requestId&&v.targetTenantId===target&&v.kind===kind&&allowed.includes(String(v.status))&&
  Number.isSafeInteger(v.revision)&&Number(v.revision)>0&&validBillingRequest(v.payload)&&
  (v.payload as {kind:string}).kind===kind&&(v.invoiceId===null||typeof v.invoiceId==='string')&&
  (v.response===null||typeof v.response==='string')&&typeof v.createdAt==='string'&&Number.isFinite(Date.parse(v.createdAt))&&
  typeof v.updatedAt==='string'&&Number.isFinite(Date.parse(v.updatedAt));
}
export function BillingRequestInlineReview({target,requestId,kind,canManage,canApprovePlan=false,canViewProofs,blocked,onLock,onSaved,onClose,onOpenShop,onOpenPlan}:{
 target:string;requestId:string;kind:string;canManage:boolean;canApprovePlan?:boolean;canViewProofs:boolean;blocked:boolean;
 onLock:(locked:boolean)=>void;onSaved:()=>void;onClose:()=>void;onOpenShop:()=>void;onOpenPlan?:()=>void;
}){
 const {t}=useLanguage(),heading=useRef<HTMLHeadingElement>(null);
 const [detail,setDetail]=useState<Detail|null>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const [status,setStatus]=useState<'ACKNOWLEDGED'|'RESOLVED'|'REJECTED'>('ACKNOWLEDGED'),[response,setResponse]=useState('');
 const [attempt,setAttempt]=useState<Attempt|null>(null),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let live=true;const client=createCommercialClient(sessionBoundary.capture().signal);
  queueMicrotask(()=>{if(live){setDetail(null);setError('');}});
  void client.request<unknown>(`shops/${target}/billing-requests/${requestId}`).then(value=>{
   if(!live)return;
   if(!validDetail(value,target,requestId,kind))throw Error('Billing request details could not be verified.');
   setDetail(value);
  }).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'Could not load request details.');});
  return()=>{live=false;client.dispose();};
 },[target,requestId,kind,refresh]);
 useEffect(()=>{heading.current?.focus();},[requestId]);
 async function send(item:Attempt){
  const client=createCommercialClient(sessionBoundary.capture().signal);
  setBusy(true);setAttempt(item);onLock(true);setError('');
  try{
   const result=await client.request<{id:string;status:string;revision:number}>(item.path,'POST',item.body,item.key);
   if(result?.id!==requestId||result.status!==item.body.status||result.revision!==item.body.revision+1)throw Error('Review response is uncertain. Retry the same request.');
   setAttempt(null);onLock(false);onSaved();
  }catch(cause){
   setError(cause instanceof Error?cause.message:'Review result is unknown.');
   if(cause instanceof PlatformError&&cause.status>=400&&cause.status<500&&cause.status!==408){setAttempt(null);onLock(false);}
  }finally{setBusy(false);client.dispose();}
 }
 function save(event:FormEvent){event.preventDefault();if(!detail||!canManage||blocked||attempt)return;const body={revision:detail.revision,status,response:response.trim()};
  if(!validBillingReview(body))return;
  void send({path:`shops/${target}/billing-requests/${requestId}/review`,body,key:crypto.randomUUID()});
 }
 const canRespond=detail&&['OPEN','ACKNOWLEDGED'].includes(detail.status);
 return <section className="billing-request-inline-review billing-owner-requests" aria-label={t('Review billing request')}>
  <header><div><h3 ref={heading} tabIndex={-1}>{t('Review billing request')}</h3><p>{detail?t(billingRequestLabel(detail.kind)):t(billingRequestLabel(kind))}</p></div>
   <button type="button" disabled={busy||!!attempt} onClick={onClose}>{t('Close review')}</button></header>
  {error&&<p role="alert">{t(error)}</p>}
  {!detail&&!error&&<p role="status">{t('Loading billing request…')}</p>}
  {!detail&&error&&<button type="button" disabled={blocked} onClick={()=>setRefresh(v=>v+1)}>{t('Retry loading')}</button>}
  {detail&&<article>
   <strong>{t(billingRequestLabel(detail.kind))} · {t(billingStatusLabel(detail.status))}</strong>
   <p><strong>{t('Owner request')}:</strong> {detail.payload.note}</p>
   {detail.payload.kind==='PLAN_CHANGE'&&<BillingRequestedQuote target={target} id={detail.payload.quoteId} platform blocked={blocked||busy||!!attempt}/>}
   {detail.payload.kind==='PAYMENT_REVIEW'&&<p>{detail.payload.method} · BDT {detail.payload.amount} · {detail.payload.reference} · {t('Subscription invoice')}: {detail.invoiceId}</p>}
   {detail.response&&<p><strong>{t('Support response')}:</strong> {detail.response}</p>}
   {canViewProofs&&detail.kind==='PAYMENT_REVIEW'&&<BillingRequestProofs target={target} requestId={requestId} platform blocked={blocked||busy||!!attempt} onLock={onLock}/>}
   {['PLAN_CHANGE','NEGOTIATION','RENEWAL'].includes(detail.kind)?<section className="billing-plan-journey" aria-label={t('Plan change process')}>
    <h4>{t('Plan change process')}</h4>
    <ol>
     <li><strong>{t('1. Review the owner request')}</strong><span>{t('Inspect the requested quote and send an explanation. A reply is not a plan approval.')}</span></li>
     <li><strong>{t('2. Approve & schedule the requested plan')}</strong><span>{t('Approve & Schedule validates the requested published plan and updates the subscription together. Negotiated changes still need a separate agreement.')}</span></li>
     <li><strong>{t('3. Complete billing for paid plans')}</strong><span>{t('Issue an invoice, verify the payment, allocate funds and settle the invoice before paid access starts.')}</span></li>
    </ol>
    <p className="billing-request-review-warning">{t('A reply-only resolution does not schedule a plan. Approve & Schedule changes the renewal schedule, but never verifies payment or activates paid access.')}</p>
   </section>:<p className="billing-request-review-warning">{t('Reviewing a billing request does not verify payment or activate a subscription.')}</p>}
   {canRespond&&canManage&&<form onSubmit={save}><fieldset disabled={busy||!!attempt||blocked}>
    <label>{t('Review decision')}<Select value={status} onChange={e=>setStatus(e.target.value as typeof status)}>
     <option value="ACKNOWLEDGED">{t('Acknowledge / under review')}</option><option value="RESOLVED">{t('Resolve request (reply only)')}</option><option value="REJECTED">{t('Reject request')}</option>
    </Select></label>
    <label>{t('Response visible to shop owner')}<textarea required minLength={5} maxLength={1000} value={response} onChange={e=>setResponse(e.target.value)} placeholder={t('Write an explanation for the owner…')}/></label>
    <button type="submit" disabled={blocked||busy}>{t('Save request decision')}</button>
   </fieldset></form>}
   {!canManage&&canRespond&&<p>{t('Billing manage permission is required to respond.')}</p>}
   {canRespond&&detail.payload.kind==='PLAN_CHANGE'&&<BillingPlanApproval target={target} requestId={requestId} requestRevision={detail.revision} quoteId={detail.payload.quoteId} canApprove={canApprovePlan} blocked={blocked||busy||!!attempt} onLock={onLock} onApproved={onSaved}/>}
   {onOpenPlan&&['PLAN_CHANGE','NEGOTIATION','RENEWAL'].includes(detail.kind)&&<button type="button" disabled={blocked||busy||!!attempt} onClick={onOpenPlan}>{t('Open shop subscription to apply plan')}</button>}
   <button type="button" disabled={blocked||busy||!!attempt} onClick={onOpenShop}>{t('Open shop billing')}</button>
  </article>}
  {attempt&&<button type="button" disabled={busy} onClick={()=>void send(attempt)}>{t(busy?'Saving…':'Retry same request')}</button>}
 </section>;
}
