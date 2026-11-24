'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createCommercialClient} from './commercial-client';
import {PlatformError} from './platform-client';

type Shop={id:string;name:string};
type Preview={eligible:number;skipped:number;fingerprint:string;deliveryEnabled:boolean};

export function PlatformAnnouncementDialog({onClose,onQueued}:{onClose:()=>void;onQueued:(count:number)=>void}){
 const {t}=useLanguage();
 const dialog=useRef<HTMLDialogElement>(null);
 const request=useRef<ReturnType<typeof createCommercialClient>|null>(null);
 const saveKey=useRef('');
 const sending=useRef(false);
 const [audience,setAudience]=useState<'ALL'|'SELECTED'>('SELECTED');
 const [subject,setSubject]=useState('');
 const [message,setMessage]=useState('');
 const [query,setQuery]=useState('');
 const [results,setResults]=useState<Shop[]>([]);
 const [selected,setSelected]=useState<Shop[]>([]);
 const [preview,setPreview]=useState<Preview|null>(null);
 const [busy,setBusy]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [error,setError]=useState('');
 const [searched,setSearched]=useState(false);

 useEffect(()=>{
  const node=dialog.current;
  const transport=createCommercialClient(sessionBoundary.capture().signal);
  request.current=transport;
  node?.showModal();
  return()=>{transport.dispose();request.current=null;node?.close();};
 },[]);
 function edit(){
  setPreview(null);setError('');setUncertain(false);saveKey.current='';
 }
 async function search(){
  if(!request.current||busy)return;
  setError('');setBusy(true);
  try{
   const result=await request.current.request<{data:Shop[]}>('shops?'+new URLSearchParams({
    page:'1',limit:'20',status:'ACTIVE',search:query.trim(),
   }));
   if(!Array.isArray(result.data)||!result.data.every(shop=>typeof shop?.id==='string'&&typeof shop?.name==='string')){
    throw new Error('Could not load shops.');
   }
   setResults(result.data);setSearched(true);
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not load shops.');}
  finally{setBusy(false);}
 }
 async function submit(event:FormEvent){
  event.preventDefault();
  if(!request.current||sending.current||busy)return;
  if(audience==='SELECTED'&&!selected.length){setError('Select at least one shop.');return;}
  sending.current=true;setBusy(true);setError('');
  const body={audience,shopIds:audience==='ALL'?[]:selected.map(shop=>shop.id),subject:subject.trim(),message:message.trim()};
  try{
   if(!preview){
    const result=await request.current.request<Preview>('operations/notifications/announcement-preview','POST',body,crypto.randomUUID());
    if(!Number.isInteger(result.eligible)||!Number.isInteger(result.skipped)||!(/^[a-f0-9]{64}$/).test(result.fingerprint)||typeof result.deliveryEnabled!=='boolean'){
     throw new Error('Recipient preview unavailable.');
    }
    setPreview(result);
    return;
   }
   if(!preview.eligible||!preview.deliveryEnabled)return;
   saveKey.current ||= crypto.randomUUID();
   const result=await request.current.request<{queued:number}>('operations/notifications/announcements','POST',
    {...body,fingerprint:preview.fingerprint},saveKey.current);
   if(!Number.isInteger(result.queued)||result.queued<1)throw new Error('Announcement result could not be confirmed.');
   onQueued(result.queued);
  }catch(cause){
   const unknown=!!preview&&(!(cause instanceof PlatformError)||cause.status>=500);
   setUncertain(unknown);
   setError(cause instanceof Error?cause.message:'Announcement result could not be confirmed.');
  }finally{sending.current=false;setBusy(false);}
 }

 return <dialog ref={dialog} className="platform-confirm" aria-labelledby="announcement-title"
  onCancel={event=>{event.preventDefault();if(!busy&&!uncertain)onClose();}}>
  <form onSubmit={submit}>
   <h3 id="announcement-title">{t('Send announcement')}</h3>
   <p>{t('Email the administrative contacts of active shops.')}</p>
   {error&&<p role="alert">{t(error)}</p>}
   {!preview&&<fieldset disabled={busy}>
    <label>{t('Recipients')}<select aria-label={t('Recipients')} value={audience} onChange={event=>setAudience(event.target.value as typeof audience)}>
     <option value="SELECTED">{t('Selected shops')}</option><option value="ALL">{t('All active shops')}</option>
    </select></label>
    {audience==='SELECTED'&&<>
     <label>{t('Find shops')}<input value={query} maxLength={200} onChange={event=>setQuery(event.target.value)}/></label>
     <button type="button" onClick={()=>void search()}>{t('Search')}</button>
     {searched&&results.length===0&&<p role="status">{t('No matching shops.')}</p>}
     {results.map(shop=><label className="platform-checkbox" key={shop.id}>
      <input type="checkbox" checked={selected.some(item=>item.id===shop.id)} onChange={event=>{
       setSelected(current=>event.target.checked?[...current,shop]:current.filter(item=>item.id!==shop.id));
      }}/>{shop.name}
     </label>)}
     {selected.length>0&&<p>{t('Selected shops')} ({selected.length}) · {selected.map(shop=>shop.name).join(', ')}</p>}
    </>}
    <label>{t('Subject')}<input required maxLength={150} value={subject} onChange={event=>setSubject(event.target.value)}/></label>
    <label>{t('Message')}<textarea required maxLength={4000} rows={5} value={message} onChange={event=>setMessage(event.target.value)}/></label>
   </fieldset>}
   {preview&&<section aria-label={t('Recipient preview')} className="platform-announcement-preview">
    <strong>{subject}</strong>
    <p className="announcement-message-preview">{message}</p>
    <p>{t('Eligible shops')}: <strong>{preview.eligible}</strong> · {t('Skipped shops')}: <strong>{preview.skipped}</strong></p>
    {!preview.deliveryEnabled&&<p>{t('Automatic email delivery is off. Enable it before sending announcements.')}</p>}
   </section>}
   <footer>
    <button type="button" disabled={busy||uncertain} onClick={onClose}>{t('Cancel')}</button>
    {preview&&<button type="button" disabled={busy||uncertain} onClick={edit}>{t('Edit announcement')}</button>}
    <button type="submit" disabled={busy||!!preview&&(!preview.eligible||!preview.deliveryEnabled)}>
     {t(uncertain?'Retry same request':preview?'Queue announcement':'Preview recipients')}
    </button>
   </footer>
  </form>
 </dialog>;
}
