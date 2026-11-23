'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {listPlatformRoles,type PlatformRole} from './platform-roles';
import {ActionMenu} from '@/components/ui/action-menu';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';

type Entry={id:string;recipientEmail:string;expiresAt:string;revokedAt:string|null;acceptedAt:string|null};
type Issue={id:string;email:string;reason:string}&({capabilities:string[]}|{roleId:string;roleRevision:number});

async function command<T>(path='',body?:object,id?:string):Promise<T>{
 const response=await fetch('/api/backend/platform/operator-invitations'+path,{
  method:body?'POST':'GET',cache:'no-store',signal:sessionBoundary.capture().signal,
  headers:body?{'Content-Type':'application/json','Idempotency-Key':id!}:undefined,
  body:body?JSON.stringify(body):undefined,
 });
 const result=await response.json();
 if(!response.ok||!result.success)throw new Error(result.message??'Platform invitation unavailable.');
 return result.data;
}

export function OperatorInvitations({capabilities,writesEnabled}:{capabilities:string[];writesEnabled:boolean}){
 const {t}=useLanguage();
 const [rows,setRows]=useState<Entry[]|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [open,setOpen]=useState(false);
 const [replaying,setReplaying]=useState(false);
 const [revoking,setRevoking]=useState<Entry|null>(null);
 const [email,setEmail]=useState('');
 const [reason,setReason]=useState('');
 const [grants,setGrants]=useState<string[]>([]);
 const [roles,setRoles]=useState<PlatformRole[]>([]);
 const [roleId,setRoleId]=useState('');
 const [link,setLink]=useState('');
 const [revision,setRevision]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null);
 const attempt=useRef<Issue|null>(null);
 const pending=useRef(false);
 useEffect(()=>{
  let active=true;
  void command<Entry[]>().then(entries=>{if(active)setRows(entries);})
   .catch(cause=>{if(active)setError(cause.message);});
  return()=>{active=false;};
 },[revision]);
 useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close();},[open]);
 const href=(id:string)=>new URL('/platform-invitation?id='+id,window.location.origin).href;
 const selectedRole=roles.find(role=>role.id===roleId);
 function create(){
  void listPlatformRoles().then(list=>setRoles(list.filter(role=>!role.retiredAt&&role.capabilities.every(capability=>capabilities.includes(capability)))))
   .catch(()=>setRoles([]));
  setRoleId('');setEmail('');setReason('');setGrants([]);setRevoking(null);setError('');setOpen(true);
 }
 async function submit(event:FormEvent){
  event.preventDefault();
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  try{
   if(revoking)await command('/'+revoking.id+'/revoke',{},revoking.id);
   else{
    attempt.current??={id:crypto.randomUUID(),email:email.trim(),reason:reason.trim(),...(selectedRole?{roleId:selectedRole.id,roleRevision:selectedRole.revision}:{capabilities:grants})};
    const entry=await command<Entry>('',attempt.current,attempt.current.id);
    if(entry.id!==attempt.current.id)throw new Error('Invitation response could not be verified.');
    attempt.current=null;setReplaying(false);
    setLink(href(entry.id));
   }
   setRevision(value=>value+1);setOpen(false);
  }catch(cause){setReplaying(!!attempt.current);setError(cause instanceof Error?cause.message:'Platform invitation unavailable.');}
  finally{pending.current=false;setBusy(false);}
 }
 return <section className="platform-access-card" aria-label={t('Platform invitations')}>
  <header className="platform-section-heading"><h3>{t('Platform invitations')}</h3>
   {writesEnabled&&<button className="platform-primary" type="button" onClick={create}>{t('Invite platform user')}</button>}
  </header>
  {!open&&error&&<p role="alert">{t(error)} <button onClick={()=>{setError('');setRevision(value=>value+1);}}>{t('Retry')}</button></p>}
  {link&&<div className="platform-invitation-link"><label>{t('Platform invitation link')}<input value={link} readOnly/></label>
   <p>{t('Delivery pending. Share this link with the invited user.')}</p></div>}
  {rows===null&&!error?<p role="status">{t('Loading invitations…')}</p>:rows?.length===0?<p>{t('No platform invitations yet.')}</p>:null}
  {rows&&rows.length>0&&<ul>{rows.map(row=>{
   const finished=Boolean(row.revokedAt||row.acceptedAt);
   return <li key={row.id}><div><strong>{row.recipientEmail}</strong><p>{t(row.acceptedAt?'Accepted':row.revokedAt?'Revoked':'Pending or expired')} · <time>{new Date(row.expiresAt.endsWith('Z')?row.expiresAt:row.expiresAt+'Z').toLocaleString()}</time></p></div>
    {!finished&&<ActionMenu label={t('Actions')} items={[
     {label:'Show invitation link',onSelect:()=>setLink(href(row.id))},
     ...(writesEnabled?[{label:'Revoke invitation',danger:true,onSelect:()=>{setRevoking(row);setError('');setOpen(true);}}]:[]),
    ]}/>}</li>;
  })}</ul>}
  <dialog aria-labelledby="operator-invite-dialog-title" className="platform-confirm" ref={dialog} onCancel={event=>{event.preventDefault();if(!busy&&!attempt.current)setOpen(false);}}>
   <form onSubmit={submit}>
    <h3 id="operator-invite-dialog-title">{t(revoking?'Revoke invitation':'Invite platform user')}</h3>
    {error&&open&&<p role="alert">{t(error)}</p>}
    {revoking?<p>{revoking.recipientEmail}</p>:<fieldset disabled={busy||replaying}>
     <label>{t('Recipient email')}<input required type="email" maxLength={254} value={email} onChange={event=>setEmail(event.target.value)}/></label>
     <label>{t('Reason')}<input required minLength={5} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
     {roles.length>0&&<label>{t('Platform role')}<select aria-label={t('Platform role')} value={roleId} onChange={event=>setRoleId(event.target.value)}>
      <option value="">{t('Choose individual permissions')}</option>
      {roles.map(role=><option value={role.id} key={role.id}>{role.name}</option>)}
     </select></label>}
     {selectedRole?<ul>{selectedRole.capabilities.map(capability=><li key={capability}><code>{capability}</code></li>)}</ul>:<fieldset><legend>{t('Platform permissions')}</legend>{capabilities.filter(capability=>capability!=='platform:operators:manage').map(capability=>
      <label className="platform-checkbox" key={capability}><input type="checkbox" checked={grants.includes(capability)}
       onChange={event=>setGrants(values=>event.target.checked?[...values,capability]:values.filter(value=>value!==capability))}/><code>{capability}</code></label>)}</fieldset>}
    </fieldset>}
    <footer><button type="button" disabled={busy} onClick={()=>{attempt.current=null;setReplaying(false);setOpen(false);}}>{t('Cancel')}</button>
     <button type="submit" disabled={busy||!writesEnabled||(!revoking&&!selectedRole&&!grants.length)}>
      {t(revoking?'Confirm':replaying?'Retry same request':'Create invitation link')}
     </button></footer>
   </form>
  </dialog>
 </section>;
}
