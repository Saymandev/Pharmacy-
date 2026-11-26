"use client";

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import {validShopTaxConfigs,validShopTaxSettings,type ShopTaxConfigs,type ShopTaxSettings} from './shop-tax-policy';

export function ShopTax({tenantId,canEdit}:{tenantId:string;canEdit:boolean}){
 const {t}=useLanguage(),client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),guard=useRef(false);
 const [saved,setSaved]=useState<ShopTaxSettings|null>(null),[form,setForm]=useState<ShopTaxConfigs|null>(null);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[reload,setReload]=useState(0);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{
  const transport=createWorkspaceClient(tenantId,sessionBoundary.capture().signal);client.current=transport;
  queueMicrotask(async()=>{setLoading(true);setError('');setNotice('');try{
   const value=await transport.shopTax();if(client.current!==transport)return;
   if(!validShopTaxSettings(value))throw new Error('Shop tax settings could not be verified.');
   setSaved(value);setForm(value.configs);setUncertain(false);
  }catch(cause){if(client.current===transport)setError(cause instanceof Error?cause.message:'Could not load shop tax settings.');}
  finally{if(client.current===transport)setLoading(false);}});
  return()=>{client.current=null;transport.dispose();};
 },[tenantId,reload]);
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const transport=client.current;if(guard.current||!transport||!saved||!form||!canEdit)return;
  const desired={...form,taxName:form.taxName.trim(),taxRegistrationNumber:form.taxRegistrationNumber.trim()};
  if(!validShopTaxConfigs(desired)||desired.isTaxInclusive){setError('Use a valid tax rate from 0 to 100%. Tax-inclusive pricing is not supported by the current POS.');return;}
  guard.current=true;setSaving(true);setError('');setNotice('');
  try{
   const result=await transport.saveShopTax({revision:saved.revision,configs:desired},crypto.randomUUID());
   if(!validShopTaxSettings(result)||result.revision<=saved.revision||JSON.stringify(result.configs)!==JSON.stringify(desired))throw new Error('Saved tax settings could not be verified.');
   setSaved(result);setForm(result.configs);setUncertain(false);setNotice('Tax settings saved. New POS sessions will use this default rate.');
  }catch(cause){
   if(client.current!==transport)return;
   // Generic settings PATCH has revision protection, not operation-key replay. Never blindly retry.
   // A lost response is reconciled by reading the revision and exact desired values.
   try{const actual=await transport.shopTax();if(client.current!==transport)return;
    if(validShopTaxSettings(actual)&&actual.revision>saved.revision&&JSON.stringify(actual.configs)===JSON.stringify(desired)){
     setSaved(actual);setForm(actual.configs);setUncertain(false);setNotice('Tax settings saved and verified after reconnect.');return;
    }
   }catch{/* Preserve the uncertain state until the current revision is available. */}
   const definite=cause instanceof WorkspaceError&&cause.status>=400&&cause.status<500&&cause.status!==408;
   setUncertain(!definite);setError(definite?'Tax settings were not saved. Reload before making another change.':'Tax save could not be verified. Reload and check the current revision before retrying.');
  }finally{guard.current=false;if(client.current===transport)setSaving(false);}
 }
 return <section className="tenant-settings-panel tenant-shop-tax" aria-label={t('Tax & VAT settings')}>
  <div className="tenant-tax-heading"><div><h3>{t('Tax & VAT settings')}</h3><p>{t('Default rate for new checkout sessions. Each receipt keeps the tax calculated at the time of sale.')}</p></div>{saved&&<span className="tenant-tax-revision">{t('Revision')} {saved.revision}</span>}</div>
  {error&&<p role="alert" className="tenant-tax-error">{t(error)}</p>}{notice&&<p role="status" className="tenant-tax-success">{t(notice)}</p>}
  {loading?<p>{t('Loading…')}</p>:form&&<form onSubmit={save}>
   <fieldset disabled={!canEdit||saving||uncertain}>
    <label>{t('Tax label')}<input required maxLength={50} value={form.taxName} onChange={event=>setForm({...form,taxName:event.target.value})} placeholder="VAT"/></label>
    <label>{t('Default VAT / tax rate (%)')}<input required type="number" min="0" max="100" step="0.01" inputMode="decimal" value={form.taxPercentage} onChange={event=>setForm({...form,taxPercentage:Number(event.target.value)})}/></label>
    <label className="tenant-tax-registration">{t('Tax registration number')}<input maxLength={100} value={form.taxRegistrationNumber} onChange={event=>setForm({...form,taxRegistrationNumber:event.target.value})} placeholder={t('Optional')}/></label>
    <label className="tenant-tax-inclusive"><input type="checkbox" checked={form.isTaxInclusive} disabled/>{t('Prices already include tax (inclusive)')}<small>{t('Inclusive pricing is not supported by current sale calculations. All current POS tax is added to the discounted subtotal.')}</small></label>
   </fieldset>
   {form.isTaxInclusive&&<div role="alert" className="tenant-tax-error">{t('This shop is configured as tax inclusive, but POS calculates tax exclusive. Disable inclusive tax before selling.')} {canEdit&&<button type="button" disabled={saving||uncertain} onClick={()=>setForm({...form,isTaxInclusive:false})}>{t('Switch to tax exclusive')}</button>}</div>}
   {canEdit&&<button type="submit" className="tenant-profile-save" disabled={saving||uncertain||(!saved||JSON.stringify(saved.configs)===JSON.stringify(form))}>{t(saving?'Saving…':'Save tax settings')}</button>}
  </form>}
  {!loading&&(!form||error||uncertain)&&<button type="button" disabled={saving} onClick={()=>setReload(r=>r+1)}>{t('Reload tax settings')}</button>}
 </section>;
}
