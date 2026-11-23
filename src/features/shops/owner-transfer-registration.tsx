'use client';

import {useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';

type InvitationScope={tenantId:string;requestId:string}|{token:string}|{requestId:string};
export function OwnerTransferRegistration({scope,onSignIn}:{scope:InvitationScope;onSignIn:()=>void}){
 const initial='token' in scope;
 const operator=!initial&&!('tenantId' in scope);
 const {t}=useLanguage();
 const [email,setEmail]=useState('');
 const [code,setCode]=useState('');
 const [fullName,setFullName]=useState('');
 const [username,setUsername]=useState('');
 const [password,setPassword]=useState('');
 const [phase,setPhase]=useState<'email'|'code'|'done'>('email');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const attempt=useRef<{email:string;id:string}|null>(null);
 const inFlight=useRef(false);

 async function submit(event:FormEvent){
  event.preventDefault();
  if(inFlight.current||phase==='done')return;
  inFlight.current=true;
  setBusy(true);
  setError('');
  const address=email.trim().toLowerCase();
  if(attempt.current?.email!==address)attempt.current={email:address,id:crypto.randomUUID()};
  const base={...scope,email:address,challengeId:attempt.current.id};
  try{
   const result=await fetch('/api/backend/owner-registration/'+(initial?'initial-':operator?'operator-':'')+(phase==='email'?'start':'complete'),{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
    body:JSON.stringify(phase==='email'?base:{...base,code,fullName,username,password}),
   });
   const body=await result.json();
   if(!result.ok||!body.success)throw new Error(body.message??'Registration unavailable.');
   if(phase==='email'&&body.data?.status==='CODE_SENT')setPhase('code');
   else if(phase==='code'&&body.data?.requiresSignIn===true){setPassword('');setCode('');setPhase('done');}
   else throw new Error('Registration unavailable.');
  }catch(cause){setError(cause instanceof Error?cause.message:'Registration unavailable.');}
  finally{inFlight.current=false;setBusy(false);}
 }

 return <form onSubmit={submit}>
  <h2>{t('Create your account')}</h2>
  {error&&<p role="alert">{t(error)}</p>}
  {phase==='done'?<p role="status">{t((initial||operator)?'Account created. Sign in to accept your invitation.':'Account created. Sign in to accept the transfer.')}</p>:<fieldset disabled={busy}>
   <label>{t('Invited email')}<input type="email" autoComplete="email" required maxLength={254}
    readOnly={phase==='code'} value={email} onChange={event=>setEmail(event.target.value)}/></label>
   {phase==='code'&&<>
    <p role="status">{t('Verification code sent to your email.')}</p>
    <label>{t('Verification code')}<input autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}"
     maxLength={6} value={code} onChange={event=>setCode(event.target.value)}/></label>
    <label>{t('Full name')}<input autoComplete="name" required maxLength={100} value={fullName} onChange={event=>setFullName(event.target.value)}/></label>
    <label>{t('Username')}<input autoComplete="username" required minLength={3} maxLength={40}
     value={username} onChange={event=>setUsername(event.target.value)}/></label>
    <label>{t('Password')}<input type="password" autoComplete="new-password" required minLength={12}
     maxLength={72} value={password} onChange={event=>setPassword(event.target.value)}/></label>
   </>}
   <button type="submit">{t(phase==='email'?'Send verification code':'Create account')}</button>
  </fieldset>}
  {phase==='code'&&<button type="button" disabled={busy} onClick={()=>{
   attempt.current=null;setCode('');setError('');setPhase('email');
  }}>{t('Request a new code')}</button>}
  <button type="button" disabled={busy} onClick={onSignIn}>{t('Back to sign in')}</button>
 </form>;
}
