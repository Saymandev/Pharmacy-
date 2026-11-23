'use client';

import {useEffect,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {useAuth} from '@/components/providers/auth-provider';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {OwnerTransferRegistration} from '../shops/owner-transfer-registration';
import './platform.css';
import './owner-invitations.css';
import '../shops/owner-self-service.css';

type Invitation={id:string;capabilities:string[];accepted:boolean};

async function review(id:string,confirm:boolean):Promise<Invitation>{
 const result=await fetch('/api/backend/operator-invitation/'+id,{method:'POST',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm}),cache:'no-store',
  signal:sessionBoundary.capture().signal});
 const body=await result.json();
 if(!result.ok||!body.success||body.data?.id!==id)throw new Error(body.message??'Invitation unavailable.');
 return body.data;
}

export function OperatorInvitationPage({id}:{id:string}){
 const {user,status,login}=useAuth();
 const {t}=useLanguage();
 const [registration,setRegistration]=useState(false);
 const [identity,setIdentity]=useState('');
 const [password,setPassword]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [result,setResult]=useState<{userId:string;data:Invitation}|null>(null);
 const invitation=result?.userId===user?.id?result?.data:null;
 useEffect(()=>{
  if(!user)return;
  let active=true;
  void review(id,false).then(data=>{if(active)setResult({userId:user.id,data});})
   .catch(cause=>{if(active)setError(cause.message);});
  return()=>{active=false;};
 },[id,user]);
 async function signIn(event:FormEvent){
  event.preventDefault();
  setBusy(true);setError('');
  try{await login(identity.trim(),password);}
  catch{setError('Sign-in failed. Check your account details.');}
  finally{setBusy(false);setPassword('');}
 }
 async function accept(){
  if(!user||busy)return;
  setBusy(true);setError('');
  try{setResult({userId:user.id,data:await review(id,true)});}
  catch(cause){setError(cause instanceof Error?cause.message:'Invitation unavailable.');}
  finally{setBusy(false);}
 }
 return <main className="platform-panel owner-transfer-page">
  <header className="platform-top"><h1>{t('Platform invitation')}</h1></header>
  <section className="owner-consent">
   {error&&<p role="alert">{t(error)}</p>}
   {status==='checking'?<p role="status">{t('Checking your session…')}</p>:!user
    ?registration?<OwnerTransferRegistration scope={{requestId:id}} onSignIn={()=>setRegistration(false)}/>
     :<form onSubmit={signIn}><h2>{t('Sign in to review your invitation')}</h2><fieldset disabled={busy}>
      <label>{t('Username or email')}<input required autoComplete="username" value={identity} onChange={event=>setIdentity(event.target.value)}/></label>
      <label>{t('Password')}<input required autoComplete="current-password" type="password" value={password} onChange={event=>setPassword(event.target.value)}/></label>
      <button type="submit">{t('Sign in')}</button></fieldset>
      <button type="button" disabled={busy} onClick={()=>{setError('');setPassword('');setRegistration(true);}}>{t('Create your account')}</button>
     </form>
    :invitation?<><h2>{t(invitation.accepted?'Invitation accepted':'Review platform access')}</h2>
      <ul>{invitation.capabilities.map(capability=><li key={capability}><code>{capability}</code></li>)}</ul>
      {invitation.accepted?<Link href="/platform">{t('Open platform console')}</Link>
       :<button type="button" className="transfer-primary" disabled={busy} onClick={()=>void accept()}>{t('Accept invitation')}</button>}
     </>:!error?<p role="status">{t('Loading invitation…')}</p>:null}
  </section>
 </main>;
}
