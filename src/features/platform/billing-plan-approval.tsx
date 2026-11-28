"use client";
import {useEffect,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createCommercialClient} from './commercial-client';
import {PlatformError} from './platform-client';
import {validBillingChangeQuote,type BillingChangeQuote} from '../shops/billing-change-policy';

type Basis={targetTenantId:string;revision:number;planVersionId:string;periodEnd:string|null;cancelAtEnd:boolean;canceledAt:string|null;scheduledPlanVersionId:string|null;snapshot:{name:string;price:string}};
type Preview={quote:BillingChangeQuote;subscription:Basis};
type Body={requestRevision:number;subscriptionRevision:number;response:string};
type Attempt={key:string;body:Body};
function validBasis(v:unknown,target:string):v is Basis{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const s=v as Record<string,unknown>,snapshot=s.snapshot as Record<string,unknown>|null;
 return s.targetTenantId===target&&Number.isSafeInteger(s.revision)&&Number(s.revision)>0&&typeof s.planVersionId==='string'&&
  (s.periodEnd===null||typeof s.periodEnd==='string'&&Number.isFinite(Date.parse(s.periodEnd)))&&typeof s.cancelAtEnd==='boolean'&&
  (s.canceledAt===null||typeof s.canceledAt==='string')&&(s.scheduledPlanVersionId===null||typeof s.scheduledPlanVersionId==='string')&&
  !!snapshot&&typeof snapshot.name==='string'&&typeof snapshot.price==='string';
}
function currentAgreement(v:Preview){
 const {quote,subscription:s}=v;
 return s.revision===quote.subscriptionRevision&&s.periodEnd!==null&&Date.parse(s.periodEnd)===Date.parse(quote.effectiveAt)&&
  Date.parse(s.periodEnd)>Date.now()&&!s.cancelAtEnd&&!s.canceledAt&&!s.scheduledPlanVersionId&&s.planVersionId!==quote.planVersionId;
}
export function BillingPlanApproval({target,requestId,requestRevision,quoteId,canApprove,blocked,onLock,onApproved}:{
 target:string;requestId:string;requestRevision:number;quoteId:string;canApprove:boolean;blocked:boolean;
 onLock:(locked:boolean)=>void;onApproved:()=>void;
}){
 const {t}=useLanguage();
 const [open,setOpen]=useState(false),[refresh,setRefresh]=useState(0),[preview,setPreview]=useState<Preview|null>(null),[loading,setLoading]=useState(false);
 const [response,setResponse]=useState(''),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('');
 const [busy,setBusy]=useState(false),[attempt,setAttempt]=useState<Attempt|null>(null);
 useEffect(()=>{
  if(!open||!canApprove)return;
  const client=createCommercialClient(sessionBoundary.capture().signal);let live=true;
  queueMicrotask(()=>{if(live){setLoading(true);setPreview(null);setError('');}});
  void Promise.all([client.request<unknown>(`shops/${target}/billing-change-quotes/${quoteId}`),client.request<unknown>(`shops/${target}/subscription`)])
   .then(([q,s])=>{if(!live)return;if(!validBillingChangeQuote(q,target)||q.id!==quoteId||!validBasis(s,target))throw Error('Plan approval preview could not be verified.');setPreview({quote:q,subscription:s});})
   .catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'Could not load approval preview.');})
   .finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;client.dispose();};
 },[open,target,quoteId,canApprove,refresh]);
 async function send(item:Attempt){
  const client=createCommercialClient(sessionBoundary.capture().signal);
  setBusy(true);setAttempt(item);setError('');onLock(true);
  try{
   const result=await client.request<{request:{id:string;status:string;revision:number};planVersionId:string;subscriptionRevision:number;effectiveAt:string;requiresBilling:boolean}>(
    `shops/${target}/billing-requests/${requestId}/approve-plan`,'POST',item.body,item.key);
   if(!preview||result?.request?.id!==requestId||result.request.status!=='RESOLVED'||result.request.revision!==requestRevision+1||
    result.planVersionId!==preview.quote.planVersionId||result.subscriptionRevision!==preview.subscription.revision+1||
    Date.parse(result.effectiveAt)!==Date.parse(preview.quote.effectiveAt)||
    result.requiresBilling!==(Number(preview.quote.plan.price)>0))throw Error('Approval result is uncertain. Retry the same request.');
   setAttempt(null);onLock(false);onApproved();
  }catch(cause){
   setError(cause instanceof Error?cause.message:'Approval result is unknown.');
   if(cause instanceof PlatformError&&cause.status>=400&&cause.status<500&&cause.status!==408){setAttempt(null);onLock(false);setPreview(null);setRefresh(v=>v+1);}
  }finally{setBusy(false);client.dispose();}
 }
 function submit(event:FormEvent){event.preventDefault();if(!preview||!currentAgreement(preview)||!confirmed||blocked||busy||attempt||response.trim().length<5)return;
  void send({key:crypto.randomUUID(),body:{requestRevision,subscriptionRevision:preview.subscription.revision,response:response.trim()}});
 }
 const eligible=preview&&currentAgreement(preview);
 return <section className="billing-plan-approval" aria-label={t('Approve requested plan')}>
  <button type="button" disabled={blocked||busy||!!attempt} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{t(open?'Hide approval preview':'Approve & schedule requested plan')}</button>
  {open&&<div className="billing-plan-approval-detail">
   {!canApprove?<p role="alert">{t('Both billing manage and subscription manage permissions are required to approve a plan.')}</p>:<>
    {loading&&<p role="status">{t('Checking current subscription and requested quote…')}</p>}
    {error&&<p role="alert">{t(error)}</p>}
    {!loading&&!preview&&<button type="button" disabled={blocked||busy||!!attempt} onClick={()=>setRefresh(v=>v+1)}>{t('Reload approval preview')}</button>}
    {preview&&<><dl>
     <dt>{t('Current plan')}</dt><dd>{preview.subscription.snapshot.name} · BDT {preview.subscription.snapshot.price}</dd>
     <dt>{t('Requested plan')}</dt><dd>{preview.quote.plan.name} · BDT {preview.quote.plan.price}</dd>
     <dt>{t('Renewal date')}</dt><dd>{new Date(preview.quote.effectiveAt).toLocaleString()}</dd>
     <dt>{t('Quoted total')}</dt><dd>BDT {(preview.quote.totals.totalMinor/100).toFixed(2)}</dd>
    </dl>
    {!eligible?<p role="alert">{t('The subscription changed or the renewal date has passed. Ask the owner for a new quote; do not approve this request.')}</p>:<>
     {preview.quote.usageReviewRequired&&<p role="status">{t('Capacity must still pass the current limits check before approval.')}</p>}
     <p>{t('Approval closes this owner request and schedules the published plan at renewal. It does not create an invoice, verify payment or activate paid access.')}</p>
     <form onSubmit={submit}><label>{t('Response visible to shop owner')}<textarea required minLength={5} maxLength={1000} value={response} onChange={e=>setResponse(e.target.value)} placeholder={t('Explain the plan decision and any payment steps…')}/></label>
      <label className="billing-plan-approval-consent"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t('I confirm the requested plan, renewal date and billing condition.')}</label>
      <button type="submit" disabled={blocked||busy||!!attempt||!confirmed||response.trim().length<5}>{t('Confirm approve & schedule')}</button>
     </form>
    </>}
    </>}
    {attempt&&<button type="button" disabled={busy} onClick={()=>void send(attempt)}>{t(busy?'Saving…':'Retry same approval')}</button>}
   </>}
  </div>}
 </section>;
}
