"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createPlatformClient,PlatformError} from './platform-client';
import {executePasswordOwnerTransfer} from './owner-password-transfer-client';
import {OWNER_TRANSFER_NOTICES_CHANGED} from './owner-transfer-notice-policy';
import {validOwnerChangeDirectory,validOwnerChangeProposal,validOwnerChangeDecisionCommand,validOwnerChangeProposalAck,validOwnerChangeDecisionAck,type OwnerChangeDirectory,type OwnerChangeProposal,type OwnerChangeDecisionCommand} from './platform-policy';

type ReviewAction={kind:'PROPOSE'}|{kind:'REVIEW';requestId:string;decision:'APPROVE'|'REJECT'};
type Action=ReviewAction|{kind:'EXECUTE';requestId:string;candidate:string};
const passwordFlow=process.env.NEXT_PUBLIC_OWNER_PASSWORD_TRANSFER_ENABLED==='true';
const formatDate=(value:string,language:'en'|'bn')=>new Date(value).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'});
export function ShopOwnerChangeWorkspace({target,operatorId,canPropose,canApprove,blocked,onLock}:{target:string;operatorId:string;canPropose:boolean;canApprove:boolean;blocked:boolean;onLock:(value:boolean)=>void}){
 const {t,language}=useLanguage(),[value,setValue]=useState<OwnerChangeDirectory|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[version,setVersion]=useState(0),[action,setAction]=useState<Action|null>(null),opened=useRef(false);
 useEffect(()=>{let active=true;const client=createPlatformClient(sessionBoundary.capture().signal);queueMicrotask(()=>{if(!active)return;setLoading(true);setValue(null);setError('');void client.ownerChangeRequests(target).then(data=>{if(!active)return;if(!validOwnerChangeDirectory(data,target))throw new Error('Owner change history could not be verified.');setValue(data);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Owner change history could not be loaded.');}).finally(()=>{if(active)setLoading(false);});});return()=>{active=false;client.dispose();};},[target,version]);
 useEffect(()=>{const sync=()=>setVersion(v=>v+1);window.addEventListener(OWNER_TRANSFER_NOTICES_CHANGED,sync);return()=>window.removeEventListener(OWNER_TRANSFER_NOTICES_CHANGED,sync);},[]);
 useEffect(()=>()=>{if(opened.current)onLock(false);},[onLock]);
 const open=(next:Action)=>{if(blocked||loading||error||!value||action)return;opened.current=true;onLock(true);setAction(next);};
 const close=(saved:boolean)=>{opened.current=false;onLock(false);setAction(null);if(saved)setVersion(v=>v+1);};
 return <section className="platform-onboarding-summary" aria-label={t('Owner transfer and recovery review')}>
  <h3>{t('Owner transfer and recovery review')}</h3>
  <p>{t('This records requests and approvals only. It does not transfer ownership, revoke access or change live shop sessions.')}</p>
  <p>{t(passwordFlow?'Normal transfers additionally require current-owner password confirmation and a different authorized operator to execute within 15 minutes. Emergency execution remains disabled.':'Final owner transfer is unavailable in this environment.')}</p>
  {error&&<p role="alert">{t(error)}</p>}
  {loading?<DataSkeleton rows={2}>{t('Loading…')}</DataSkeleton>:value?<>
   {value.items.length?<ul className="platform-audit-list">{value.items.map(item=>{const openEmergency=item.mode==='EMERGENCY'&&item.status==='AWAITING_APPROVAL'&&new Date(item.expiresAt)>new Date()&&item.createdByOperatorId!==operatorId&&!item.decisions.some(d=>d.operatorId===operatorId);return <li key={item.id}>
    <header><strong>{t(item.mode==='NORMAL'?'Normal owner transfer request':'Emergency recovery request')}</strong><time>{formatDate(item.createdAt,language)}</time></header>
    <p>{t('Review status')}: <strong>{t(item.status)}</strong></p><p>{t('Proposed account ID')}: <code>{item.proposedUserId}</code></p><p>{t('Requested by operator')}: <code>{item.createdByOperatorId}</code></p>
    <p>{t('Reason')}: {item.reason}</p><p>{t('Expires')}: {formatDate(item.expiresAt,language)}</p>
    {item.mode==='NORMAL'&&<p><a href={`/owner-change#request=${encodeURIComponent(item.id)}`}>{t('Owner consent link')}</a> · {t('Share this link separately with both owner accounts; sign-in is required.')}</p>}
    {item.decisions.length>0&&<ul>{item.decisions.map(d=><li key={d.id}>{t(d.decision)} · {d.operatorId} · {formatDate(d.createdAt,language)} — {d.reason}</li>)}</ul>}
    {item.status==='AWAITING_IDENTITY_PROOF'&&<p role="status">{t(item.mode==='NORMAL'?'Both owners consented. Strong identity proof and a separate verified handoff are still required; access is unchanged.':'Two reviewers approved. Identity proof and a separate verified handoff are still required; owner access is unchanged.')}</p>}
    {passwordFlow&&item.mode==='NORMAL'&&item.status==='AWAITING_IDENTITY_PROOF'&&item.createdByOperatorId!==operatorId&&canApprove&&<div className="platform-actions"><button type="button" disabled={blocked} onClick={()=>open({kind:'EXECUTE',requestId:item.id,candidate:item.proposedUserId})}>{t('Finalize verified owner transfer')}</button></div>}
    {item.status==='EXECUTED'&&<p role="status">{t('An execution record exists; independently verify the current owner, old sessions and shop permissions before marking production ready.')}</p>}
    {openEmergency&&canApprove&&<div className="platform-actions"><button type="button" disabled={blocked} onClick={()=>open({kind:'REVIEW',requestId:item.id,decision:'APPROVE'})}>{t('Approve emergency review')}</button><button type="button" disabled={blocked} onClick={()=>open({kind:'REVIEW',requestId:item.id,decision:'REJECT'})}>{t('Reject emergency review')}</button></div>}
   </li>;})}</ul>:<p>{t('No owner change requests recorded.')}</p>}
   {canPropose&&<button type="button" disabled={blocked||!!action} className="shops-primary-action" onClick={()=>open({kind:'PROPOSE'})}>{t('Create owner change request')}</button>}
   <button type="button" disabled={blocked||!!action} onClick={()=>setVersion(v=>v+1)}>{t('Reload owner change requests')}</button>
  </>:null}
  {action&&action.kind==='EXECUTE'?<OwnerTransferConfirmForm key={`${target}:${action.requestId}`} target={target} action={action} onClose={()=>close(false)} onSaved={()=>close(true)}/>:action&&<OwnerChangeReviewForm key={`${target}:${action.kind}:${action.kind==='REVIEW'?action.requestId:''}`} target={target} operatorId={operatorId} action={action} onClose={()=>close(false)} onSaved={()=>close(true)}/>}
 </section>;
}

function OwnerChangeReviewForm({target,operatorId,action,onClose,onSaved}:{target:string;operatorId:string;action:ReviewAction;onClose:()=>void;onSaved:()=>void}){
 const {t}=useLanguage(),[mode,setMode]=useState<OwnerChangeProposal['mode']>('NORMAL'),[proposedUserId,setProposedUserId]=useState(''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),client=useRef<ReturnType<typeof createPlatformClient>|null>(null),alive=useRef(false),guard=useRef(false),attempt=useRef<{key:string;body:OwnerChangeProposal|OwnerChangeDecisionCommand}|null>(null);
 useEffect(()=>{const node=dialog.current;node?.showModal();const transport=createPlatformClient(sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();node?.close();};},[]);
 const locked=saving||uncertain;
 async function submit(event:FormEvent){event.preventDefault();if(guard.current||!client.current)return;guard.current=true;setSaving(true);setError('');try{
  if(!attempt.current){const body=action.kind==='PROPOSE'?{mode,proposedUserId:proposedUserId.trim(),reason:reason.trim()}: {decision:action.decision,reason:reason.trim()};
   if(!confirmed||!(action.kind==='PROPOSE'?validOwnerChangeProposal(body):validOwnerChangeDecisionCommand(body))){setError('Enter a valid account ID, review reason and explicit confirmation.');return;}
   attempt.current={key:crypto.randomUUID(),body};}
  const current=attempt.current;let response:unknown;
  if(action.kind==='PROPOSE'){const body=current.body as OwnerChangeProposal;response=await client.current.proposeOwnerChange(target,body,current.key);if(!validOwnerChangeProposalAck(response,target,body))throw new PlatformError('Owner change request response could not be verified. Retry the same request.',502);}
  else{const body=current.body as OwnerChangeDecisionCommand;response=await client.current.decideOwnerChange(target,action.requestId,body,current.key);if(!validOwnerChangeDecisionAck(response,action.requestId,operatorId,body))throw new PlatformError('Emergency review response could not be verified. Retry the same request.',502);}
  if(alive.current)onSaved();
 }catch(cause){if(!alive.current)return;const unknown=!(cause instanceof PlatformError)||cause.status>=500;setUncertain(unknown);if(!unknown)attempt.current=null;setError(cause instanceof Error?cause.message:'Owner review could not be saved.');}finally{guard.current=false;if(alive.current)setSaving(false);}}
 return <dialog ref={dialog} className="platform-confirm shops-form-dialog" aria-label={t('Review owner change request')} onCancel={event=>{event.preventDefault();if(!locked)onClose();}}><form onSubmit={submit} aria-label={t('Review owner change request')}><header><h2>{t(action.kind==='PROPOSE'?'Create owner change request':'Independent emergency review')}</h2></header>
  <p role="status">{t('No access change will occur after saving this request or decision.')}</p>
  {error&&<p role="alert">{t(error)}</p>}{uncertain&&<p role="status">{t('Save result is unknown. Retry the same request before continuing.')}</p>}
  <fieldset disabled={locked}>
   {action.kind==='PROPOSE'&&<><label>{t('Review mode')}<select value={mode} onChange={e=>setMode(e.target.value as OwnerChangeProposal['mode'])}><option value="NORMAL">{t('Normal owner transfer request')}</option><option value="EMERGENCY">{t('Emergency recovery request')}</option></select></label>
    <label>{t('Proposed account ID')}<input required maxLength={128} value={proposedUserId} onChange={e=>setProposedUserId(e.target.value)}/></label></>}
   <label>{t('Reason')}<textarea required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label className="platform-checkbox"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>{t('I understand this is a review record, not an ownership transfer.')}</span></label>
  </fieldset><footer><button type="button" disabled={locked} onClick={onClose}>{t('Cancel')}</button><button type="submit" disabled={saving}>{t(uncertain?'Retry same request':saving?'Saving…':'Save review record')}</button></footer>
 </form></dialog>;
}

function OwnerTransferConfirmForm({target,action,onClose,onSaved}:{target:string;action:Extract<Action,{kind:'EXECUTE'}>;onClose:()=>void;onSaved:()=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null);
 const [confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const busy=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;const node=dialog.current;node?.showModal();return()=>{alive.current=false;node?.close();};},[]);
 async function submit(event:FormEvent){event.preventDefault();if(!confirmed||busy.current)return;busy.current=true;setSaving(true);setError('');
  const session=sessionBoundary.capture();try{await executePasswordOwnerTransfer(target,action.requestId,action.candidate,session.signal);if(alive.current&&session.isCurrent())onSaved();}
  catch(e){if(alive.current){const unknown=!(e instanceof PlatformError)||e.status>=500;setUncertain(unknown);setError(e instanceof Error?e.message:'Owner transfer could not be verified.');}}
  finally{busy.current=false;if(alive.current)setSaving(false);}
 }
 return <dialog ref={dialog} className="platform-confirm shops-form-dialog" data-danger="true" aria-label={t('Finalize owner transfer')} onCancel={event=>{event.preventDefault();if(!saving)onClose();}}><form onSubmit={submit} aria-label={t('Finalize owner transfer')}><header><h2>{t('Final owner transfer authorization')}</h2></header>
  <p>{t("Both owners must have consented. The current owner must have re-entered their own password within the last 15 minutes. You must be a different authorized operator than the request creator.")}</p>
  <p>{t('Request')}: <code>{action.requestId}</code></p><p>{t('Next owner')}: <code>{action.candidate}</code></p>
  <p role="alert">{t("This action changes shop ownership, revokes the previous owner membership and active sessions, and cannot be undone from this screen.")}</p>
  <label className="platform-checkbox"><input type="checkbox" checked={confirmed} disabled={saving||uncertain} onChange={e=>setConfirmed(e.target.checked)}/><span>{t("I checked the request, consent and proposed account and authorize the final handover.")}</span></label>
  {error&&<p role="alert">{t(error)}</p>}{uncertain&&<p role="status">{t("The result is uncertain. Close and reload the owner directory before attempting anything else.")}</p>}
  <footer><button type="button" disabled={saving} onClick={onClose}>{t('Close')}</button><button type="submit" disabled={!confirmed||saving||uncertain}>{t(saving?'Executing…':'Execute transfer')}</button></footer>
 </form></dialog>;
}
