"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useAuth} from '@/components/providers/auth-provider';
import {useLanguage} from '@/lib/i18n/language-provider';
import {DataSkeleton,SessionSkeleton} from '@/components/ui/skeleton';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createOwnerChangeConsentClient} from './owner-change-consent-client';
import {validOwnerChangeId,validOwnerConsentView,validOwnerConsentAck,validOwnerConsentAction,type OwnerConsentView,type OwnerConsentAction} from './owner-change-consent-policy';
import {PlatformError} from './platform-client';
import {OwnerTransferNotices} from './owner-transfer-notices';
import {OWNER_TRANSFER_NOTICES_CHANGED} from './owner-transfer-notice-policy';
import './platform.css';import './owner-invitations.css';

export function OwnerChangeConsentPage(){
 const {status,user,logout}=useAuth(),{t}=useLanguage(),[requestId,setRequestId]=useState<string|null>(null),[loaded,setLoaded]=useState(false),[locked,setLocked]=useState(false),capturedRequest=useRef<string|null|undefined>(undefined);
 useEffect(()=>{
  // Keep the fragment-only ID across React Strict Mode effect replay; remove it from the visible URL once.
  if(capturedRequest.current===undefined){const value=new URLSearchParams(location.hash.slice(1)).get('request');capturedRequest.current=validOwnerChangeId(value)?value:null;history.replaceState(history.state,'',location.pathname);}
  queueMicrotask(()=>{setRequestId(capturedRequest.current??null);setLoaded(true);});
  // Selecting a different notice while already on this page is a same-document hash change.
  const selectFromHash=()=>{const value=new URLSearchParams(location.hash.slice(1)).get('request');if(!validOwnerChangeId(value))return;capturedRequest.current=value;history.replaceState(history.state,'',location.pathname);setRequestId(value);setLoaded(true);};
  window.addEventListener('hashchange',selectFromHash);return()=>window.removeEventListener('hashchange',selectFromHash);
 },[]);
 return <main className="platform-panel owner-invitation-page"><header className="platform-top"><h1>{t('Owner change consent')}</h1>{status==='authenticated'&&<button type="button" disabled={locked} onClick={logout}>{t('Sign out')}</button>}</header>
  {status==='authenticated'&&user&&<OwnerTransferNotices/>}
  {!loaded||status==='checking'?<SessionSkeleton>{t('Checking your session…')}</SessionSkeleton>:!requestId?<p role="status">{t('Choose a transfer from your history, or open a valid owner change consent link.')}</p>:status!=='authenticated'||!user?<SignIn/>:<ConsentReview key={`${requestId}:${user.id}`} requestId={requestId} userId={user.id} onLock={setLocked}/>}
 </main>;
}
function SignIn(){const {login}=useAuth(),{t}=useLanguage(),[identity,setIdentity]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');try{await login(identity.trim(),password);setPassword('');}catch{setError('Sign-in failed. Check your account details.');}finally{setBusy(false);}}
 return <form className="owner-consent" onSubmit={submit}><h2>{t('Sign in to review owner change')}</h2><p>{t('Only the current and proposed owner accounts can record consent.')}</p>{error&&<p role="alert">{t(error)}</p>}<fieldset disabled={busy}><label>{t('Username or email')}<input required autoComplete="username" value={identity} onChange={e=>setIdentity(e.target.value)}/></label><label>{t('Password')}<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label></fieldset><button type="submit" disabled={busy}>{t(busy?'Signing in…':'Sign in')}</button></form>;
}
function ConsentReview({requestId,userId,onLock}:{requestId:string;userId:string;onLock:(v:boolean)=>void}){
 const {t}=useLanguage(),client=useRef<ReturnType<typeof createOwnerChangeConsentClient>|null>(null),guard=useRef(false),alive=useRef(false),attempt=useRef<OwnerConsentAction|null>(null);
 const [value,setValue]=useState<OwnerConsentView|null>(null),[loading,setLoading]=useState(true),[reload,setReload]=useState(0),[decision,setDecision]=useState<OwnerConsentAction['decision']>('ACCEPT'),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const transport=createOwnerChangeConsentClient(sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();onLock(false);};},[onLock]);
 useEffect(()=>{const sync=()=>setReload(v=>v+1);window.addEventListener(OWNER_TRANSFER_NOTICES_CHANGED,sync);return()=>window.removeEventListener(OWNER_TRANSFER_NOTICES_CHANGED,sync);},[]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;setLoading(true);setValue(null);setError('');void client.current!.preview(requestId).then(data=>{if(!active)return;if(!validOwnerConsentView(data,requestId,userId))throw new Error('Consent response could not be verified.');setValue(data);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Consent request unavailable.');}).finally(()=>{if(active)setLoading(false);});});return()=>{active=false;};},[requestId,userId,reload]);
 async function submit(event:FormEvent){event.preventDefault();if(guard.current||!client.current||!value?.canDecide)return;guard.current=true;setSaving(true);onLock(true);setError('');try{
  if(!attempt.current){const body={decision,reason:reason.trim(),confirm:true} as const;if(!confirmed||!validOwnerConsentAction(body)){setError('Enter a reason and confirm your own decision.');onLock(false);return;}attempt.current=body;}
  const result=await client.current.decide(requestId,attempt.current);if(!alive.current)return;
  if(!validOwnerConsentAck(result,requestId,userId,attempt.current))throw new PlatformError('Consent save could not be verified. Retry the same decision.',502);
  setUncertain(false);setReload(v=>v+1);onLock(false);
 }catch(cause){if(!alive.current)return;const unknown=!(cause instanceof PlatformError)||cause.status>=500;setUncertain(unknown);if(!unknown)attempt.current=null;setError(cause instanceof Error?cause.message:'Consent could not be saved.');onLock(unknown);}finally{guard.current=false;if(alive.current)setSaving(false);}}
 const r=value?.request;return <section className="owner-consent" aria-label={t('Owner change consent details')}>
  {loading?<DataSkeleton rows={3}>{t('Loading…')}</DataSkeleton>:r?<><h2>{r.shopName}</h2><p>{t('Your role in this request')}: <strong>{t(r.actor)}</strong></p>
   <p>{t('Current owner account ID')}: <code>{r.currentOwnerId}</code></p><p>{t('Proposed account ID')}: <code>{r.proposedUserId}</code></p>
   <p>{t('Reason')}: {r.reason}</p><p>{t('Expires')}: {new Date(r.expiresAt).toLocaleString(undefined,{timeZone:'Asia/Dhaka'})}</p>
   <p>{t('Review status')}: <strong>{t(r.status)}</strong></p>
   {r.consents.length>0&&<ul>{r.consents.map(c=><li key={c.userId}>{c.userId}: {t(c.decision)} · {new Date(c.createdAt).toLocaleString(undefined,{timeZone:'Asia/Dhaka'})}</li>)}</ul>}
   <p role="status">{t('Consent records are not identity proof or an executed ownership transfer. The existing owner keeps access.')}</p>
   {process.env.NEXT_PUBLIC_OWNER_PASSWORD_TRANSFER_ENABLED==='true'&&r.mode==='NORMAL'&&r.status==='AWAITING_IDENTITY_PROOF'&&r.actor==='CURRENT_OWNER'&&!uncertain&&<OwnerPasswordConfirm requestId={requestId}/>}
   {value.canDecide?<form onSubmit={submit}><fieldset disabled={saving||uncertain}><label>{t('Your decision')}<select value={decision} onChange={e=>setDecision(e.target.value as OwnerConsentAction['decision'])}><option value="ACCEPT">{t('ACCEPT')}</option><option value="DECLINE">{t('DECLINE')}</option></select></label>
    <label>{t('Consent reason')}<textarea required minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <label className="platform-checkbox"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>{t('I confirm this is my own decision, and it does not immediately change shop ownership.')}</span></label></fieldset>
    <button type="submit" disabled={saving||!confirmed}>{t(uncertain?'Retry same request':saving?'Saving…':'Record my decision')}</button></form>:<p>{t('This request is closed, expired or already answered by your account.')}</p>}
  </>:null}{error&&<p role="alert">{t(error)}</p>}{uncertain&&<p role="status">{t('Save result is unknown. Retry the same request before continuing.')}</p>}
  {!loading&&!uncertain&&<button type="button" disabled={saving} onClick={()=>setReload(v=>v+1)}>{t('Reload consent request')}</button>}
 </section>;
}

function OwnerPasswordConfirm({requestId}:{requestId:string}){
 const [password,setPassword]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[expires,setExpires]=useState('');const guard=useRef(false);
 async function submit(e:FormEvent){e.preventDefault();if(guard.current||!confirmed||!password)return;guard.current=true;setBusy(true);setError('');setExpires('');const session=sessionBoundary.capture();
  try{const r=await fetch(`/api/backend/owner-password-confirm/${encodeURIComponent(requestId)}`,{method:'POST',body:JSON.stringify({currentPassword:password,confirm:true}),headers:{Accept:'application/json','Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:session.signal});const value=await r.json();
   if(!session.isCurrent())throw Error('Session changed. Sign in again.');
   if(!r.ok||value?.success!==true||value?.data?.requestId!==requestId||value.data.confirmed!==true||!Number.isFinite(Date.parse(value.data.expiresAt)))throw Error(typeof value?.message==='string'?value.message:'Password verification failed.');
   setExpires(value.data.expiresAt);
  }catch(cause){if(session.isCurrent())setError(cause instanceof Error?cause.message:'Password confirmation unavailable.');}finally{setPassword('');setBusy(false);guard.current=false;}
 }
 return <form onSubmit={submit} style={{display:'grid',gap:12,marginBlock:15}}><h3>Confirm ownership transfer with your password</h3>
  <p>Both owners have consented. Re-enter your own account password. A different authorized Super Admin must execute the transfer within 15 minutes. No email OTP is required.</p>
  <label>Current password<input required type="password" autoComplete="current-password" maxLength={72} disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/></label>
  <label className="platform-checkbox"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/><span>I reviewed the new owner and understand that my shop-owner access and sessions will be revoked after final execution.</span></label>
  <button type="submit" disabled={busy||!confirmed||!password}>{busy?'Verifying…':'Confirm password'}</button>
  {expires&&<p role="status">Password verified. Ask an independent authorized Super Admin to finalize before {new Date(expires).toLocaleString('en-BD',{timeZone:'Asia/Dhaka'})}. Your ownership is unchanged until then.</p>}
  {error&&<p role="alert">{error}</p>}
 </form>;
}
