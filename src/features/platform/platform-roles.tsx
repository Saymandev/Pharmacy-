'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ActionMenu} from '@/components/ui/action-menu';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';

export type PlatformRole={id:string;name:string;capabilities:string[];revision:number;retiredAt:string|null};
export type RoleTarget={id:string;updatedAt?:string;platformRoleId?:string};

export async function listPlatformRoles():Promise<PlatformRole[]>{
 return roleRequest();
}
async function roleRequest<T>(mutation?:{key:string;body:object}):Promise<T>{
 const response=await fetch('/api/backend/platform/roles',{
  method:mutation?'POST':'GET',cache:'no-store',signal:sessionBoundary.capture().signal,
  headers:mutation?{'Content-Type':'application/json','Idempotency-Key':mutation.key}:undefined,
  body:mutation?JSON.stringify(mutation.body):undefined,
 });
 const result=await response.json();
 if(!response.ok||!result.success)throw new Error(result.message??'Platform roles unavailable.');
 return result.data;
}

type Editor={action:'create'}|{action:'edit'|'retire';role:PlatformRole};

export function PlatformRoles({capabilities,writesEnabled,target,onCloseTarget,onChange}:{
 capabilities:string[];writesEnabled:boolean;target:RoleTarget|null;onCloseTarget:()=>void;onChange:()=>void;
}){
 const {t}=useLanguage();
 const [rows,setRows]=useState<PlatformRole[]|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [editor,setEditor]=useState<Editor|null>(null);
 const [roleId,setRoleId]=useState('');
 const [name,setName]=useState('');
 const [grants,setGrants]=useState<string[]>([]);
 const [reason,setReason]=useState('');
 const [reload,setReload]=useState(0);
 const key=useRef('');
 const guard=useRef(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const open=!!editor||!!target;

 useEffect(()=>{
  let active=true;
  void listPlatformRoles().then(entries=>{if(active)setRows(entries);})
   .catch(cause=>{if(active)setError(cause.message);});
  return()=>{active=false;};
 },[reload]);

 useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close();},[open]);

 function close(){
  setEditor(null);onCloseTarget();setRoleId('');setName('');setGrants([]);setReason('');setError('');key.current='';
 }

 function openEditor(value:Editor){
  setEditor(value);setError('');setReason('');
  setName('role' in value?value.role.name:'');
  setGrants('role' in value?value.role.capabilities:[]);
  key.current='';
 }

 const options=rows?.filter(row=>!row.retiredAt&&row.capabilities.every(capability=>capabilities.includes(capability)))??[];
 const selectedRole=options.find(role=>role.id===roleId);
 const removal=roleId==='remove';
 const invalid=target?!target.updatedAt||(!removal&&!selectedRole):
  editor?.action!=='retire'&&(!name.trim()||!grants.length);
 const title=target?'Assign platform role':editor?.action==='retire'?'Retire platform role':
  editor?.action==='edit'?'Edit platform role':'Create platform role';

 async function save(event:FormEvent){
  event.preventDefault();
  if(guard.current||!writesEnabled||invalid)return;
  const why=reason.trim();
  if(why.length<5)return;
  guard.current=true;setBusy(true);setError('');
  key.current ||= crypto.randomUUID();
  const body=target?(removal?{action:'remove'}:{action:'assign',roleId:selectedRole?.id,revision:selectedRole?.revision}):
   editor?.action==='create'?{action:'create',roleId:key.current,name:name.trim(),capabilities:grants}:
   editor?.action==='edit'?{action:'edit',roleId:editor.role.id,revision:editor.role.revision,name:name.trim(),capabilities:grants}:
   editor?.action==='retire'?{action:'retire',roleId:editor.role.id,revision:editor.role.revision}:null;
  try{
   if(!body)return;
   await roleRequest({key:key.current,body:{...body,reason:why,...(target?{operatorId:target.id,expectedUpdatedAt:target.updatedAt}:{})}});
   close();setReload(value=>value+1);onChange();
  }catch(cause){setError(cause instanceof Error?cause.message:'Platform roles unavailable.');}
  finally{guard.current=false;setBusy(false);}
 }

 return <section className="platform-access-card" aria-label={t('Platform roles')}>
  <header className="platform-section-heading"><h3>{t('Platform roles')}</h3>
   {writesEnabled&&<button type="button" className="shops-primary-action" onClick={()=>openEditor({action:'create'})}>{t('Create platform role')}</button>}
  </header>
  {error&&!open&&<p role="alert">{t(error)} <button type="button" onClick={()=>{setError('');setReload(value=>value+1);}}>{t('Retry')}</button></p>}
  {rows===null&&!error?<p role="status">{t('Loading platform roles…')}</p>:rows?.length===0?<p>{t('No platform roles yet.')}</p>:null}
  {rows&&rows.length>0&&<ul>{rows.map(role=><li key={role.id}>
   <strong>{role.name}</strong><span>{t(role.retiredAt?'Retired':'Active')}</span>
   <details><summary>{t('Permissions')} ({role.capabilities.length})</summary>
    <ul>{role.capabilities.map(capability=><li key={capability}><code>{capability}</code></li>)}</ul>
   </details>
   {writesEnabled&&options.includes(role)&&<ActionMenu label={t('Actions')} items={[
    {label:'Edit platform role',onSelect:()=>openEditor({action:'edit',role})},
    {label:'Retire platform role',danger:true,onSelect:()=>openEditor({action:'retire',role})},
   ]}/>}
  </li>)}</ul>}
  <dialog ref={dialog} className="platform-confirm" aria-labelledby="platform-role-title" onCancel={event=>{event.preventDefault();if(!busy)close();}}>
   <form onSubmit={save}>
    <h3 id="platform-role-title">{t(title)}</h3>
    {error&&open&&<p role="alert">{t(error)}</p>}
    <fieldset disabled={busy}>
     {target?<><p><code>{target.id}</code></p>
      <label>{t('Platform role')}<select aria-label={t('Platform role')} required value={roleId} onChange={event=>{setRoleId(event.target.value);key.current='';}}>
       <option value="">{t('Select a role')}</option>
       {options.map(role=><option value={role.id} key={role.id}>{role.name}</option>)}
       {target.platformRoleId&&<option value="remove">{t('Remove role and permissions')}</option>}
      </select></label>
      <p>{t('This replaces the operator’s current permissions.')}</p>
      {selectedRole&&<ul>{selectedRole.capabilities.map(capability=><li key={capability}><code>{capability}</code></li>)}</ul>}</>
     :editor?.action==='retire'?<p>{t('Retiring removes assigned permissions and invalidates pending invitations.')}</p>
     :<><label>{t('Role name')}<input required maxLength={100} value={name} onChange={event=>{setName(event.target.value);key.current='';}}/></label>
      <fieldset className="platform-operator-capabilities"><legend>{t('Permissions')}</legend>
       {capabilities.filter(capability=>capability!=='platform:operators:manage').map(capability=>
        <label className="platform-checkbox" key={capability}><input type="checkbox" checked={grants.includes(capability)} onChange={event=>{
         setGrants(values=>event.target.checked?[...values,capability]:values.filter(value=>value!==capability));key.current='';
        }}/><code>{capability}</code></label>)}
      </fieldset></>}
     <label>{t('Reason')}<input required minLength={5} maxLength={1000} value={reason} onChange={event=>{setReason(event.target.value);key.current='';}}/></label>
    </fieldset>
    <footer><button type="button" disabled={busy} onClick={close}>{t('Cancel')}</button>
     <button type="submit" disabled={busy||!writesEnabled||invalid||reason.trim().length<5}>{t('Confirm')}</button></footer>
   </form>
  </dialog>
 </section>;
}
