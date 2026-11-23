"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Select} from '@/components/ui/select';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createPlatformClient,PlatformError} from './platform-client';
import {canIssueOwnerInvitation,validOwnerInviteList,validIssuedOwnerInvite,validIssueOwnerInvite,validRevokeOwnerInvite,validRevokedOwnerInvite,type OwnerInvite,type IssueOwnerInvite} from './owner-invitation-policy';
import './owner-invitations.css';
export function OwnerInvitations({target,pending,writesEnabled,onLock,onIssued}:{target:string;pending:boolean;writesEnabled:boolean;onLock:(v:boolean)=>void;onIssued:()=>void}){
 const {t,language}=useLanguage(),client=useRef<ReturnType<typeof createPlatformClient>|null>(null),alive=useRef(false),[rows,setRows]=useState<OwnerInvite[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0),[issue,setIssue]=useState(false),[revoking,setRevoking]=useState<OwnerInvite|null>(null),[link,setLink]=useState<{id:string;value:string}|null>(null),[copied,setCopied]=useState(false);
 useEffect(()=>{const transport=createPlatformClient(sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();onLock(false);};},[target,onLock]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;setLoading(true);setRows([]);setError('');void client.current!.invitations(target).then(value=>{if(!active)return;if(!validOwnerInviteList(value,target))throw new Error('Owner invitations could not be verified.');setRows(value.items);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Invitations could not be loaded.');}).finally(()=>{if(active)setLoading(false);});});return()=>{active=false;};},[target,reload]);
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(active)setNow(Date.now());});const next=Math.min(...rows.filter(r=>r.status==='PENDING').map(r=>Date.parse(r.expiresAt)).filter(n=>n>Date.now()));const timer=Number.isFinite(next)?setTimeout(()=>setNow(Date.now()),Math.max(1,next-Date.now()+1)):undefined;return()=>{active=false;if(timer)clearTimeout(timer);};},[rows]);
 const copyable=pending&&link&&rows.some(r=>r.id===link.id&&r.status==='PENDING'&&Date.parse(r.expiresAt)>now);
 return <section className="platform-owner-invitations" aria-label={t(pending?'Owner invitations':'Owner acceptance history')}><h3>{t(pending?'Owner invitations':'Owner acceptance history')}</h3><p>{t(pending?'Create a time-limited link for the requested owner account. Share it through your approved channel; no email is sent automatically.':'The 20 most recent invitations are shown. An accepted invitation proves that account accepted at that time, not current owner membership or access.')}</p>{error&&<p role="alert">{t(error)}</p>}<div className="platform-actions"><button disabled={issue||!!revoking||loading} onClick={()=>setReload(r=>r+1)}>{t('Reload invitations')}</button>{canIssueOwnerInvitation(pending,writesEnabled,rows.some(r=>r.status==='ACCEPTED'))&&<button disabled={issue||!!revoking||loading||!!error} className="shops-primary-action" onClick={()=>{onLock(true);setIssue(true);}}>{t('Create owner invitation')}</button>}</div>
 {loading?<DataSkeleton rows={2}>{t('Loading…')}</DataSkeleton>:<ul className="platform-audit-list">{rows.map(r=><li key={r.id}><strong>{t(r.status==='PENDING'&&Date.parse(r.expiresAt)<=now?'EXPIRED':r.status)}</strong><p>{t('Expires')}: {new Date(r.expiresAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</p>{r.acceptedAt&&<p>{t('Accepted at')}: {new Date(r.acceptedAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</p>}{r.status==='ACCEPTED'&&r.acceptedUserId&&<p>{t('Accepted account ID')}: <code>{r.acceptedUserId}</code></p>}{pending&&writesEnabled&&r.status==='PENDING'&&Date.parse(r.expiresAt)>now&&!issue&&!revoking&&<button type="button" onClick={()=>{onLock(true);setRevoking(r);}}>{t('Revoke owner invitation')}</button>}</li>)}</ul>}
 {copyable&&<div className="platform-invitation-link"><label>{t('Owner invitation link')}<input readOnly value={link.value} onFocus={e=>e.target.select()}/></label><button onClick={()=>void navigator.clipboard.writeText(link.value).then(()=>setCopied(true)).catch(()=>setError('Select and copy the invitation link manually.'))}>{t(copied?'Copied':'Copy link')}</button><p role="status">{t('Delivery pending. Copy this private link and send it to the invited owner.')}</p><small>{t('This secret link is shown only after creation. A replacement invalidates the previous link.')}</small></div>}
 {pending&&issue&&<IssueForm target={target} onClose={()=>{setIssue(false);onLock(false);}} onSaved={(id,token)=>{const url=new URL('/owner-invitation',location.origin);url.hash=new URLSearchParams({token}).toString();setLink({id,value:url.toString()});setCopied(false);setIssue(false);onLock(false);setReload(r=>r+1);onIssued();}}/>}
 {pending&&revoking&&<RevokeForm target={target} invitationId={revoking.id} onClose={()=>{setRevoking(null);onLock(false);}} onSaved={()=>{setLink(null);setRevoking(null);onLock(false);setReload(value=>value+1);onIssued();}}/>}
 </section>;
}
function IssueForm({target,onClose,onSaved}:{target:string;onClose:()=>void;onSaved:(id:string,token:string)=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null),client=useRef<ReturnType<typeof createPlatformClient>|null>(null),alive=useRef(false),guard=useRef(false),attempt=useRef<{body:IssueOwnerInvite;key:string}|null>(null),[hours,setHours]=useState(24),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');const locked=saving||uncertain;
 useEffect(()=>{const node=dialog.current;node?.showModal();const transport=createPlatformClient(sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();node?.close();};},[]);
 async function save(e:FormEvent){e.preventDefault();if(guard.current||!client.current)return;guard.current=true;setSaving(true);setError('');try{if(!attempt.current){const body={hours,reason:reason.trim()};if(!confirmed||!validIssueOwnerInvite(body)){setError('Enter a reason and confirm the invitation.');return;}attempt.current={body,key:crypto.randomUUID()};}const c=attempt.current,value=await client.current.issueInvite(target,c.body,c.key);if(!alive.current)return;if(!validIssuedOwnerInvite(value,target))throw new PlatformError('Invitation response could not be verified. Retry the same request.',502);onSaved(value.invitation.id,value.token);}catch(cause){if(!alive.current)return;const unknown=!(cause instanceof PlatformError)||cause.status>=500;setUncertain(unknown);if(!unknown)attempt.current=null;setError(cause instanceof Error?cause.message:'Invitation could not be created.');}finally{guard.current=false;if(alive.current)setSaving(false);}}
 return <dialog ref={dialog} className="platform-confirm shops-form-dialog" aria-label={t('Create owner invitation')} onCancel={e=>{e.preventDefault();if(!locked)onClose();}}><form onSubmit={save}><header><h2>{t('Create owner invitation')}</h2><p>{t('A new link invalidates previous pending links. The owner must sign in with the matching account and accept before expiry.')}</p></header>{error&&<p role="alert">{t(error)}</p>}{uncertain&&<p role="status">{t('Save result is unknown. Retry the same request before continuing.')}</p>}<fieldset disabled={locked}><label>{t('Invitation validity')}<Select aria-label={t('Invitation validity')} value={hours} onChange={e=>setHours(Number(e.target.value))}>{[24,72,168].map(h=><option key={h} value={h}>{h} {t('hours')}</option>)}</Select></label><label>{t('Invitation reason')}<textarea required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><label className="platform-checkbox"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>{t('Create this invitation and replace any pending link.')}</span></label></fieldset><footer><button type="button" disabled={locked} onClick={onClose}>{t('Cancel')}</button><button type="submit" disabled={saving}>{t(saving?'Saving…':uncertain?'Retry same request':'Create invitation link')}</button></footer></form></dialog>;
}


function RevokeForm({target,invitationId,onClose,onSaved}:{target:string;invitationId:string;onClose:()=>void;onSaved:()=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null),client=useRef<ReturnType<typeof createPlatformClient>|null>(null);
 const attempt=useRef<{body:{reason:string};key:string}|null>(null),inFlight=useRef(false);
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const locked=busy||uncertain;
 useEffect(()=>{
  const node=dialog.current,transport=createPlatformClient(sessionBoundary.capture().signal);
  client.current=transport;node?.showModal();
  return()=>{client.current=null;transport.dispose();node?.close();};
 },[]);
 async function save(event:FormEvent){
  event.preventDefault();
  const transport=client.current;
  if(!transport||inFlight.current)return;
  const body={reason:reason.trim()};
  if(!attempt.current&&!validRevokeOwnerInvite(body))return;
  attempt.current??={body,key:crypto.randomUUID()};
  inFlight.current=true;setBusy(true);setError('');
  try{
   const pending=attempt.current;
   const result=await transport.revokeInvite(target,invitationId,pending.body,pending.key);
   if(client.current!==transport)return;
   if(!validRevokedOwnerInvite(result,target,invitationId))throw new PlatformError('Invitation response could not be verified. Retry the same request.',502);
   onSaved();
  }catch(cause){
   if(client.current!==transport)return;
   const unknown=!(cause instanceof PlatformError)||cause.status>=500;
   setUncertain(unknown);
   if(!unknown)attempt.current=null;
   setError(cause instanceof Error?cause.message:'Invitation could not be revoked.');
  }finally{
   inFlight.current=false;
   if(client.current===transport)setBusy(false);
  }
 }
 return <dialog ref={dialog} className="platform-confirm shops-form-dialog" aria-label={t('Revoke owner invitation')} onCancel={event=>{event.preventDefault();if(!locked)onClose();}}>
  <form onSubmit={save}>
   <h2>{t('Revoke owner invitation')}</h2>
   <p>{t('The recipient will no longer be able to accept this link.')}</p>
   {error&&<p role="alert">{t(error)}</p>}
   <label>{t('Invitation reason')}<textarea required minLength={5} maxLength={1000} disabled={locked} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <footer><button type="button" disabled={locked} onClick={onClose}>{t('Cancel')}</button><button type="submit" disabled={busy||reason.trim().length<5}>{t(uncertain?'Retry same request':'Confirm')}</button></footer>
  </form>
 </dialog>;
}
