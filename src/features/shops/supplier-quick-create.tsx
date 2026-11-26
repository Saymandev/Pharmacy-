"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {X} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {type ShopContext} from './shop-contract';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import {validSupplier} from './supplier-manager';

type SupplierDraft={name:string;nameBangla:string;phone:string;email:string;address:string};
type SupplierBody={name:string;nameBangla:string|null;phone:string;email:string|null;address:string};
const initial:SupplierDraft={name:'',nameBangla:'',phone:'',email:'',address:''};

export function SupplierQuickCreate({context,onClose,onCreated}:{context:ShopContext;onClose:()=>void;onCreated:(supplier:{id:string;name:string})=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null),client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),active=useRef(false),submitting=useRef(false),attempt=useRef<{body:SupplierBody;key:string}|null>(null);
 const [draft,setDraft]=useState<SupplierDraft>(initial),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const allowed=context.permissions.includes('supplier:create');
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
 useEffect(()=>{const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);client.current=transport;active.current=true;return()=>{active.current=false;transport.dispose();};},[context]);
 function close(){if(!submitting.current&&!uncertain)onClose();}
 async function save(event:FormEvent){event.preventDefault();if(!allowed||!client.current||submitting.current)return;
  if(!attempt.current)attempt.current={body:{name:draft.name.trim(),nameBangla:draft.nameBangla.trim()||null,phone:draft.phone.trim(),email:draft.email.trim()||null,address:draft.address.trim()},key:crypto.randomUUID()};
  submitting.current=true;setSaving(true);setError('');
  try{const result=await client.current.saveSupplier(null,attempt.current.body,attempt.current.key);if(!active.current)return;if(!validSupplier(result,context.tenant.id))throw new Error('Supplier save status could not be verified.');setUncertain(false);onCreated({id:result.id,name:result.name});}
  catch(cause){if(!active.current)return;const unknown=!(cause instanceof WorkspaceError)||cause.status>=500;setUncertain(unknown);if(!unknown)attempt.current=null;setError(unknown?t('Supplier create status is unknown. Retry the same details.'):t(cause instanceof Error?cause.message:'Supplier could not be saved.'));}
  finally{submitting.current=false;if(active.current)setSaving(false);}
 }
 return <dialog ref={dialog} className="workspace-branch-dialog tenant-supplier-quick-dialog" aria-labelledby="quick-supplier-title" onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target!==event.currentTarget)return;const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close();}}>
  <header><div><h2 id="quick-supplier-title">{t('Add supplier')}</h2><p>{t('Create a supplier without leaving this purchase.')}</p></div><button type="button" aria-label={t('Close supplier form')} disabled={saving||uncertain} onClick={close}><X size={18}/></button></header>
  {error&&<div role="alert" className="shop-access-error">{error}</div>}
  <form onSubmit={save}><div className="tenant-supplier-quick-fields">
   {(['name','phone','address','nameBangla','email']as const).map(key=><label key={key}><span>{t({name:'Supplier name',phone:'Phone',address:'Address',nameBangla:'Bangla name',email:'Email'}[key])}{['name','phone','address'].includes(key)?' *':''}</span><input autoFocus={key==='name'} required={['name','phone','address'].includes(key)} type={key==='email'?'email':'text'} maxLength={{name:200,phone:30,address:500,nameBangla:300,email:254}[key]} disabled={saving||uncertain} value={draft[key]} onChange={event=>setDraft(value=>({...value,[key]:event.target.value}))}/></label>)}
  </div><p className="tenant-supplier-quick-note">{t('The new supplier will be selected automatically for this purchase.')}</p><footer><button type="button" disabled={saving||uncertain} onClick={close}>{t('Cancel')}</button><button type="submit" disabled={!allowed||saving}>{t(saving?'Saving…':uncertain?'Retry same save':'Save supplier')}</button></footer></form>
 </dialog>;
}
