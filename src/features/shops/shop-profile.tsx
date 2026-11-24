"use client";

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createWorkspaceClient} from './workspace-client';
import {validMediaFiles} from './media-policy';
import {validShopProfile,type ShopProfileData} from './shop-profile-policy';

type Upload={file:File;key:string;id?:string};

export function ShopProfile({tenantId,canEdit,canUpload,onSaved}:{tenantId:string;canEdit:boolean;canUpload:boolean;onSaved:(name:string)=>void}){
 const {t}=useLanguage();
 const client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),guard=useRef(false);
 const upload=useRef<Upload|null>(null);
 const [profile,setProfile]=useState<ShopProfileData|null>(null),[file,setFile]=useState<File|null>(null);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [reload,setReload]=useState(0);
 const [fileVersion,setFileVersion]=useState(0);
 useEffect(()=>{
  const current=createWorkspaceClient(tenantId,sessionBoundary.capture().signal);
  client.current=current;
  queueMicrotask(async()=>{
   if(client.current!==current)return;
   setLoading(true);setError('');
   try{
    const value=await current.shopProfile();
    if(client.current!==current)return;
    if(!validShopProfile(value))throw new Error('Shop profile could not be verified.');
    setProfile(value);
   }catch(cause){if(client.current===current)setError(cause instanceof Error?cause.message:'Shop profile could not be loaded.');}
   finally{if(client.current===current)setLoading(false);}
  });
  return()=>{client.current=null;current.dispose();};
 },[tenantId,reload]);
 function clearFile(){upload.current=null;setFile(null);setFileVersion(value=>value+1);}
 async function save(event:FormEvent){
  event.preventDefault();
  const current=client.current;
  if(!current||guard.current||!profile||!canEdit)return;
  const data={...profile,name:profile.name.trim(),address:profile.address.trim(),phone:profile.phone.trim()};
  if(!validShopProfile(data)){setError('Check the shop profile fields.');return;}
  guard.current=true;setSaving(true);setError('');setNotice('');
  try{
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
   const saved=await current.saveShopProfile(data);
   if(client.current!==current)return;
   if(!validShopProfile(saved)||saved.revision<=data.revision||saved.name!==data.name||saved.address!==data.address||saved.phone!==data.phone||saved.logoMediaId!==data.logoMediaId)throw new Error('Shop profile save could not be verified.');
   setProfile(saved);clearFile();onSaved(saved.name);setNotice('Shop profile saved.');
  }catch(cause){if(client.current===current)setError(cause instanceof Error?cause.message:'Shop profile could not be saved.');}
  finally{guard.current=false;if(client.current===current)setSaving(false);}
 }
 return <section className="tenant-settings-panel tenant-shop-profile" aria-label={t('Shop profile')}>
  <h3>{t('Shop profile')}</h3>
  {error&&<p role="alert">{t(error)}</p>}{notice&&<p role="status">{t(notice)}</p>}
  {loading?<p>{t('Loading…')}</p>:profile&&<form onSubmit={save}>
   <fieldset disabled={!canEdit||saving}>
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
   {canEdit&&<button className="tenant-profile-save" disabled={saving} type="submit">{t(saving?'Saving…':'Save shop profile')}</button>}
  </form>}
  {error&&!saving&&<button type="button" onClick={()=>setReload(value=>value+1)}>{t('Reload shop profile')}</button>}
 </section>;
}
