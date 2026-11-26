"use client";

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import {validMediaFiles} from './media-policy';
import {validShopProfile,type ShopProfileData} from './shop-profile-policy';

type Upload={file:File;key:string;id?:string};

export function ShopProfile({tenantId,canEdit,canUpload,onSaved}:{tenantId:string;canEdit:boolean;canUpload:boolean;onSaved:(name:string)=>void}){
 const {t}=useLanguage();
 const client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),guard=useRef(false);
 const upload=useRef<Upload|null>(null);
 const attempt=useRef<{body:ShopProfileData;key:string}|null>(null);
 const [profile,setProfile]=useState<ShopProfileData|null>(null),[file,setFile]=useState<File|null>(null);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[databaseHint,setDatabaseHint]=useState(false);
 const [reload,setReload]=useState(0);
 const [fileVersion,setFileVersion]=useState(0);
 useEffect(()=>{
  const current=createWorkspaceClient(tenantId,sessionBoundary.capture().signal);
  client.current=current;
  queueMicrotask(async()=>{
   if(client.current!==current)return;
   setLoading(true);setError('');setDatabaseHint(false);
   try{
    const value=await current.shopProfile();
    if(client.current!==current)return;
    if(!validShopProfile(value))throw new Error('Shop profile could not be verified.');
    setProfile(value);
   }catch(cause){if(client.current===current){setError(cause instanceof Error?cause.message:'Shop profile could not be loaded.');setDatabaseHint(cause instanceof WorkspaceError&&cause.status===503&&cause.message==='Database operation could not be completed');}}
   finally{if(client.current===current)setLoading(false);}
  });
  return()=>{client.current=null;current.dispose();};
 },[tenantId,reload]);
 function clearFile(){upload.current=null;setFile(null);setFileVersion(value=>value+1);}
 async function save(event?:FormEvent){
  event?.preventDefault();
  const current=client.current;
  if(!current||guard.current||!profile||!canEdit)return;
  if(!attempt.current){const data={...profile,name:profile.name.trim(),address:profile.address.trim(),phone:profile.phone.trim()};if(!validShopProfile(data)){setError('Check the shop profile fields.');return;}}
  guard.current=true;setSaving(true);setError('');setNotice('');setDatabaseHint(false);
  try{
   if(!attempt.current){
    const data={...profile,name:profile.name.trim(),address:profile.address.trim(),phone:profile.phone.trim()};
    const selected=upload.current;
    if(selected&&!canUpload)throw new Error('Logo upload permission is required.');
    if(selected&&!selected.id){
     const result=await current.mediaUpload(null,[selected.file],selected.key);
     const row=Array.isArray(result)&&result.length===1?result[0]:null;
     if(!row||row.tenantId!==tenantId||row.branchId!==null||row.purpose!=='branding'||row.type!=='image'||row.state!=='READY'||typeof row.id!=='string'||!(/^[0-9a-f-]{36}$/i.test(row.id)))throw new Error('Logo upload could not be verified.');
     selected.id=row.id;
    }
    if(client.current!==current)return;
    if(selected?.id)data.logoMediaId=selected.id;
    attempt.current={body:data,key:crypto.randomUUID()};
   }
   const pending=attempt.current;
   const saved=await current.saveShopProfile(pending.body,pending.key);
   if(client.current!==current)return;
   if(!validShopProfile(saved)||saved.revision<=pending.body.revision||saved.name!==pending.body.name||saved.address!==pending.body.address||saved.phone!==pending.body.phone||saved.logoMediaId!==pending.body.logoMediaId)throw new Error('Shop profile save could not be verified.');
   attempt.current=null;setUncertain(false);setProfile(saved);clearFile();onSaved(saved.name);setNotice('Shop profile saved.');
  }catch(cause){if(client.current===current){
   const definitive=cause instanceof WorkspaceError&&cause.status>=400&&cause.status<500&&cause.status!==408;
   if(definitive){attempt.current=null;setUncertain(false);}else if(attempt.current)setUncertain(true);
   setError(cause instanceof Error?cause.message:'Shop profile could not be saved.');setDatabaseHint(cause instanceof WorkspaceError&&cause.status===503&&cause.message==='Database operation could not be completed');
  }}
  finally{guard.current=false;if(client.current===current)setSaving(false);}
 }
 return <section className="tenant-settings-panel tenant-shop-profile" aria-label={t('Shop profile')}>
  <h3>{t('Shop profile')}</h3>
  {error&&<p role="alert">{t(error)}</p>}{databaseHint&&<p role="status">{t('The shop profile database rollout may be incomplete. Ask the platform administrator to verify it; no save has been confirmed.')}</p>}{notice&&<p role="status">{t(notice)}</p>}
  {loading?<p>{t('Loading…')}</p>:profile&&<form onSubmit={save}>
   <fieldset disabled={!canEdit||saving||uncertain}>
    <label>{t('Shop name')}<input required maxLength={150} value={profile.name} onChange={e=>setProfile({...profile,name:e.target.value})}/></label>
    <label>{t('Phone')}<input type="tel" maxLength={40} value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></label>
    <label>{t('Address')}<textarea maxLength={500} value={profile.address} onChange={e=>setProfile({...profile,address:e.target.value})}/></label>
    {canUpload&&<label>{t('Upload shop logo')}<input key={fileVersion} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event=>{
      const selected=event.target.files?.[0];
      if(!selected){clearFile();return;}
      if(!validMediaFiles([selected])||!selected.type.startsWith('image/')){clearFile();setError('Choose a PNG, JPEG, WEBP or GIF image up to 5 MB.');return;}
      upload.current={file:selected,key:crypto.randomUUID()};setFile(selected);setError('');
    }}/></label>}
    {file&&<p>{file.name}</p>}
    {(file||profile.logoMediaId)&&<button type="button" onClick={()=>{clearFile();setProfile({...profile,logoMediaId:null});}}>{t('Remove logo')}</button>}
   </fieldset>
   {canEdit&&<button className="tenant-profile-save" disabled={saving||uncertain} type="submit">{t(saving?'Saving…':'Save shop profile')}</button>}
   {uncertain&&<div role="status"><p>{t('The save result is unknown. Keep the details unchanged and retry the same request.')}</p><button type="button" disabled={saving} onClick={()=>void save()}>{t(saving?'Saving…':'Retry same request')}</button></div>}
  </form>}
  {error&&!saving&&!uncertain&&<button type="button" onClick={()=>setReload(value=>value+1)}>{t('Reload shop profile')}</button>}
 </section>;
}
