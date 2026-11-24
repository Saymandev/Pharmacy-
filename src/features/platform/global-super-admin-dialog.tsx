'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';

export type AdminTarget={id:string;updatedAt:string;isGlobalAdmin?:boolean};

export function GlobalSuperAdminDialog({target,onClose,onSaved}:{
 target:AdminTarget;onClose:()=>void;onSaved:()=>void;
}){
 const {t}=useLanguage();
 const [reason,setReason]=useState('');
 const [password,setPassword]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const inFlight=useRef(false);
 const appoint=target.isGlobalAdmin!==true;
 useEffect(()=>{
  const node=dialog.current;
  node?.showModal();
  return()=>node?.close();
 },[]);

 async function submit(event:FormEvent){
  event.preventDefault();
  if(inFlight.current||!confirmed||!password||reason.trim().length<5)return;
  inFlight.current=true;setBusy(true);setError('');
  const body={appoint,expectedUpdatedAt:target.updatedAt,reason:reason.trim(),currentPassword:password};
  setPassword('');
  try{
   const response=await fetch('/api/backend/global-admin/'+encodeURIComponent(target.id),{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',
    signal:sessionBoundary.capture().signal,
   });
   const result=await response.json();
   if(response.status===401)throw new Error('Check your current password or sign in again.');
   if(response.status===409)throw new Error('Administrator record changed. Recheck access.');
   if(!response.ok||result.data?.operatorId!==target.id||result.data?.isGlobalAdmin!==appoint){
    throw new Error(result.message??'Administrator change could not be confirmed. Recheck access.');
   }
   onSaved();
  }catch(cause){setError(cause instanceof Error?cause.message:'Administrator change could not be confirmed. Recheck access.');}
  finally{setBusy(false);inFlight.current=false;}
 }

 return <dialog ref={dialog} className="platform-confirm" aria-labelledby="global-admin-dialog-title"
  onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
  <form onSubmit={submit}>
   <h3 id="global-admin-dialog-title">{t(appoint?'Appoint Global Super Admin':'Remove Global Super Admin access')}</h3>
   <p><code>{target.id}</code></p>
   <p>{t(appoint?'This grants all platform permissions.':'This restores the operator’s previous permissions.')}</p>
   {error&&<p role="alert">{t(error)}</p>}
   <fieldset disabled={busy}>
    <label>{t('Reason')}<input required minLength={5} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
    <label>{t('Current password')}<input type="password" required maxLength={72} autoComplete="current-password"
     value={password} onChange={event=>setPassword(event.target.value)}/></label>
    <label className="platform-checkbox"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>
     <span>{t('I confirm this administrator change.')}</span></label>
   </fieldset>
   <footer>
    <button type="button" disabled={busy} onClick={onClose}>{t('Cancel')}</button>
    <button type="submit" disabled={busy||!confirmed||!password||reason.trim().length<5}>{t('Confirm')}</button>
   </footer>
  </form>
 </dialog>;
}
