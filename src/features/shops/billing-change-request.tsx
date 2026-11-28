"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Select} from '@/components/ui/select';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import {isBillingQuoteExpired,validBillingChangeQuote,validBillingPlans,type BillingChangeQuote,type BillingPlan} from './billing-change-policy';
import {commercialFeatures} from '../platform/commercial-policy';
import type {BillingRequestBody} from './billing-portal-policy';
import './billing-change-request.css';
const money=(n:number)=>'BDT '+(n/100).toFixed(2);
type Attempt={kind:'quote';key:string;planId:string}|{kind:'request';key:string;body:BillingRequestBody};
const featureNames:Record<(typeof commercialFeatures)[number],string>={pos:'Point of sale',catalog:'Medicine catalog',inventory:'Inventory',purchases:'Purchases',customers:'Customers',finance:'Finance',reports:'Reports',hr:'HR & attendance',communications:'Notifications',team:'Team access',customization:'Branding & customization'};
function planTerm(plan:BillingPlan){return plan.term.kind==='MONTHLY'?'Monthly':plan.term.kind==='ANNUAL'?'Yearly':plan.term.kind==='LIFETIME'?'One-time / lifetime':`Every ${plan.term.days} days`;}
function planLimit(value:number|null,label:string){return value===null?`Unlimited ${label}`:`${value.toLocaleString('en-BD')} ${label}`;}
function storageLimit(value:number|null){return value===null?'Unlimited storage':value>=1073741824?`${+(value/1073741824).toFixed(1)} GB storage`:`${+(value/1048576).toFixed(1)} MB storage`;}
export function BillingChangeRequest({target,blocked,enabled,canRequest,onLock,onSaved}:{target:string;blocked:boolean;enabled:boolean;canRequest:boolean;onLock:(value:boolean)=>void;onSaved:()=>void}){
 const {t}=useLanguage(),[open,setOpen]=useState(false),[plans,setPlans]=useState<{id:string;plan:BillingPlan}[]|null>(null),[before,setBefore]=useState<string|undefined>(),[version,setVersion]=useState(0),[mode,setMode]=useState('PLAN'),[planId,setPlanId]=useState(''),[expandedId,setExpandedId]=useState<string|null>(null),[quote,setQuote]=useState<BillingChangeQuote|null>(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[pending,setPending]=useState<Attempt|null>(null),[error,setError]=useState(''),[catalogError,setCatalogError]=useState('');
 const client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),live=useRef(false),guard=useRef(false),requestForm=useRef<HTMLDivElement>(null);
 useEffect(()=>{live.current=true;const c=createWorkspaceClient(target,sessionBoundary.capture().signal);client.current=c;return()=>{live.current=false;c.dispose();};},[target]);
 useEffect(()=>{if(open&&planId)requestForm.current?.scrollIntoView({block:'nearest',behavior:'smooth'});},[open,planId]);
 useEffect(()=>{let current=true;const transport=client.current;if(!transport)return;transport.billingPlans(before).then(v=>{if(!current)return;if(!validBillingPlans(v,target))throw new WorkspaceError('Plan catalog could not be verified.',502);setPlans(v.items);setCatalogError('');}).catch(e=>{if(current){setPlans(null);setCatalogError(e instanceof Error?e.message:'Plan catalog is unavailable.');}});return()=>{current=false;};},[before,version,target]);
 async function send(attempt:Attempt){
  if(guard.current||blocked||!enabled||!canRequest)return;guard.current=true;setBusy(true);setPending(attempt);setError('');onLock(true);
  try{const value=attempt.kind==='quote'?await client.current!.billingChangeQuote(attempt.planId,attempt.key):await client.current!.billingRequest(attempt.body,attempt.key);if(!live.current)return;
   if(attempt.kind==='quote'){if(!validBillingChangeQuote(value,target,attempt.planId))throw new WorkspaceError('Change quote could not be verified.',502);setQuote(value);setPending(null);onLock(false);}
   else{if(!value||typeof value!=='object'||!('id'in value)||typeof value.id!=='string'||!('status'in value)||!['OPEN','ACKNOWLEDGED','RESOLVED','REJECTED'].includes(String(value.status)))throw new WorkspaceError('Request result could not be verified.',502);setPending(null);setQuote(null);setNote('');setOpen(false);onLock(false);onSaved();}
  }catch(e){if(!live.current)return;setError(e instanceof Error?e.message:'Change request result is unknown.');if(e instanceof WorkspaceError&&e.status>=400&&e.status<500&&e.status!==408){setPending(null);onLock(false);if(e.status===409)setQuote(null);}}
  finally{guard.current=false;if(live.current)setBusy(false);}
 }
 function submit(e:FormEvent){e.preventDefault();if(blocked||guard.current||pending||!enabled||!canRequest)return;if(note.trim().length<5){setError('Write at least five characters in the request note.');return;}if(mode==='PLAN'&&(!quote||isBillingQuoteExpired(quote))){setQuote(null);setError('Quote expired. Preview the plan again before requesting.');return;}void send({kind:'request',key:crypto.randomUUID(),body:mode==='PLAN'?{kind:'PLAN_CHANGE',quoteId:quote!.id,note:note.trim()}:{kind:'NEGOTIATION',note:note.trim()}});}
 const locked=busy||!!pending;
 return <section className="billing-change-request" aria-label={t('Explore plans')}>
  <div className="billing-plans-heading"><div><span className="billing-plans-eyebrow">{t('Subscription plans')}</span><h3>{t('Explore plans')}</h3><p>{t('Compare published plans available to your shop before requesting a change.')}</p></div><span className="billing-plans-tag">{t('Shop billing')}</span></div>
  {catalogError&&<div className="billing-plans-error" role="alert"><p>{t(catalogError)}</p><button type="button" disabled={blocked||locked} onClick={()=>{setPlans(null);setCatalogError('');setVersion(v=>v+1);}}>{t('Retry plans')}</button></div>}
  {!plans&&!catalogError&&<DataSkeleton variant="form" rows={3}>{t('Loading available plans…')}</DataSkeleton>}
  {plans&&<><div className="billing-plan-grid">{plans.slice(0,20).map(({id,plan})=>{
   const features=commercialFeatures.filter(key=>plan.features[key]),expanded=expandedId===id;
   return <article className={`billing-plan-card${planId===id?' billing-plan-card-selected':''}`} key={id}>
    <div className="billing-plan-card-top"><span className="billing-plan-status">{t('Available plan')}</span><span>{t(planTerm(plan))}</span></div>
    <h4>{plan.name}</h4><p className="billing-plan-price"><strong>৳{plan.price}</strong><span>BDT · {t(planTerm(plan))}</span></p>
    <ul className="billing-plan-highlights">{features.slice(0,3).map(key=><li key={key}>{t(featureNames[key])}</li>)}{!features.length&&<li>{t('No additional modules included')}</li>}</ul>
    <div className="billing-plan-capacity"><span>{t(planLimit(plan.limits.branches,'branches'))}</span><span>{t(planLimit(plan.limits.seats,'team seats'))}</span><span>{t(storageLimit(plan.limits.storageBytes))}</span></div>
    <button type="button" className="billing-plan-details-toggle" aria-expanded={expanded} aria-controls={`billing-plan-details-${id}`} onClick={()=>setExpandedId(expanded?null:id)}>{t(expanded?'Hide details':'View details')}</button>
    {expanded&&<div id={`billing-plan-details-${id}`} className="billing-plan-details"><strong>{t('Included modules')}</strong><ul>{features.map(key=><li key={key}>{t(featureNames[key])}</li>)}</ul><p>{t('Trial')}: {plan.trialDays} {t('days')} · {t('Grace')}: {plan.graceDays} {t('days')}</p><p>{t('The shown price is the plan price. Taxes and final terms are confirmed in a quote.')}</p></div>}
    {canRequest&&<button type="button" className="billing-plan-choose" disabled={blocked||locked||!enabled} onClick={()=>{setPlanId(id);setQuote(null);setMode('PLAN');setError('');setOpen(true);}}>{t(planId===id?'Selected for quote':'Choose this plan')}</button>}
   </article>;
  })}</div>
  <nav className="billing-plan-pages" aria-label={t('Plan catalog pages')}><button type="button" disabled={blocked||locked||!before} onClick={()=>{setPlans(null);setPlanId('');setExpandedId(null);setQuote(null);setBefore(undefined);}}>{t('Newest plans')}</button>{plans.length>20&&<button type="button" disabled={blocked||locked} onClick={()=>{setPlans(null);setPlanId('');setExpandedId(null);setQuote(null);setBefore(plans[19].id);}}>{t('More plans')}</button>}</nav>
  {!plans.length&&<p className="billing-plans-empty">{t('No published plan is available for this shop yet. Ask the platform administrator or request a negotiated plan.')}</p>}</>}
  <p className="billing-plans-disclaimer">{t('Plans and prices come from your shop’s eligible published catalog. No plan changes until review, approval and payment settlement.')}</p>
  {!canRequest?<p role="status">{t('Plan comparison is available in read-only mode. Ask the shop owner for billing request permission.')}</p>:<>
  <button type="button" className="billing-plan-request-toggle" aria-expanded={open} disabled={blocked||locked} onClick={()=>{setError('');setOpen(v=>!v);}}>{t('Change or negotiate plan')}</button>{open&&<div ref={requestForm} className="billing-plan-request-form">
  <p>{t('Review a renewal quote or request a dedicated agreement. Approval and billing settlement are separate.')}</p>
  <ol className="billing-change-journey" aria-label={t('How plan changes work')}>
   <li><strong>{t('Step 1 — Shop Owner')}</strong> {t('Choose a plan, preview the renewal quote and send a request. Your current plan stays active.')}</li>
   <li><strong>{t('Step 2 — Super Admin')}</strong> {t('For a valid plan request, the Super Admin can approve and schedule the requested plan together. Negotiated changes need an agreed plan.')}</li>
   <li><strong>{t('Step 3 — Billing and renewal')}</strong> {t('Paid plan access requires a verified and settled invoice before the scheduled change takes effect.')}</li>
  </ol>{error&&<p role="alert">{t(error)}{!pending&&<button type="button" disabled={blocked||busy} onClick={()=>{setError('');setPlans(null);setVersion(v=>v+1);}}>{t('Retry')}</button>}</p>}
  <label>{t('Change request type')}<Select aria-label={t('Change request type')} disabled={blocked||locked} value={mode} onChange={e=>{setMode(e.target.value);setQuote(null);setError('');}}><option value="PLAN">{t('Change at renewal')}</option><option value="NEGOTIATION">{t('Request a negotiated plan')}</option></Select></label>
  {mode==='PLAN'&&<>{plans&&<><label>{t('Available plan')}<Select aria-label={t('Available plan')} disabled={blocked||locked} value={planId} onChange={e=>{setPlanId(e.target.value);setQuote(null);setError('');}}><option value="">{t('Choose a plan')}</option>{plans.slice(0,20).map(p=><option key={p.id} value={p.id}>{p.plan.name} · BDT {p.plan.price}</option>)}</Select></label>{!plans.length&&<p>{t('No alternative published plan is available. Request a negotiated plan instead.')}</p>}<button type="button" disabled={blocked||locked||!enabled||!planId} onClick={()=>void send({kind:'quote',key:crypto.randomUUID(),planId})}>{t('Preview renewal quote')}</button></>}{quote&&<BillingQuoteDetails quote={quote}/>}</>}
  {mode==='PLAN'&&<p className="billing-plan-renewal-note">{t('Quotes apply at renewal, not immediately. If a quote is unavailable, ask for a negotiated plan review instead.')}</p>}
  {(mode==='NEGOTIATION'||!!quote)&&<form onSubmit={submit}><fieldset disabled={blocked||locked||!enabled}><label>{t('Change request note')}<textarea required minLength={5} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label><button type="submit">{t(mode==='PLAN'?'Send plan change request':'Send negotiated plan request')}</button></fieldset></form>}
  {pending&&<div role="status"><p>{t('Keep this request unchanged until its result is confirmed.')}</p><button type="button" disabled={busy||blocked} onClick={()=>void send(pending)}>{t(busy?'Sending…':'Retry same change request')}</button></div>}
 </div>}</>}
 </section>;
}
export function BillingQuoteDetails({quote:q,platform=false}:{quote:BillingChangeQuote;platform?:boolean}){
 const {t}=useLanguage(),[expired,setExpired]=useState(false);
 useEffect(()=>{const check=()=>setExpired(isBillingQuoteExpired(q));check();const timer=setInterval(check,15_000);return()=>clearInterval(timer);},[q.expiresAt]);
 return <article className="billing-change-quote"><h4>{q.plan.name}</h4>{expired&&<p role="alert" className="billing-change-quote-expired">{t(platform?'This quote has expired for new submissions. An existing owner request can only be approved after the platform revalidates the current plan and renewal date.':'This quote has expired. Preview the plan again before sending a new plan change request.')}</p>}<dl><dt>{t('Effective at renewal')}</dt><dd>{new Date(q.effectiveAt).toLocaleString()}</dd><dt>{t('Term ends')}</dt><dd>{q.periodEnd?new Date(q.periodEnd).toLocaleString():t('No end date')}</dd><dt>{t('Plan amount')}</dt><dd>{money(q.totals.grossMinor)}</dd><dt>{t('Tax')}</dt><dd>{money(q.totals.taxMinor)}</dd><dt>{t('Quoted total')}</dt><dd>{money(q.totals.totalMinor)}</dd><dt>{t('Quote expires')}</dt><dd>{new Date(q.expiresAt).toLocaleString()}</dd></dl><p>{t('This quote is a review estimate. It does not change your subscription or confirm a payment.')}</p>{q.usageReviewRequired&&<p role="status">{t('Current usage exceeds the base plan limits. Add-ons and capacity require review before approval.')}</p>}{q.overdueTerm&&<p role="status">{t('This renewal is overdue. Service dates require review before approval.')}</p>}</article>;}
export function BillingRequestedQuote({target,id,platform=false,blocked}:{target:string;id:string;platform?:boolean;blocked:boolean}){
 const {t}=useLanguage(),[quote,setQuote]=useState<BillingChangeQuote|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),live=useRef(false),controller=useRef<AbortController|null>(null);
 useEffect(()=>{live.current=true;return()=>{live.current=false;controller.current?.abort();};},[target,id]);
 async function load(){setBusy(true);setError('');controller.current=new AbortController();const session=sessionBoundary.capture().signal;try{const r=await fetch(platform?`/api/backend/platform/shops/${target}/billing-change-quotes/${id}`:`/api/backend/tenant-workspace/${target}/billing/change-quotes/${id}`,{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.any([controller.current.signal,session])}),v=await r.json();if(!live.current||session.aborted)return;if(!r.ok||v?.success!==true||!validBillingChangeQuote(v.data,target))throw new Error('Requested quote could not be verified.');setQuote(v.data);}catch(e){if(live.current){setQuote(null);setError(e instanceof Error?e.message:'Quote is unavailable.');}}finally{if(live.current)setBusy(false);}}
 return <div className="billing-requested-quote"><button type="button" disabled={busy||blocked} onClick={()=>quote?setQuote(null):void load()}>{t(quote?'Hide requested quote':'View requested quote')}</button>{error&&<p role="alert">{t(error)}</p>}{quote&&<BillingQuoteDetails quote={quote} platform={platform}/>}</div>;
}
