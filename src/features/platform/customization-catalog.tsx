"use client";

import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {Palette,LayoutTemplate,History,Plus,RefreshCw,ShieldCheck} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {DataSkeleton} from '@/components/ui/skeleton';
import {ActionMenu} from '@/components/ui/action-menu';
import {ShopAudiencePicker} from './shop-audience-picker';
import {Select} from '@/components/ui/select';
import {createCommercialClient} from './commercial-client';
import {PlatformError} from './platform-client';
import {validPlatformPage,validPlatformShop,type PlatformShop} from './platform-policy';
import {
  customizationKinds,variants,validCatalogRead,
  validCatalogCommand,type CatalogRead,type CatalogVersion,type CustomizationKind,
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
  const {t}=useLanguage();
  return <div className={`catalog-preview catalog-preview-${kind} preview-${variant}`} aria-label={`${readable(kind)}: ${variant} preview`}>
    {kind==='theme'?<><i className="catalog-preview-color"/><span>{t('Shop workspace')}</span><div><b/><b/><b/></div></>:
      kind==='pos'?<><span>{t('Point of sale')}</span><div className="catalog-samples"><b>Paracetamol</b><b>Vitamin C</b></div></>:
      kind==='receipt'?<><span>{t('Receipt')}</span><small>#POS-001</small><div className="catalog-receipt-line"/><small>2 items · BDT 150</small></>:
      <><span>{t('Sales report')}</span><div className="catalog-report-line"/><div className="catalog-report-line"/><div className="catalog-report-line"/></>}
  </div>;
}

export function CustomizationCatalog({canManage,canReadShops,blocked,onLock}:{canManage:boolean;canReadShops:boolean;blocked:boolean;onLock:(value:boolean)=>void;}){
  const {t}=useLanguage(),client=useRef<Client|null>(null),live=useRef(false),guard=useRef(false),attempt=useRef<SaveAttempt|null>(null);
  const [catalog,setCatalog]=useState<CatalogRead|null>(null),[shops,setShops]=useState<PlatformShop[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [shopSearch,setShopSearch]=useState(''),[shopPage,setShopPage]=useState(1),[shopCount,setShopCount]=useState(0),[selectedShop,setSelectedShop]=useState('');
  const [draft,setDraft]=useState<Draft>(initial),[eligibleShops,setEligibleShops]=useState<string[]>([]),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false);
  const [saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[status,setStatus]=useState('');
  const [busyOwned,setBusyOwned]=useState(false);
  const [draftOpen,setDraftOpen]=useState(false),[statusItem,setStatusItem]=useState<CatalogVersion|null>(null);
  const [versionStatus,setVersionStatus]=useState("");
  const draftDialog=useRef<HTMLDialogElement>(null),statusDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const node=draftDialog.current;if(draftOpen)node?.showModal();return()=>node?.close();},[draftOpen]);
  useEffect(()=>{const node=statusDialog.current;if(statusItem)node?.showModal();return()=>node?.close();},[statusItem]);
  const locked=blocked&&!busyOwned||saving||uncertain;
  const versions=catalog?.versions??emptyVersions;
  const matching=versions.filter(item=>!versionStatus||item.status===versionStatus);
  const published=useMemo(()=>versions.filter(item=>item.status==='PUBLISHED'&&(item.audience.kind==='ALL'||item.audience.tenantIds.includes(selectedShop))),[versions,selectedShop]);
  const available=(kind:CustomizationKind)=>published.filter(item=>item.kind===kind);

  const reload=useCallback(async(transport:Client)=>{
    const data=await transport.request<unknown>('customization-catalog');
    if(!validCatalogRead(data))throw new PlatformError('Customization catalog response could not be verified.',502);
    if(live.current)setCatalog(data);
  },[]);

  useEffect(()=>{const transport=createCommercialClient(sessionBoundary.capture().signal);client.current=transport;live.current=true;
    queueMicrotask(()=>{void reload(transport).catch(cause=>{if(live.current)setError(sentence(cause));}).finally(()=>{if(live.current)setLoading(false);});});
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

  async function send(path:string,body:Record<string,unknown>){
    if(guard.current||!client.current||blocked&&!busyOwned)return;
    if(!attempt.current){if(!validCatalogCommand(path.split('/'),'POST',body)){setError('Review the selected versions, scope and reason.');return;}attempt.current={path,body,key:crypto.randomUUID()};}
    guard.current=true;setSaving(true);setUncertain(false);setError('');setStatus('');setBusyOwned(true);onLock(true);
    try{
      const pending=attempt.current;
      const result=await client.current.request<unknown>(pending.path,'POST',pending.body,pending.key);
      if(!result||typeof result!=='object')throw new Error('Save result could not be verified.');
      await reload(client.current);
      if(!live.current)return;
      attempt.current=null;setStatus('Saved. Verify the published version and shop preview before deployment.');setReason('');setConfirmed(false);setDraft(initial);setDraftOpen(false);setStatusItem(null);setBusyOwned(false);onLock(false);
    }catch(cause){
      if(!live.current)return;
      const unknown=!(cause instanceof PlatformError)||cause.status>=500;
      if(!unknown){attempt.current=null;setBusyOwned(false);onLock(false);}
      setUncertain(unknown);setError(sentence(cause));
    }finally{guard.current=false;if(live.current)setSaving(false);}
  }
  const retry=()=>{if(attempt.current)void send(attempt.current.path,attempt.current.body);};
  const makeDraft=(e:FormEvent)=>{e.preventDefault();if(!canManage||!client.current)return;
    const body={key:draft.key.trim(),kind:draft.kind,name:draft.name.trim(),variant:draft.variant,audience:{kind:draft.audience,tenantIds:draft.audience==='DEDICATED'?eligibleShops:[]},reason:draft.reason.trim()};
    void send('customization-catalog',body);
  };
  const changeStatus=(item:CatalogVersion,target:'PUBLISHED'|'RETIRED')=>{
    if(!canManage||!confirmed)return;
    void send(`customization-catalog/${item.id}/status`,{revision:item.revision,status:target,reason:reason.trim()});
  };
  return <section className="catalog-workspace" aria-label={t('Theme and template catalog')}>
    <header className="catalog-heading">
      <h2>{t('Themes & templates')}</h2>
      <div className="catalog-heading-actions">
        {canManage&&<button type="button" className="shops-primary-action" disabled={locked} onClick={()=>{setDraft(initial);setEligibleShops([]);setError('');setDraftOpen(true);}}><Plus size={17}/>{t('Create draft version')}</button>}
        <ActionMenu label={t('Directory actions')} disabled={locked} items={[{label:t('Refresh'),icon:RefreshCw,disabled:loading,onSelect:()=>{if(client.current){setError('');void reload(client.current).catch(cause=>setError(sentence(cause)));}}}]}/>
      </div>
    </header>
    {error&&!draftOpen&&!statusItem&&<p role="alert" className="catalog-error">{t(error)}</p>}
    {status&&<p role="status">{t(status)}</p>}
    {loading?<DataSkeleton rows={4}>{t('Loading customization catalog…')}</DataSkeleton>:catalog&&<>
      <div className="catalog-summary"><span><Palette size={19}/>{t('Themes')}: {versions.filter(item=>item.kind==='theme').length}</span><span><LayoutTemplate size={19}/>{t('Template versions')}: {versions.filter(item=>item.kind!=='theme').length}</span><span><History size={19}/>{t('Published')}: {versions.filter(item=>item.status==='PUBLISHED').length}</span></div>
      <div className="catalog-layout"><section className="catalog-panel"><div className="catalog-list-heading"><h3>{t('Version catalog')}</h3><label>{t('Status')}
        <select aria-label={t('Status')} value={versionStatus} disabled={locked} onChange={event=>setVersionStatus(event.target.value)}>
          <option value="">{t('All statuses')}</option>
          {['DRAFT','PUBLISHED','RETIRED'].map(value=><option key={value} value={value}>{t(value)}</option>)}
        </select></label></div>
        {!matching.length&&<p>{t('No platform versions created yet.')}</p>}
        <div className="catalog-grid">{customizationKinds.filter(kind=>matching.some(item=>item.kind===kind)).map(kind=><section key={kind} aria-label={`${readable(kind)} versions`}><h4>{t(readable(kind))}</h4>
          {matching.filter(v=>v.kind===kind).map(item=><article key={item.id} className="catalog-version">
            <CatalogPreview kind={kind} variant={item.variant}/><div><strong>{item.name}</strong><p><code>{item.key}</code> · v{item.version} · <b>{t(item.status)}</b></p>
              <small>{t(item.audience.kind==='ALL'?'All shops':'Selected shops')} · {t(item.variant)}</small></div>
            {canManage&&item.status!=='RETIRED'&&<ActionMenu label={`${t('Actions')}: ${item.name} · v${item.version}`} disabled={locked} items={[{
              label:t(item.status==='DRAFT'?'Publish':'Retire'),
              danger:item.status==='PUBLISHED',
              onSelect:()=>{setReason('');setConfirmed(false);setError('');setStatusItem(item);},
            }]}/>}

          </article>)}
        </section>)}</div>
      </section>
      <section className="catalog-panel"><h3>{t('Shop eligibility preview')}</h3>
        {!canReadShops?<p>{t('Shop directory permission is required.')}</p>:<>
          <label>{t('Find shop')}<input aria-label={t('Find shop')} value={shopSearch} onChange={e=>{setShopPage(1);setShopSearch(e.target.value);}} placeholder={t('Shop name or slug')} maxLength={200} disabled={locked}/></label>
          <label>{t('Shop')}<Select aria-label={t('Shop')} value={selectedShop} onChange={e=>setSelectedShop(e.target.value)} disabled={locked}><option value="">{t('Select a shop')}</option>{shops.map(shop=><option key={shop.id} value={shop.id}>{shop.name} · {shop.slug}</option>)}</Select></label>
          <div className="catalog-pager"><button disabled={locked||shopPage<=1} onClick={()=>setShopPage(v=>v-1)}>{t('Previous')}</button><span>{shopPage} / {Math.max(1,shopCount)}</span><button disabled={locked||shopPage>=shopCount} onClick={()=>setShopPage(v=>v+1)}>{t('Next')}</button></div>
          {selectedShop&&<section className="catalog-eligible"><p><ShieldCheck size={15}/>{t('Shop Owner selects the active theme and templates; these versions are available to choose.')}</p>
            {customizationKinds.map(kind=><div key={kind}><strong>{t(readable(kind))}</strong><ul>{available(kind).map(item=><li key={item.id}>{item.name} · v{item.version} ({item.variant})</li>)}</ul>{!available(kind).length&&<small>{t('No approved version available yet.')}</small>}</div>)}
          </section>}
        </>}
      </section></div>
    </>}
    {canManage&&draftOpen&&<dialog ref={draftDialog} className="platform-confirm catalog-panel catalog-dialog" aria-label={t('Create draft version')} onCancel={event=>{event.preventDefault();if(!locked)setDraftOpen(false);}}>
        <h3>{t('Create draft version')}</h3>{error&&<p role="alert">{t(error)}</p>}
        <form onSubmit={makeDraft}>
          <label>{t('Type')}<Select value={draft.kind} disabled={locked} onChange={e=>{const kind=e.target.value as CustomizationKind;setDraft(v=>({...v,kind,variant:variants[kind][0]}));}}>{customizationKinds.map(kind=><option key={kind} value={kind}>{t(readable(kind))}</option>)}</Select></label>
          <label>{t('Catalog key')}<input required disabled={locked} maxLength={80} pattern="[a-z0-9]+(\x2d[a-z0-9]+)*" value={draft.key} onChange={e=>setDraft(v=>({...v,key:e.target.value}))} placeholder="default-theme"/></label>
          <label>{t('Display name')}<input required disabled={locked} maxLength={100} value={draft.name} onChange={e=>setDraft(v=>({...v,name:e.target.value}))}/></label>
          <label>{t('Preset')}<Select value={draft.variant} disabled={locked} onChange={e=>setDraft(v=>({...v,variant:e.target.value}))}>{variants[draft.kind].map(v=><option key={v} value={v}>{t(v)}</option>)}</Select></label>
          <CatalogPreview kind={draft.kind} variant={draft.variant}/>
          <label>{t('Eligibility')}<Select aria-label={t('Eligibility')} disabled={locked} value={draft.audience} onChange={e=>setDraft(v=>({...v,audience:e.target.value as Draft['audience']}))}><option value="ALL">{t('All shops')}</option><option value="DEDICATED">{t('Selected shop')}</option></Select></label>
          {draft.audience==='DEDICATED'&&<fieldset disabled={locked}><ShopAudiencePicker allowed={canReadShops} value={eligibleShops} onChange={setEligibleShops}/></fieldset>}
          <label>{t('Why create this version?')}<textarea disabled={locked} required minLength={5} maxLength={1000} value={draft.reason} onChange={e=>setDraft(v=>({...v,reason:e.target.value}))}/></label>
          <footer><button type="button" disabled={locked} onClick={()=>setDraftOpen(false)}>{t('Cancel')}</button>
            {uncertain?<button type="button" disabled={saving} onClick={retry}>{t('Retry same request')}</button>:<button disabled={locked||draft.reason.trim().length<5||draft.audience==='DEDICATED'&&!eligibleShops.length} type="submit">{t('Create draft')}</button>}
          </footer>
        </form>
    </dialog>}
    {canManage&&statusItem&&<dialog ref={statusDialog} className="platform-confirm catalog-panel catalog-dialog" aria-label={t(statusItem.status==='DRAFT'?'Publish':'Retire')} onCancel={event=>{event.preventDefault();if(!locked)setStatusItem(null);}}>
      <h3>{t(statusItem.status==='DRAFT'?'Publish':'Retire')}</h3>
      <p>{statusItem.name} · v{statusItem.version} · {t(statusItem.audience.kind==='ALL'?'All shops':'Selected shops')}</p>
      <CatalogPreview kind={statusItem.kind} variant={statusItem.variant}/>
      {error&&<p role="alert">{t(error)}</p>}
      <label>{t('Reason for publish or retire')}<textarea value={reason} disabled={locked} onChange={e=>setReason(e.target.value)} minLength={5} maxLength={1000}/></label>
      <label className="catalog-confirm"><input type="checkbox" checked={confirmed} disabled={locked} onChange={e=>setConfirmed(e.target.checked)}/>{t('I reviewed the version, scope and impact.')}</label>
      <footer><button type="button" disabled={locked} onClick={()=>setStatusItem(null)}>{t('Cancel')}</button>
        {uncertain?<button type="button" disabled={saving} onClick={retry}>{t('Retry same request')}</button>:<button type="button" disabled={locked||!confirmed||reason.trim().length<5} onClick={()=>changeStatus(statusItem,statusItem.status==='DRAFT'?'PUBLISHED':'RETIRED')}>{t('Confirm')}</button>}
      </footer>
    </dialog>}
  </section>;
}
