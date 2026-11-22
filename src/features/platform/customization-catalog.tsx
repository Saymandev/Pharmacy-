"use client";

import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {Palette,LayoutTemplate,History,ShieldCheck} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {DataSkeleton} from '@/components/ui/skeleton';
import {Select} from '@/components/ui/select';
import {createCommercialClient} from './commercial-client';
import {PlatformError} from './platform-client';
import {validPlatformPage,validPlatformShop,type PlatformShop} from './platform-policy';
import {
  customizationKinds,variants,validCatalogRead,validShopCatalogRead,
  validCatalogCommand,type CatalogRead,type CatalogVersion,type CustomizationKind,type ShopCatalogRead,
} from './customization-catalog-policy';
import './customization-catalog.css';

type Client=ReturnType<typeof createCommercialClient>;
type Draft={kind:CustomizationKind;key:string;name:string;variant:string;audience:'ALL'|'DEDICATED';reason:string};
type SaveAttempt={path:string;body:Record<string,unknown>;key:string};
const initial:Draft={kind:'theme',key:'',name:'',variant:'pharmacy',audience:'ALL',reason:''};
const emptyVersions:CatalogVersion[]=[];
const readable=(kind:CustomizationKind)=>({theme:'Theme',pos:'POS',receipt:'Receipt',report:'Report'})[kind];
const sentence=(error:unknown)=>error instanceof Error?error.message:'The operation could not be verified.';

function CatalogPreview({kind,variant}:{kind:CustomizationKind;variant:string}){
  return <div className={`catalog-preview catalog-preview-${kind} preview-${variant}`} aria-label={`${readable(kind)}: ${variant} preview`}>
    {kind==='theme'?<><i className="catalog-preview-color"/><span>Shop workspace</span><div><b/><b/><b/></div></>:
      kind==='pos'?<><span>POS catalog</span><div className="catalog-samples"><b>Paracetamol</b><b>Vitamin C</b></div></>:
      kind==='receipt'?<><span>Pharmacy Receipt</span><small>#POS-001</small><div className="catalog-receipt-line"/><small>2 items · BDT 150</small></>:
      <><span>Sales Report</span><div className="catalog-report-line"/><div className="catalog-report-line"/><div className="catalog-report-line"/></>}
  </div>;
}

export function CustomizationCatalog({canManage,canReadShops,blocked,onLock}:{canManage:boolean;canReadShops:boolean;blocked:boolean;onLock:(value:boolean)=>void;}){
  const {t}=useLanguage(),client=useRef<Client|null>(null),live=useRef(false),guard=useRef(false),attempt=useRef<SaveAttempt|null>(null);
  const [catalog,setCatalog]=useState<CatalogRead|null>(null),[shops,setShops]=useState<PlatformShop[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [shopSearch,setShopSearch]=useState(''),[shopPage,setShopPage]=useState(1),[shopCount,setShopCount]=useState(0),[selectedShop,setSelectedShop]=useState('');
  const [assignment,setAssignment]=useState<ShopCatalogRead|null>(null),[assignmentLoading,setAssignmentLoading]=useState(false);
  const [chosen,setChosen]=useState<Record<CustomizationKind,string>>({theme:'',pos:'',receipt:'',report:''});
  const [draft,setDraft]=useState<Draft>(initial),[eligibleShop,setEligibleShop]=useState(''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false);
  const [saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[status,setStatus]=useState('');
  const [busyOwned,setBusyOwned]=useState(false);
  const locked=blocked&&!busyOwned||saving||uncertain;
  const versions=catalog?.versions??emptyVersions;
  const published=useMemo(()=>versions.filter(item=>item.status==='PUBLISHED'&&(item.audience.kind==='ALL'||item.audience.tenantIds.includes(selectedShop))),[versions,selectedShop]);
  const available=(kind:CustomizationKind)=>published.filter(item=>item.kind===kind);

  const reload=useCallback(async(transport:Client,shop:string)=>{
    const data=await transport.request<unknown>('customization-catalog');
    if(!validCatalogRead(data))throw new PlatformError('Customization catalog response could not be verified.',502);
    let current:ShopCatalogRead|null=null;
    if(shop){
      const value=await transport.request<unknown>(`shops/${encodeURIComponent(shop)}/customization-catalog`);
      if(!validShopCatalogRead(value,shop))throw new PlatformError('Shop customization response could not be verified.',502);
      current=value;
    }
    if(live.current){setCatalog(data);setAssignment(current);if(current)setChosen(Object.fromEntries(customizationKinds.map(kind=>[kind,current.assigned[kind]??''])) as Record<CustomizationKind,string>);}
  },[]);

  useEffect(()=>{const transport=createCommercialClient(sessionBoundary.capture().signal);client.current=transport;live.current=true;
    queueMicrotask(()=>{void reload(transport,'').catch(cause=>{if(live.current)setError(sentence(cause));}).finally(()=>{if(live.current)setLoading(false);});});
    return()=>{live.current=false;transport.dispose();onLock(false);};
  },[reload,onLock]);

  useEffect(()=>{if(!canReadShops||!client.current)return;const transport=client.current;let current=true;
    queueMicrotask(()=>{void transport.request<unknown>(`shops?${new URLSearchParams({page:String(shopPage),limit:'20',search:shopSearch})}`).then(value=>{
      if(!current)return;
      if(!validPlatformPage(value,shopPage,validPlatformShop))throw new Error('Shop list could not be verified.');
      setShops(value.data);setShopCount(value.pagination.totalPages);
    }).catch(cause=>{if(current){setShops([]);setError(sentence(cause));}});});
    return()=>{current=false;};
  },[shopPage,shopSearch,canReadShops]);

  useEffect(()=>{if(!client.current)return;const transport=client.current;let current=true;
    queueMicrotask(()=>{setAssignment(null);setAssignmentLoading(!!selectedShop);if(!selectedShop)return;
      void transport.request<unknown>(`shops/${encodeURIComponent(selectedShop)}/customization-catalog`).then(value=>{
        if(!current)return;
        if(!validShopCatalogRead(value,selectedShop))throw new Error('Shop assignment could not be verified.');
        setAssignment(value);setChosen(Object.fromEntries(customizationKinds.map(kind=>[kind,value.assigned[kind]??''])) as Record<CustomizationKind,string>);
      }).catch(cause=>{if(current)setError(sentence(cause));}).finally(()=>{if(current)setAssignmentLoading(false);});});
    return()=>{current=false;};
  },[selectedShop]);

  async function send(path:string,body:Record<string,unknown>){
    if(guard.current||!client.current||blocked&&!busyOwned)return;
    if(!attempt.current){if(!validCatalogCommand(path.split('/'),'POST',body)){setError('Review the selected versions, scope and reason.');return;}attempt.current={path,body,key:crypto.randomUUID()};}
    guard.current=true;setSaving(true);setUncertain(false);setError('');setStatus('');setBusyOwned(true);onLock(true);
    try{
      const pending=attempt.current;
      const result=await client.current.request<unknown>(pending.path,'POST',pending.body,pending.key);
      if(!result||typeof result!=='object')throw new Error('Save result could not be verified.');
      await reload(client.current,selectedShop);
      if(!live.current)return;
      attempt.current=null;setStatus('Saved. Verify the published version and shop preview before deployment.');setReason('');setConfirmed(false);setDraft(initial);setBusyOwned(false);onLock(false);
    }catch(cause){
      if(!live.current)return;
      const unknown=!(cause instanceof PlatformError)||cause.status>=500;
      if(!unknown){attempt.current=null;setBusyOwned(false);onLock(false);}
      setUncertain(unknown);setError(sentence(cause));
    }finally{guard.current=false;if(live.current)setSaving(false);}
  }
  const retry=()=>{if(attempt.current)void send(attempt.current.path,attempt.current.body);};
  const makeDraft=(e:FormEvent)=>{e.preventDefault();if(!canManage||!client.current)return;
    const body={key:draft.key.trim(),kind:draft.kind,name:draft.name.trim(),variant:draft.variant,audience:{kind:draft.audience,tenantIds:draft.audience==='DEDICATED'?[eligibleShop]:[]},reason:draft.reason.trim()};
    void send('customization-catalog',body);
  };
  const changeStatus=(item:CatalogVersion,target:'PUBLISHED'|'RETIRED')=>{
    if(!canManage||!confirmed)return;
    void send(`customization-catalog/${item.id}/status`,{revision:item.revision,status:target,reason:reason.trim()});
  };
  const assign=(e:FormEvent)=>{e.preventDefault();if(!canManage||!assignment||!confirmed)return;
    const values=Object.fromEntries(customizationKinds.map(kind=>[kind,chosen[kind]])) as Record<CustomizationKind,string>;
    if(!customizationKinds.every(kind=>available(kind).some(item=>item.id===values[kind]))){setError('Every assignment requires an eligible published version.');return;}
    void send(`shops/${selectedShop}/customization-catalog`,{revision:assignment.revision,assigned:values,reason:reason.trim()});
  };
  return <section className="catalog-workspace" aria-label={t('Theme and template catalog')}>
    <header className="catalog-heading"><div><h2>{t('Themes & templates')}</h2><p>{t('Published versions can be assigned to eligible shops. Drafts do not affect live workspaces.')}</p></div><button type="button" disabled={locked||loading} onClick={()=>{if(client.current)void reload(client.current,selectedShop).catch(cause=>setError(sentence(cause)));}}>{t('Refresh')}</button></header>
    {error&&<p role="alert" className="catalog-error">{t(error)}</p>}{status&&<p role="status">{t(status)}</p>}
    {uncertain&&<aside className="catalog-warning"><strong>{t('The save result is unknown.')}</strong><p>{t('Retry the same request with the same save key; do not create a second version.')}</p><button type="button" disabled={saving} onClick={retry}>{t('Retry same request')}</button></aside>}
    {loading?<DataSkeleton rows={4}>{t('Loading customization catalog…')}</DataSkeleton>:catalog&&<>
      <div className="catalog-summary"><span><Palette size={19}/>{t('Themes')}: {versions.filter(item=>item.kind==='theme').length}</span><span><LayoutTemplate size={19}/>{t('Template versions')}: {versions.filter(item=>item.kind!=='theme').length}</span><span><History size={19}/>{t('Published')}: {versions.filter(item=>item.status==='PUBLISHED').length}</span></div>
      <div className="catalog-layout"><section className="catalog-panel"><h3>{t('Version catalog')}</h3>
        {!versions.length&&<p>{t('No platform versions created yet.')}</p>}
        <div className="catalog-grid">{customizationKinds.map(kind=><section key={kind} aria-label={`${readable(kind)} versions`}><h4>{t(readable(kind))}</h4>
          {versions.filter(v=>v.kind===kind).map(item=><article key={item.id} className="catalog-version">
            <CatalogPreview kind={kind} variant={item.variant}/><div><strong>{item.name}</strong><p><code>{item.key}</code> · v{item.version} · <b>{t(item.status)}</b></p>
              <small>{t(item.audience.kind==='ALL'?'All shops':'Selected shops')} · {t(item.variant)}</small></div>
            {canManage&&item.status!=='RETIRED'&&<button type="button" disabled={locked||!confirmed||reason.trim().length<5} onClick={()=>changeStatus(item,item.status==='DRAFT'?'PUBLISHED':'RETIRED')}>{t(item.status==='DRAFT'?'Publish':'Retire')}</button>}
          </article>)}
        </section>)}</div>
      </section>
      <section className="catalog-panel"><h3>{t('Shop assignment')}</h3>
        {!canReadShops?<p>{t('Shop directory permission is required.')}</p>:<>
          <label>{t('Find shop')}<input aria-label={t('Find shop')} value={shopSearch} onChange={e=>{setShopPage(1);setShopSearch(e.target.value);}} placeholder={t('Shop name or slug')} maxLength={200} disabled={locked}/></label>
          <label>{t('Shop')}<Select value={selectedShop} onChange={e=>setSelectedShop(e.target.value)} disabled={locked}><option value="">{t('Select a shop')}</option>{shops.map(shop=><option key={shop.id} value={shop.id}>{shop.name} · {shop.slug}</option>)}</Select></label>
          <div className="catalog-pager"><button disabled={locked||shopPage<=1} onClick={()=>setShopPage(v=>v-1)}>{t('Previous')}</button><span>{shopPage} / {Math.max(1,shopCount)}</span><button disabled={locked||shopPage>=shopCount} onClick={()=>setShopPage(v=>v+1)}>{t('Next')}</button></div>
          {assignmentLoading?<DataSkeleton rows={2}>{t('Loading shop assignment…')}</DataSkeleton>:assignment&&<form onSubmit={assign}>
            {customizationKinds.map(kind=><label key={kind}>{t(readable(kind))}<Select value={chosen[kind]} disabled={locked||!canManage} onChange={e=>setChosen(values=>({...values,[kind]:e.target.value}))}><option value="">{t('Choose published version')}</option>{available(kind).map(item=><option key={item.id} value={item.id}>{item.name} · v{item.version} ({item.variant})</option>)}</Select></label>)}
            <small><ShieldCheck size={15}/> {t('Only eligible published versions can be assigned. Existing receipts retain their sale-time snapshot.')}</small>
            {canManage&&<button type="submit" disabled={locked||!confirmed||reason.trim().length<5}>{t('Assign selected versions')}</button>}
          </form>}
        </>}
      </section></div>
      {canManage&&<div className="catalog-layout catalog-bottom"><section className="catalog-panel"><h3>{t('Create draft version')}</h3>
        <form onSubmit={makeDraft}>
          <label>{t('Type')}<Select value={draft.kind} disabled={locked} onChange={e=>{const kind=e.target.value as CustomizationKind;setDraft(v=>({...v,kind,variant:variants[kind][0]}));}}>{customizationKinds.map(kind=><option key={kind} value={kind}>{t(readable(kind))}</option>)}</Select></label>
          <label>{t('Catalog key')}<input required disabled={locked} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={draft.key} onChange={e=>setDraft(v=>({...v,key:e.target.value}))} placeholder="default-theme"/></label>
          <label>{t('Display name')}<input required disabled={locked} maxLength={100} value={draft.name} onChange={e=>setDraft(v=>({...v,name:e.target.value}))}/></label>
          <label>{t('Preset')}<Select value={draft.variant} disabled={locked} onChange={e=>setDraft(v=>({...v,variant:e.target.value}))}>{variants[draft.kind].map(v=><option key={v} value={v}>{t(v)}</option>)}</Select></label>
          <CatalogPreview kind={draft.kind} variant={draft.variant}/>
          <label>{t('Eligibility')}<Select disabled={locked} value={draft.audience} onChange={e=>setDraft(v=>({...v,audience:e.target.value as Draft['audience']}))}><option value="ALL">{t('All shops')}</option><option value="DEDICATED">{t('Selected shop')}</option></Select></label>
          {draft.audience==='DEDICATED'&&<label>{t('Eligible shop')}<Select value={eligibleShop} disabled={locked} required onChange={e=>setEligibleShop(e.target.value)}><option value="">{t('Select a shop')}</option>{shops.map(shop=><option key={shop.id} value={shop.id}>{shop.name} · {shop.slug}</option>)}</Select></label>}
          <label>{t('Why create this version?')}<textarea disabled={locked} required minLength={5} maxLength={1000} value={draft.reason} onChange={e=>setDraft(v=>({...v,reason:e.target.value}))}/></label>
          <button disabled={locked||draft.reason.trim().length<5||draft.audience==='DEDICATED'&&!eligibleShop} type="submit">{t('Create draft')}</button>
        </form>
      </section>
      <section className="catalog-panel"><h3>{t('Publication and assignment confirmation')}</h3><p>{t('Publishing makes a version selectable; assigning it updates a specific shop. Neither action replaces old receipt snapshots.')}</p>
        <label>{t('Reason for publish, retire or assignment')}<textarea value={reason} disabled={locked} onChange={e=>setReason(e.target.value)} minLength={5} maxLength={1000}/></label>
        <label className="catalog-confirm"><input type="checkbox" checked={confirmed} disabled={locked} onChange={e=>setConfirmed(e.target.checked)}/>{t('I reviewed the version, scope and impact.')}</label>
      </section></div>}
    </>}
  </section>;
}
