"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {useAuth} from '@/components/providers/auth-provider';
import {useTheme} from '@/components/providers/theme-provider';
import {useLanguage} from '@/lib/i18n/language-provider';
import {useBrowserPreference} from '@/lib/browser/use-browser-preference';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {ActionMenu} from '@/components/ui/action-menu';
import {ShopDirectory,ShopDirectoryHeader} from './shop-directory';
import './shop-directory.css';
import {DataSkeleton} from '@/components/ui/skeleton';
import {PlatformShellSkeleton} from './platform-shell-skeleton';
import {createPlatformClient,PlatformError} from './platform-client';
import {validPlatformSession,validPlatformShop,validPlatformAudit,validPlatformPage,validPlatformCommand,type PlatformSession,type PlatformShop,type PlatformAudit,type PlatformCommand,type PlatformPage} from './platform-policy';
import './platform.css';
import './platform-console.css';
import './platform-usability.css';
import {ShopOnboardingForm,ShopOnboardingSummary} from './shop-onboarding';
import {ShopSetupJourney} from './shop-setup-journey';
import {ProvisionShop} from './provision-shop';
import {EntitlementsWorkspace} from './entitlements-workspace';
import {PlatformMedicineMasterWorkspace} from './medicine-master-workspace';
import {BillingWorkspace} from './billing-workspace';
import {BillingRequests} from './billing-requests';
import {BillingLedgerDirectory,billingLedgerDirectories,type BillingLedgerKind} from './billing-ledger-directory';
import {BillingRequestDirectory} from './billing-request-directory';
import {ActivateShop} from './activate-shop';
import {PlanCatalog,ShopSubscription} from './commercial-workspace';
import {OwnerInvitations} from './owner-invitations';
import {PlatformOverview} from './overview-page';
import type {OverviewDestination} from './overview-policy';
import type {SubscriptionDirectoryQuery} from './subscription-directory-contract';
import {PlatformSubscriptionDirectory} from './subscription-directory';
import {CustomizationCatalog} from './customization-catalog';
import {PlatformAuditDirectory} from './platform-audit-directory';
import {PlatformNotifications} from './platform-notifications';
import {ShopNameEdit,ShopNameHistory} from './shop-name-edit';
import {ShopContactWorkspace} from './shop-contact';
import {ShopOwnerAccess} from './shop-owner-access';
import {ShopOwnerChangeWorkspace} from './shop-owner-change';
import {PlatformAccess} from './platform-access';
import {OwnerTransferNotices} from './owner-transfer-notices';
import {ShopSupportAccess} from './shop-support-access';
import {canViewOnboardingContact,canViewOwnerInvitationHistory,shopDetailSections,type ShopDetailSection} from './shop-detail-sections';
import {LayoutDashboard,Building2,Layers3,CalendarClock,CreditCard,Boxes,ShieldCheck,Pill,Database,LogOut,Sun,Moon,Palette,BellRing,PanelLeftClose,PanelLeftOpen,X,ChevronDown,UserRound,PencilLine,ShieldAlert,CheckCircle2,LockKeyhole} from 'lucide-react';
import './platform-frame.css';
type PlatformView='overview'|'shops'|'plans'|'subscriptions'|'billing'|'addons'|'medicine-master'|'audit'|'customization'|'access'|'operations';
export function PlatformPanel({writesEnabled}:{writesEnabled:boolean}){const {status,user}=useAuth(),router=useRouter();useEffect(()=>{if(status==='anonymous')router.replace('/login');},[status,router]);return status!=='authenticated'||!user?<PlatformShellSkeleton/>:<OperatorWorkspace key={user.id} userId={user.id} writesEnabled={writesEnabled}/>;}
function OperatorWorkspace({userId,writesEnabled}:{userId:string;writesEnabled:boolean}){
 const {logout,user}=useAuth(),{theme,setTheme}=useTheme(),{t,language,setLanguage}=useLanguage(),client=useRef<ReturnType<typeof createPlatformClient>|null>(null),alive=useRef(false),revision=useRef(0),operation=useRef(false);
 const [sidebarCollapsed,setSidebarCollapsed]=useBrowserPreference<boolean>('pharmacy.platform-sidebar-collapsed',false);
 const [mobileSidebarOpen,setMobileSidebarOpen]=useState(false),[accountOpen,setAccountOpen]=useState(false),accountRef=useRef<HTMLDivElement>(null);
 const [session,setSession]=useState<PlatformSession|null>(null),[checking,setChecking]=useState(true),[sessionError,setSessionError]=useState(''),[sessionReload,setSessionReload]=useState(0),[search,setSearch]=useState(''),[filter,setFilter]=useState(''),[query,setQuery]=useState({page:1,search:'',status:''}),[page,setPage]=useState<PlatformPage<PlatformShop>|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState<PlatformShop|null>(null),[detailBusy,setDetailBusy]=useState(false),[reload,setReload]=useState(0),[command,setCommand]=useState<PlatformCommand['status']|null>(null),[audit,setAudit]=useState<PlatformPage<PlatformAudit>|null>(null),[auditPage,setAuditPage]=useState(1),[auditError,setAuditError]=useState('');
 const listKey=JSON.stringify(query),[loadedKey,setLoadedKey]=useState(''),current=loadedKey===listKey?page:null;
 const can=(c:string)=>!!session?.capabilities.includes(c),canRead=can('platform:shops:read'),canAudit=can('platform:audit:read');
 const [auditRevision,setAuditRevision]=useState(0);
 const detailRef=useRef<HTMLElement>(null);
 useEffect(()=>{if(selected){detailRef.current?.focus({preventScroll:true});if(window.matchMedia('(max-width:900px)').matches)detailRef.current?.scrollIntoView({block:'start',behavior:'smooth'});}},[selected]);
 useEffect(()=>{const transport=createPlatformClient(sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();};},[userId]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;setChecking(true);setSession(null);setSelected(null);setPage(null);setSessionError('');void client.current!.session().then(value=>{if(!validPlatformSession(value,userId))throw new Error('Platform access could not be verified.');if(active)setSession(value);}).catch(cause=>{if(active)setSessionError(cause instanceof Error?cause.message:'Platform access denied.');}).finally(()=>{if(active)setChecking(false);});});return()=>{active=false;};},[userId,sessionReload]);
 useEffect(()=>{if(!canRead)return;let active=true;queueMicrotask(()=>{if(!active)return;setLoading(true);setPage(null);setError('');void client.current!.shops(query.page,query.search,query.status).then(value=>{if(!active)return;if(!validPlatformPage(value,query.page,validPlatformShop))throw new Error('Shop list could not be verified.');const last=Math.max(1,value.pagination.totalPages);if(query.page>last){setQuery(q=>JSON.stringify(q)===listKey?{...q,page:last}:q);return;}setPage(value);setLoadedKey(listKey);}).catch(cause=>{if(active){setError(cause instanceof Error?cause.message:'Shops could not be loaded.');if(!operation.current)setSelected(null);}}).finally(()=>{if(active)setLoading(false);});});return()=>{active=false;};},[canRead,query,reload,listKey]);
 useEffect(()=>{if(!selected||!canAudit)return;let active=true;queueMicrotask(()=>{if(!active)return;setAudit(null);setAuditError('');void client.current!.audit(selected.id,auditPage).then(value=>{if(!active)return;if(!validPlatformPage(value,auditPage,(r):r is PlatformAudit=>validPlatformAudit(r,selected.id)))throw new Error('Platform audit could not be verified.');setAudit(value);}).catch(cause=>{if(active)setAuditError(cause instanceof Error?cause.message:'Audit could not be loaded.');});});return()=>{active=false;};},[selected,auditPage,canAudit,auditRevision]);
 async function open(id:string){if(operation.current)return;const version=++revision.current;setDetailBusy(true);setSelected(null);setDetailSection('overview');setError('');setAuditPage(1);try{const value=await client.current!.shop(id);if(!alive.current||revision.current!==version)return;if(!validPlatformShop(value)||value.id!==id)throw new Error('Shop details could not be verified.');setSelected(value);}catch(cause){if(alive.current&&revision.current===version)setError(cause instanceof Error?cause.message:'Shop could not be loaded.');}finally{if(alive.current&&revision.current===version)setDetailBusy(false);}}
 function apply(e:FormEvent){e.preventDefault();if(operation.current)return;revision.current++;setSelected(null);setQuery({page:1,search:search.trim(),status:filter});}
 function begin(status:PlatformCommand['status']){operation.current=true;setCommand(status);}
 const [onboarding,setOnboarding]=useState(false),[editingName,setEditingName]=useState(false),[notice,setNotice]=useState('');
 const [inviting,setInviting]=useState(false),invitationLock=useCallback((v:boolean)=>{operation.current=v;setInviting(v);},[setInviting]);
 const locked=!!command||onboarding||inviting||editingName;
 const [view,setView]=useState<PlatformView>('overview');
 function showPlatformAccess(){setView('access');setAccountOpen(false);setMobileSidebarOpen(false);window.scrollTo({top:0,behavior:'instant'});}
 const [billingBrowse,setBillingBrowse]=useState(false);
 const [addonBrowse,setAddonBrowse]=useState(false);
 const [billingView,setBillingView]=useState<'inbox'|BillingLedgerKind>('inbox');
 const [subscriptionEntry,setSubscriptionEntry]=useState<Partial<SubscriptionDirectoryQuery>>({});
 const [billingInitialStatus,setBillingInitialStatus]=useState<'OPEN'|'PENDING'>('OPEN');
 function overviewNavigate(target:OverviewDestination){
  if(operation.current)return;revision.current++;setDetailBusy(false);setSelected(null);
  if(target.view==='shops'){setSearch('');setFilter(target.status??'');setQuery({page:1,search:'',status:target.status??''});}
  if(target.view==='subscriptions')setSubscriptionEntry({state:target.state??'',endingIn:target.endingIn??''});
  if(target.view==='billing'){setBillingView('inbox');setBillingBrowse(false);setBillingInitialStatus(target.status);}
  setView(target.view);window.scrollTo({top:0,behavior:'instant'});
 }
 const [detailSection,setDetailSection]=useState<ShopDetailSection>('overview');
 const activeDetailSection:ShopDetailSection=view==='billing'?'billing':view==='addons'?'usage':view==='audit'?'activity':detailSection;
 const navigation=[{id:'overview',label:'Overview',icon:LayoutDashboard,cap:'platform:shops:read'},{id:'shops',label:'Shops',icon:Building2,cap:'platform:shops:read'},{id:'plans',label:'Plans and versions',icon:Layers3,cap:'platform:plans:read'},{id:'subscriptions',label:'Subscriptions',icon:CalendarClock,cap:'platform:subscriptions:read'},{id:'billing',label:'Billing',icon:CreditCard,cap:'platform:billing:read'},{id:'addons',label:'Add-ons',icon:Boxes,cap:'platform:entitlements:read'},{id:'medicine-master',label:'Medicine Master',icon:Database,cap:'platform:entitlements:read'},{id:'customization',label:'Themes & templates',icon:Palette,cap:'platform:customization:read'},{id:'operations',label:'Notifications & operations',icon:BellRing,cap:'platform:operations:read'},{id:'audit',label:'Security activity',icon:ShieldCheck,cap:'platform:audit:read'}];
 const initials=(user?.fullName??'SA').split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join('');
 useEffect(()=>{
  if(!accountOpen)return;
  const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!accountRef.current?.contains(event.target))setAccountOpen(false);};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setAccountOpen(false);};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[accountOpen]);
 useEffect(()=>{
  if(!mobileSidebarOpen)return;
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setMobileSidebarOpen(false);};
  document.addEventListener('keydown',escape);
  return()=>document.removeEventListener('keydown',escape);
 },[mobileSidebarOpen]);
 if(checking)return <PlatformShellSkeleton/>;
 return <div className={`platform-shell${sidebarCollapsed?' platform-sidebar-collapsed':''}${mobileSidebarOpen?' platform-sidebar-open':''}`}>
 {mobileSidebarOpen&&<button type="button" className="platform-sidebar-backdrop" aria-label={t('Dismiss navigation')} onClick={()=>setMobileSidebarOpen(false)}/>}
 <aside id="platform-navigation-sidebar" className="platform-sidebar">
  <div className="platform-sidebar-heading"><a className="platform-brand" href="/platform" aria-label={t('Platform console')}><span><Pill size={23}/></span><div><strong>Pharmacy</strong><small>{t('Platform console')}</small></div></a><button type="button" className="platform-sidebar-close" aria-label={t('Close navigation')} onClick={()=>setMobileSidebarOpen(false)}><X size={18}/></button></div>
  <p className="platform-nav-label">{t('MANAGEMENT')}</p>
  <nav aria-label={t('Platform navigation')}>{navigation.filter(item=>can(item.cap)||item.id==='customization'||item.id==='operations').map(item=>{const denied=!can(item.cap);return <button type="button" key={item.id} className={denied?'platform-nav-no-access':undefined} title={denied?`${t(item.label)} — ${t('Access required')}`:t(item.label)} aria-label={denied?`${t(item.label)} — ${t('Access required')}`:t(item.label)} disabled={locked||denied} aria-current={!denied&&view===item.id?'page':undefined} onClick={()=>{if(denied)return;setView(item.id as PlatformView);if(item.id==='billing'){setBillingView('inbox');setSelected(null);setBillingBrowse(false);setBillingInitialStatus('OPEN');}if(item.id==='subscriptions')setSubscriptionEntry({});if(item.id==='addons'){setSelected(null);setAddonBrowse(false);}setMobileSidebarOpen(false);window.scrollTo({top:0,behavior:'instant'});}}><item.icon size={18}/><span>{t(item.label)}{denied&&<small>{t('Access required')}</small>}</span>{denied&&<LockKeyhole size={14} aria-hidden="true"/>}</button>;})}</nav>
  {session&&<button type="button" className="platform-sidebar-footer platform-access-link" aria-label={t('Platform access')} aria-current={view==='access'?'page':undefined} disabled={locked} onClick={showPlatformAccess}><ShieldCheck size={18}/><div><strong>{t('Platform access')}</strong><small>{t('View your operator permissions')}</small></div></button>}
 </aside>
 <main className="platform-panel"><header className="platform-top">
  <div className="platform-top-leading"><button type="button" className="platform-sidebar-toggle" aria-controls="platform-navigation-sidebar" aria-expanded={mobileSidebarOpen||!sidebarCollapsed} aria-label={t(mobileSidebarOpen?'Close navigation':'Toggle navigation')} onClick={()=>{if(window.matchMedia('(max-width:720px)').matches)setMobileSidebarOpen(open=>!open);else setSidebarCollapsed(collapsed=>!collapsed);}}>{mobileSidebarOpen?<X size={20}/>:sidebarCollapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</button><div><span>{t('Platform administration')} / {t(view==='access'?'Platform access':navigation.find(item=>item.id===view)?.label??'Overview')}</span><h1>{t('Super Admin')}</h1></div></div>
  <div ref={accountRef} className="platform-account"><button type="button" className="platform-account-trigger" aria-label={t('Profile and preferences')} aria-haspopup="true" aria-expanded={accountOpen} onClick={()=>setAccountOpen(open=>!open)}><span className="platform-account-avatar">{initials}</span><span className="platform-account-name">{user?.fullName??t('Super Admin')}</span><ChevronDown size={16}/></button>
  {accountOpen&&<section className="platform-account-menu" aria-label={t('Profile and preferences')}>
   <div className="platform-account-identity"><span className="platform-account-avatar"><UserRound size={19}/></span><div><strong>{user?.fullName??t('Super Admin')}</strong><small>{t('Super Admin')}</small></div></div>
   <label htmlFor="platform-preference-language">{t('Language')}</label><select id="platform-preference-language" aria-label={t('Language')} disabled={locked} value={language} onChange={event=>setLanguage(event.target.value as 'en'|'bn')}><option value="en">English</option><option value="bn">বাংলা</option></select>
   <p className="platform-account-setting-label">{t('Appearance')}</p><button type="button" className="platform-account-action" disabled={locked} aria-label={t(theme==='dark'?'Switch to light mode':'Switch to dark mode')} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}<span>{t(theme==='dark'?'Light mode':'Dark mode')}</span></button>
   {session&&<button type="button" className="platform-account-action" disabled={locked} onClick={showPlatformAccess}><ShieldCheck size={17}/>{t('Platform access')}</button>}
   <button type="button" className="platform-account-action platform-account-signout" disabled={locked} onClick={logout}><LogOut size={17}/>{t('Sign out')}</button>
  </section>}</div>
 </header>
 {session&&can('platform:shops:owner-change:read')&&<OwnerTransferNotices operator onOpenShop={id=>{setView('shops');void open(id);}}/>}
 {checking?<DataSkeleton rows={4}>{t('Verifying platform access…')}</DataSkeleton>:!session?<section role="alert"><h2>{t('Platform access required')}</h2><p>{t(sessionError)}</p><button onClick={()=>setSessionReload(r=>r+1)}>{t('Retry access')}</button><a href="/shops">{t('Your shops')}</a></section>:<>
 {view==='access'&&<PlatformAccess session={session} writesEnabled={writesEnabled} onRefresh={()=>setSessionReload(value=>value+1)}/>}
 {view==='overview'&&canRead&&<PlatformOverview blocked={locked} onShop={id=>{setView('shops');void open(id);}} onSection={overviewNavigate} onAddShop={writesEnabled&&can('platform:shops:create')?()=>{operation.current=true;setNotice('');setOnboarding(true);}:undefined}/>}
 {view==='overview'&&!canRead&&<p>{t('Shop directory permission is required.')}</p>}
 {view==='billing'&&!canRead&&<p>{t('Shop directory permission is required.')}</p>}
 {view==='billing'&&canRead&&<div className="billing-directory-entry"><button type="button" disabled={locked||detailBusy} onClick={()=>{setSelected(null);setBillingBrowse(value=>selected?false:!value);}}>{t(billingBrowse||selected?'Back to billing inbox':'Choose a shop for invoices & payments')}</button></div>}
 {view==='billing'&&canRead&&can('platform:billing:read')&&!selected&&!detailBusy&&!billingBrowse&&<>
 <nav className="platform-subscription-quick" aria-label={t('Billing directories')}>
 <button type="button" aria-pressed={billingView==='inbox'} disabled={locked} onClick={()=>setBillingView('inbox')}>{t('Billing inbox')}</button>
 {(Object.keys(billingLedgerDirectories) as BillingLedgerKind[]).map(kind=><button key={kind} type="button" aria-pressed={billingView===kind} disabled={locked} onClick={()=>setBillingView(kind)}>{t(billingLedgerDirectories[kind].title)}</button>)}
 </nav>
 {billingView==='inbox'?<BillingRequestDirectory initialStatus={billingInitialStatus} revision={reload+auditRevision} blocked={locked} canManage={writesEnabled&&can('platform:billing:manage')} canApprovePlan={writesEnabled&&can('platform:billing:manage')&&can('platform:subscriptions:manage')&&can('platform:subscriptions:read')} canViewProofs={can('platform:payments:verify')} onLock={invitationLock} onSaved={()=>setAuditRevision(v=>v+1)} onOpenPlan={can('platform:subscriptions:read')?id=>{if(operation.current)return;setView('shops');void open(id).then(()=>setDetailSection('subscription'));}:undefined} onOpenShop={id=>{void open(id).then(()=>requestAnimationFrame(()=>detailRef.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})));}}/>:<BillingLedgerDirectory key={billingView} kind={billingView} blocked={locked} onOpenShop={id=>void open(id)}/>}
 </>}

 {view==='addons'&&can('platform:entitlements:read')&&<>
 {canRead && <div className="billing-directory-entry"><button type="button" disabled={locked||detailBusy} onClick={()=>{setSelected(null);setAddonBrowse(value=>selected?false:!value);}}>{t(addonBrowse||selected?'Back to add-on catalog':'Choose a shop for usage')}</button></div>}
 {!addonBrowse&&!selected&&!detailBusy&&<EntitlementsWorkspace key="addon-catalog" canReadShops={canRead} canManage={writesEnabled&&can('platform:entitlements:manage')} blocked={locked} onLock={invitationLock}/>}
 </>}
 {view==='medicine-master'&&can('platform:entitlements:read')&&<PlatformMedicineMasterWorkspace canManage={writesEnabled&&can('platform:entitlements:manage')} blocked={locked}/>}
 {view==='plans'&&can('platform:plans:read')&&<PlanCatalog blocked={locked} canManage={writesEnabled&&can('platform:plans:manage')} canReadShops={canRead} onLock={invitationLock}/>}
 {view==='subscriptions'&&(canRead&&can('platform:subscriptions:read')?<PlatformSubscriptionDirectory key={JSON.stringify(subscriptionEntry)} initialQuery={subscriptionEntry} canManage={writesEnabled&&can('platform:subscriptions:manage')} canReadPlans={can('platform:plans:read')} blocked={locked} onOpenBilling={can('platform:billing:read')?id=>{if(operation.current)return;setBillingBrowse(false);setView('billing');void open(id);}:undefined} onLock={invitationLock}/>:<p>{t('Shop and subscription read permissions are required.')}</p>)}
 {view==='customization'&&can('platform:customization:read')&&<CustomizationCatalog canManage={writesEnabled&&can('platform:customization:manage')} canReadShops={canRead} blocked={locked} onLock={invitationLock}/>}
 {view==='operations'&&can('platform:operations:read')&&<PlatformNotifications canManage={writesEnabled&&can('platform:operations:manage')} blocked={locked}/>}
 {view==='audit'&&(canAudit?<PlatformAuditDirectory canOpenShop={canRead} onOpenShop={id=>{setView('shops');void open(id);}}/>:<p>{t('Audit permission is required.')}</p>)}
 {view!=='overview'&&view!=='access'&&view!=='plans'&&view!=='subscriptions'&&view!=='audit'&&view!=='customization'&&view!=='operations'&&view!=='medicine-master'&&(view!=='billing'||billingBrowse||selected||detailBusy)&&(view!=='addons'||addonBrowse||selected||detailBusy)&&<><ShopDirectoryHeader title={navigation.find(item=>item.id===view)?.label??'Shops'} canCreate={view==='shops'&&writesEnabled&&can('platform:shops:create')} blocked={locked} loading={loading} onCreate={()=>{operation.current=true;setNotice('');setOnboarding(true);}} onReload={()=>setReload(r=>r+1)} onRecheck={()=>{revision.current++;setDetailBusy(false);setSelected(null);setSessionReload(r=>r+1);}}/>{!canRead?<p>{t('Shop directory permission is required.')}</p>:<>
 {notice&&<p className="shops-saved-notice" role="status">{t(notice)}</p>}<div className="platform-layout shops-workspace" data-selected={!!selected||detailBusy}>
 <ShopDirectory page={current} loading={loading} error={error} search={search} status={filter} activeSearch={query.search} activeStatus={query.status} selectedId={selected?.id} blocked={locked} onSearch={setSearch} onStatus={setFilter} onApply={apply} onQuickStatus={status=>{if(operation.current)return;revision.current++;setSelected(null);setFilter(status);setQuery({page:1,search:search.trim(),status});}} onClear={()=>{if(operation.current)return;revision.current++;setSelected(null);setSearch('');setFilter('');setQuery({page:1,search:'',status:''});}} onPage={page=>{if(!operation.current)setQuery(q=>({...q,page}));}} onSelect={id=>void open(id)} onRetry={()=>setReload(r=>r+1)}/>
 <section ref={detailRef} tabIndex={-1} className="platform-shop-detail shops-detail" aria-label={t('Shop details')}>
 {detailBusy?<DataSkeleton rows={4}>{t('Loading…')}</DataSkeleton>:selected?<>
 <header><div><h2>{selected.name}</h2><p>{selected.slug}</p></div><button disabled={locked} onClick={()=>setSelected(null)}>{t('Close details')}</button></header>
 <span className={`platform-state state-${selected.status.toLowerCase()}`}>{t(selected.status)}</span>
 <nav aria-label={t('Shop sections')} className="platform-detail-tabs">
 {shopDetailSections(session.capabilities).map(tab=><button key={tab.id} type="button" disabled={locked} aria-current={activeDetailSection===tab.id?'page':undefined} onClick={()=>{setView('shops');setDetailSection(tab.id);}}>{t(tab.label)}</button>)}
 </nav>
 {view==='shops'&&selected.status==='PROVISIONING'&&can('platform:shops:create')&&<ShopSetupJourney key={selected.id} target={selected.id} section={activeDetailSection} canAssignPlan={writesEnabled&&can('platform:subscriptions:manage')&&can('platform:subscriptions:read')&&can('platform:plans:read')} onNavigate={section=>{if(!locked)setDetailSection(section);}}/>}
 {activeDetailSection==='support'&&can('platform:support:read')&&<ShopSupportAccess key={selected.id} target={selected.id} canManage={writesEnabled&&can('platform:support:manage')}/>}
 {activeDetailSection==='overview'&&<>
 <dl className="shops-detail-meta"><div><dt>{t('Shop ID')}</dt><dd>{selected.id}</dd></div><div><dt>{t('Isolation readiness')}</dt><dd>{t(selected.isolationReady?'Ready':'Not ready')}</dd></div><div><dt>{t('Created')}</dt><dd>{new Date(selected.createdAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</dd></div></dl>
 {writesEnabled&&selected.status!=='ARCHIVED'&&(can('platform:shops:profile:manage')||selected.status==='ACTIVE'&&can('platform:shops:suspend')||selected.status==='SUSPENDED'&&selected.isolationReady&&can('platform:shops:resume'))&&<div className="shops-detail-actions"><ActionMenu label={t('Shop actions')} disabled={locked} items={[
 ...(writesEnabled&&can('platform:shops:profile:manage')?[{label:t('Edit shop display name'),icon:PencilLine,onSelect:()=>{operation.current=true;setEditingName(true);}}]:[]),
 ...(writesEnabled&&selected.status==='ACTIVE'&&can('platform:shops:suspend')?[{label:t('Suspend shop'),icon:ShieldAlert,danger:true,onSelect:()=>begin('SUSPENDED')}]:[]),
 ...(writesEnabled&&selected.status==='SUSPENDED'&&selected.isolationReady&&can('platform:shops:resume')?[{label:t('Resume shop'),icon:CheckCircle2,onSelect:()=>begin('ACTIVE')}]:[])
 ]}/></div>}
 {!writesEnabled&&<p>{t('Shop controls are read-only.')}</p>}
 {canViewOnboardingContact(session.capabilities)&&<ShopOnboardingSummary key={selected.id} target={selected.id} pending={selected.status==='PROVISIONING'}/>}
 {can('platform:shops:contact:read')&&<ShopContactWorkspace key={`contact:${selected.id}`} target={selected.id} canManage={writesEnabled&&selected.status!=='ARCHIVED'&&can('platform:shops:contact:manage')} onLock={invitationLock} onSaved={()=>setAuditRevision(r=>r+1)}/>}
 {can('platform:shops:owner-access:read')&&<ShopOwnerAccess key={`owner-access:${selected.id}`} target={selected.id}/>}
 {can('platform:shops:owner-change:read')&&<ShopOwnerChangeWorkspace key={`owner-change:${selected.id}`} target={selected.id} operatorId={session.operatorId} canPropose={writesEnabled&&can('platform:shops:owner-change:propose')} canApprove={writesEnabled&&can('platform:shops:owner-change:approve')} blocked={locked} onLock={invitationLock}/>}
 {can('platform:shops:profile:manage')&&<ShopNameHistory key={`${selected.id}:${selected.updatedAt}`} target={selected.id}/>}
 {selected.status==='PROVISIONING'&&writesEnabled&&can('platform:shops:provision')&&<ProvisionShop key={`provision:${selected.id}`} target={selected.id} onLock={invitationLock} onSaved={()=>setAuditRevision(r=>r+1)}/>}
 {selected.status==='PROVISIONING'&&can('platform:shops:activate')&&<ActivateShop key={`activation:${selected.id}`} target={selected.id} writesEnabled={writesEnabled} onLock={invitationLock} onSaved={()=>{setReload(v=>v+1);void open(selected.id);}}/>}
 {canViewOwnerInvitationHistory(session.capabilities)&&<OwnerInvitations key={`invites:${selected.id}`} target={selected.id} pending={selected.status==='PROVISIONING'} writesEnabled={writesEnabled} onLock={invitationLock} onIssued={()=>setAuditRevision(r=>r+1)}/>}
 </>}
 {activeDetailSection==='subscription'&&can('platform:subscriptions:read')&&<ShopSubscription key={`subscription:${selected.id}`} target={selected.id} canManage={writesEnabled&&can('platform:subscriptions:manage')} blocked={locked} canReadPlans={can('platform:plans:read')} onLock={invitationLock}/>}
 {activeDetailSection==='usage'&&can('platform:entitlements:read')&&<EntitlementsWorkspace key={`entitlements:${selected.id}`} target={selected.id} canManage={writesEnabled&&can('platform:entitlements:manage')} blocked={locked} onLock={invitationLock} onOpenBilling={can('platform:billing:read')?()=>{if(!locked){setView('shops');setDetailSection('billing');}}:undefined}/>}
 {activeDetailSection==='billing'&&can('platform:billing:read')&&<BillingWorkspace key={`billing:${selected.id}`} target={selected.id} shopName={selected.name} shopSlug={selected.slug} capabilities={session.capabilities} writesEnabled={writesEnabled} blocked={locked} onLock={invitationLock} onSaved={()=>setAuditRevision(v=>v+1)} onOpenAddons={can('platform:entitlements:read')?()=>{if(!locked){setView('shops');setDetailSection('usage');}}:undefined}/>}
 {activeDetailSection==='billing'&&can('platform:billing:read')&&<BillingRequests key={`billing-requests:${selected.id}`} target={selected.id} canViewProofs={can('platform:payments:verify')} canReview={writesEnabled&&can('platform:billing:manage')} canApprovePlan={writesEnabled&&can('platform:billing:manage')&&can('platform:subscriptions:manage')&&can('platform:subscriptions:read')} blocked={locked} onLock={invitationLock} onSaved={()=>setAuditRevision(v=>v+1)}/>}
 {activeDetailSection==='overview'&&can('platform:audit:read')&&<section className="shops-recent-activity" aria-label={t('Platform audit')}><h3>{t('Recent security activity')}</h3>{auditError?<p role="alert">{t(auditError)}</p>:audit?<>{audit.data[0]?<div><strong>{t(audit.data[0].action)}</strong><p>{audit.data[0].reason}</p><time>{new Date(audit.data[0].createdAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</time></div>:<p>{t('No security activity yet.')}</p>}<button type="button" disabled={locked} onClick={()=>setDetailSection('activity')}>{t('View security activity')}</button></>:<DataSkeleton rows={2}>{t('Loading audit…')}</DataSkeleton>}</section>}
 {activeDetailSection==='activity'&&can('platform:audit:read')&&<section aria-label={t('Platform audit')}><h3>{t('Security activity')}</h3>{auditError?<p role="alert">{t(auditError)}</p>:audit?<><ul className="platform-audit-list">{audit.data.map(row=><li key={row.id}><header><strong>{t(row.action)}</strong><time>{new Date(row.createdAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</time></header><p>{row.reason}</p><small>{t(row.beforeStatus)} → {t(row.afterStatus)}</small></li>)}</ul>{!audit.data.length&&<p>{t('No security activity yet.')}</p>}<nav><button disabled={locked||!audit.pagination.hasPreviousPage} onClick={()=>setAuditPage(p=>p-1)}>{t('Previous')}</button><span>{auditPage} / {Math.max(1,audit.pagination.totalPages)}</span><button disabled={locked||!audit.pagination.hasNextPage} onClick={()=>setAuditPage(p=>p+1)}>{t('Next')}</button></nav></>:<DataSkeleton rows={2}>{t('Loading audit…')}</DataSkeleton>}</section>}
 </>:<p>{t('Select a shop to review its status and security activity.')}</p>}</section></div>
 {command&&selected&&<ShopStatusForm key={`${selected.id}:${command}`} before={selected} status={command} onClose={()=>{operation.current=false;setCommand(null);void open(selected.id);}} onSaved={()=>{operation.current=false;setCommand(null);setReload(r=>r+1);void open(selected.id);}}/>}
 {editingName&&selected&&<ShopNameEdit key={`rename:${selected.id}`} before={selected} onClose={()=>{operation.current=false;setEditingName(false);void open(selected.id);}} onSaved={()=>{operation.current=false;setEditingName(false);setReload(r=>r+1);void open(selected.id);}}/>}
 </>}</>}
 {onboarding&&<ShopOnboardingForm onClose={()=>{operation.current=false;setOnboarding(false);}} onSaved={shop=>{operation.current=false;setOnboarding(false);setView('shops');setNotice('Shop saved as pending setup.');setSearch(shop.slug);setFilter('PROVISIONING');setQuery({page:1,search:shop.slug,status:'PROVISIONING'});setReload(r=>r+1);void open(shop.id).then(()=>{if(can('platform:subscriptions:manage')&&can('platform:subscriptions:read')&&can('platform:plans:read'))setDetailSection('subscription');});}}/>}
 </>}
 </main></div>;
}
function ShopStatusForm({before,status,onClose,onSaved}:{before:PlatformShop;status:PlatformCommand['status'];onClose:()=>void;onSaved:()=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null),client=useRef<ReturnType<typeof createPlatformClient>|null>(null),alive=useRef(false),guard=useRef(false),attempt=useRef<{body:PlatformCommand;key:string}|null>(null);
 const [reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false),[error,setError]=useState(''),locked=saving||uncertain;
 useEffect(()=>{const node=dialog.current;node?.showModal();const transport=createPlatformClient(sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();node?.close();};},[]);
 async function save(e:FormEvent){e.preventDefault();if(guard.current||conflict||!client.current)return;guard.current=true;setSaving(true);setError('');try{
  if(!attempt.current){const body={status,expectedUpdatedAt:before.updatedAt,reason:reason.trim()};if(!confirmed||!validPlatformCommand(body)){setError('Write a reason and confirm the shop status change.');return;}attempt.current={body,key:crypto.randomUUID()};}
  const current=attempt.current,value=await client.current.status(before.id,current.body,current.key);if(!alive.current)return;if(!validPlatformShop(value)||value.id!==before.id||value.status!==status)throw new PlatformError('Shop status could not be verified. Retry the same action.',502);onSaved();
 }catch(cause){if(!alive.current)return;const unknown=!(cause instanceof PlatformError)||cause.status>=500;setUncertain(unknown);if(!unknown){attempt.current=null;setConflict(true);}setError(cause instanceof Error?cause.message:'Shop status could not be saved.');}finally{guard.current=false;if(alive.current)setSaving(false);}}
 return <dialog ref={dialog} className="platform-confirm shops-form-dialog" data-danger={status==='SUSPENDED'} aria-label={t(status==='SUSPENDED'?'Suspend shop':'Resume shop')} onCancel={e=>{e.preventDefault();if(!locked)onClose();}}><form onSubmit={save}><header><h2>{t(status==='SUSPENDED'?'Suspend shop':'Resume shop')}</h2><p>{before.name}</p></header><p>{t(status==='SUSPENDED'?'Suspension blocks shop access. It does not change billing or delete business records.':'Resume only after the security review is complete. Billing restrictions remain separate.')}</p>{error&&<p role="alert">{t(error)}</p>}{uncertain&&<p role="status">{t('Save result is unknown. Retry the same request before continuing.')}</p>}<fieldset disabled={locked||conflict}><label>{t('Security reason')}<textarea autoFocus required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><label className="platform-checkbox"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>{t('I confirm this shop status change.')}</span></label></fieldset><footer><button type="button" disabled={locked} onClick={onClose}>{t(conflict?'Back and reload shop':'Cancel')}</button><button type="submit" disabled={saving||conflict}>{t(saving?'Saving…':uncertain?'Retry same request':'Confirm status change')}</button></footer></form></dialog>;
}
