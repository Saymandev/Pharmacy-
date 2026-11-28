"use client";

import {useCallback,useEffect,useRef,useState} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {createPlatformClient} from './platform-client';
import type {ShopDetailSection} from './shop-detail-sections';

type Readiness = {
 targetTenantId:string;
 status:string;
 canActivate:false;
 blockers:string[];
};
const blockers = new Set([
 'ONBOARDING_INTAKE_REQUIRED','OWNER_ACCEPTANCE_REQUIRED','BUSINESS_PROVISIONING_REQUIRED',
 'SUBSCRIPTION_ASSIGNMENT_REQUIRED','SUBSCRIPTION_NOT_EFFECTIVE','ISOLATION_VERIFICATION_REQUIRED',
]);

/** A guided navigation surface; the backend's activation check remains authoritative. */
export function ShopSetupJourney({target,section,canAssignPlan,onNavigate}:{
 target:string;section:ShopDetailSection;canAssignPlan:boolean;onNavigate:(section:ShopDetailSection)=>void;
}){
 const {t}=useLanguage();
 const [readiness,setReadiness]=useState<Readiness|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const current=useRef<ReturnType<typeof createPlatformClient>|null>(null);
 const refresh=useCallback(async()=>{
  const client=current.current;if(!client)return;
  setLoading(true);setError('');
  try{
   const value=await client.readiness(target) as Readiness;
   if(current.current!==client)return;
   if(!value||value.targetTenantId!==target||value.canActivate!==false||!Array.isArray(value.blockers)||!value.blockers.every(b=>blockers.has(b))){
    throw new Error('Setup status could not be verified.');
   }
   setReadiness(value);
  }catch(cause){if(current.current===client){setReadiness(null);setError(cause instanceof Error?cause.message:'Setup check failed.');}}
  finally{if(current.current===client)setLoading(false);}
 },[target]);
 useEffect(()=>{
  const client=createPlatformClient(sessionBoundary.capture().signal);current.current=client;
  const timer=setTimeout(()=>void refresh(),0);
  return()=>{clearTimeout(timer);current.current=null;client.dispose();};
 },[refresh]);
 const missing=new Set(readiness?.blockers??[]);
 const ownerReady=readiness&&!missing.has('OWNER_ACCEPTANCE_REQUIRED')&&!missing.has('BUSINESS_PROVISIONING_REQUIRED')&&!missing.has('ISOLATION_VERIFICATION_REQUIRED');
 const planReady=readiness&&!missing.has('SUBSCRIPTION_ASSIGNMENT_REQUIRED')&&!missing.has('SUBSCRIPTION_NOT_EFFECTIVE');
 const planAssigned=readiness&&!missing.has('SUBSCRIPTION_ASSIGNMENT_REQUIRED');
 return <section className="shop-setup-journey" aria-label={t('Shop setup steps')}>
  <header><div><h3>{t('Shop setup steps')}</h3><p>{t('Create the shop, verify the owner, assign a plan and activate only after the checks pass.')}</p></div><button type="button" disabled={loading} onClick={()=>void refresh()}>{t(loading?'Checking…':'Refresh steps')}</button></header>
  {error&&<p role="alert">{t(error)}</p>}
  <ol>
   <li><strong>{t('1. Shop created')}</strong><span>{t('Pending setup')}</span></li>
   <li><strong>{t('2. Verify owner and provision')}</strong><span>{loading?t('Checking…'):ownerReady?t('Ready'):t('Action required')}</span><button type="button" disabled={section==='overview'} onClick={()=>onNavigate('overview')}>{t('Owner & setup')}</button></li>
   <li><strong>{t('3. Assign a plan')}</strong><span>{loading?t('Checking…'):planReady?t('Effective'):planAssigned?t('Awaiting payment, start or renewal'):t('Action required')}</span><button type="button" disabled={!canAssignPlan||section==='subscription'} onClick={()=>onNavigate('subscription')}>{t('Open plan assignment')}</button></li>
   <li><strong>{t('4. Check and activate')}</strong><span>{loading?t('Checking…'):readiness?.blockers.length===0?t('Ready for activation review'):t('Complete preceding steps')}</span><button type="button" disabled={section==='overview'} onClick={()=>onNavigate('overview')}>{t('Activation checks')}</button></li>
  </ol>
  <p>{t('Paid plans require verified settlement. Expired subscriptions automatically stop new business operations; billing, renewal and authorized history remain available.')}</p>
 </section>;
}
