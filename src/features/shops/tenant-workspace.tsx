"use client";
import Link from 'next/link';
import {io,type Socket} from 'socket.io-client';
import {hasBillingAccess} from './billing-access-policy';
import {canWriteFeature} from './entitlement-policy';
import {ShopBillingPortal} from './billing-portal';
import {MediaLibrary} from './media-library';
import {hrKinds,hrDefs} from './hr-contract';
import {TenantHrWorkspace} from './tenant-hr';
import {TeamWorkspace} from './team-workspace';
import { useCallback,useEffect,useRef,useState } from 'react';
import { Building2,ChartNoAxesCombined,ChevronDown,ClipboardList,Clock3,CreditCard,LayoutDashboard,LogOut,Moon,Package,PackageSearch,PanelLeftClose,PanelLeftOpen,Pill,Settings2,ShoppingCart,Sun,Truck,UsersRound,Wallet,X } from 'lucide-react';
import { Select } from '@/components/ui/select';
import { DataSkeleton } from '@/components/ui/skeleton';
import { useLanguage } from '@/lib/i18n/language-provider';
import { useAuth } from '@/components/providers/auth-provider';
import { useTheme } from '@/components/providers/theme-provider';
import { useBrowserPreference } from '@/lib/browser/use-browser-preference';
import { sessionBoundary } from '@/lib/api/session-boundary';
import { type ShopContext } from './shop-contract';
import { createWorkspaceClient,WorkspaceError } from './workspace-client';
import { type WorkspaceBootstrap,type WorkspaceBranch,validWorkspaceBootstrap,validWorkspaceBranch,workspaceBranchKey } from './workspace-contract';
import { TenantCatalog } from './tenant-catalog';
import {RegisterWorkspace} from './register-workspace';
import {TenantPos} from './tenant-pos';
import {CustomerWorkspace} from './customer-workspace';
import {SalesWorkspace} from './sales-workspace';
import {TenantReports} from './tenant-reports';
import {WorkspaceAppearance} from './workspace-appearance';
import {TenantCustomizationEditor} from '../admin/tenant-customization-editor';
import {TenantDashboard} from './tenant-dashboard';
import {TenantPurchases} from './tenant-purchases';

const accessLabels=[['medicine:read','Medicine catalog'],['stock:read','Inventory'],['sale:read','Sales history'],['report:read','Reports'],['account:read','Finance']] as const;
type View='dashboard'|'catalog'|'inventory'|'stock-history'|'purchases'|'pos'|'customers'|'sales'|'register'|'reports'|'hr'|'team'|'billing'|'media'|'settings';
type Client=ReturnType<typeof createWorkspaceClient>;
export function TenantWorkspace({selected,writesEnabled=false,ownerTransferEnabled=false,onSwitchShop}:{selected:ShopContext;writesEnabled?:boolean;ownerTransferEnabled?:boolean;onSwitchShop:()=>void}){
 const {language,setLanguage,t}=useLanguage(),{resolvedTheme:theme,setTheme}=useTheme(),{user,logout}=useAuth();
 const [sidebarCollapsed,setSidebarCollapsed]=useBrowserPreference<boolean>('pharmacy.sidebar-collapsed',false);
 const [profileOpen,setProfileOpen]=useState(false),profileMenuRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!profileOpen)return;
  function outside(event:PointerEvent){if(event.target instanceof Node&&!profileMenuRef.current?.contains(event.target))setProfileOpen(false);}
  function escape(event:KeyboardEvent){if(event.key==='Escape')setProfileOpen(false);}
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[profileOpen]);
 const feature=(key:Parameters<typeof canWriteFeature>[1])=>writesEnabled&&canWriteFeature(context?.entitlements,key);
 const [context,setContext]=useState<WorkspaceBootstrap|null>(null),[branches,setBranches]=useState<WorkspaceBranch[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [branch,setBranch]=useState<WorkspaceBranch|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[settings,setSettings]=useState(false),[billing,setBilling]=useState(false),[media,setMedia]=useState(false),[team,setTeam]=useState(false);
 const [activeNav,setActiveNav]=useState<View>('dashboard'),[mobileNav,setMobileNav]=useState(false),[navLoading,setNavLoading]=useState(false);
 const client=useRef<Client|null>(null),revision=useRef(0),posOpen=useRef(false),loadingWorkspace=useRef(true);
 const invalidate=useCallback(()=>{revision.current++;},[]);
 const forget=useCallback(()=>{try{sessionStorage.removeItem(workspaceBranchKey(selected));}catch{}},[selected]);
 const load=useCallback(async(transport:Client,after?:string,quiet=false)=>{
  // Focus revalidation must not tear down an otherwise usable shop page.
  if(quiet&&loadingWorkspace.current)return;
  const current=++revision.current;
  if(!quiet){loadingWorkspace.current=true;setBusy(true);setError('');setBranch(null);setContext(null);}
  try{
   const fresh=await transport.bootstrap(after);
   if(current!==revision.current)return;
   if(!validWorkspaceBootstrap(fresh,selected))throw new WorkspaceError('Shop access could not be verified. Please try again.',502);
   let saved='';try{saved=sessionStorage.getItem(workspaceBranchKey(fresh))??'';}catch{}
   const candidate=saved||fresh.homeBranchId;
   let checked:WorkspaceBranch|null=null;
   if(candidate){
    const result=await transport.branch(candidate);
    if(current!==revision.current)return;
    if(!validWorkspaceBranch(result,fresh)||result.id!==candidate)throw new WorkspaceError('Branch is no longer available. Choose another branch in settings.',404);
    checked=result;
    try{sessionStorage.setItem(workspaceBranchKey(fresh),checked.id);}catch{}
   }
   setContext(fresh);setCursor(fresh.branches.nextCursor);
   setBranches(old=>{const listed=after?[...old.filter(row=>validWorkspaceBranch(row,fresh)),...fresh.branches.items.filter(row=>!old.some(item=>item.id===row.id))]:fresh.branches.items;return checked&&!listed.some(row=>row.id===checked.id)?[checked,...listed]:listed;});
   setBranch(checked);setError('');
  }catch(cause){
   if(current!==revision.current)return;
   if(quiet&&!(cause instanceof WorkspaceError&&[401,403].includes(cause.status)))return;
   forget();setBranch(null);setError(cause instanceof WorkspaceError?cause.message:'Workspace could not be loaded. Please try again.');
   if(cause instanceof WorkspaceError&&(cause.status===401||cause.status===403)){setContext(null);setBranches([]);setCursor(null);}
  }finally{if(current===revision.current&&!quiet){loadingWorkspace.current=false;setBusy(false);}}
 },[selected,forget]);
 useEffect(()=>{
  const transport=createWorkspaceClient(selected.tenant.id,sessionBoundary.capture().signal);client.current=transport;
  let active=true;queueMicrotask(()=>{if(active)void load(transport);});
  // Returning from a file picker while typing in an inline form must preserve its draft;
  // other focus returns still reverify permissions and subscription state.
  const refresh=()=>{const active=document.activeElement;const editing=active instanceof HTMLElement&&!!active.closest('.tenant-inline-panel')&&!!active.closest('form,input,textarea,select,[contenteditable="true"]');if(!posOpen.current&&!editing)void load(transport,undefined,true);};window.addEventListener('focus',refresh);
  return()=>{active=false;invalidate();transport.dispose();client.current=null;window.removeEventListener('focus',refresh);};
 },[selected,load,invalidate]);
 const workspaceReady=!!context;
 useEffect(()=>{
  const transport=client.current;
  if(!workspaceReady||!transport)return;
  let socket:Socket|undefined;
  let closed=false;
  let reconnect:ReturnType<typeof setTimeout>|undefined;
  const refresh=()=>{if(!closed)void load(transport,undefined,true);};
  const start=async()=>{
   try{
    const result=await transport.entitlementTicket() as {ticket?:unknown;socketUrl?:unknown};
    if(closed||typeof result?.ticket!=='string'||typeof result.socketUrl!=='string')return;
    socket=io(result.socketUrl+'/tenant',{reconnection:false,transports:['websocket'],auth:{ticket:result.ticket}});
    socket.on('connect',refresh);
    socket.on('entitlements:changed',(hint:unknown)=>{
     if(hint&&typeof hint==='object'&&'scope'in hint&&hint.scope==='entitlements')refresh();
    });
    socket.on('disconnect',()=>{
     if(!closed)reconnect=setTimeout(()=>void start(),1000);
    });
   }catch{/* The signed-in workspace still rechecks on focus and at the next cutoff. */}
  };
  void start();
  return()=>{closed=true;clearTimeout(reconnect);socket?.removeAllListeners();socket?.disconnect();};
 },[load,workspaceReady]);
 const nextTransition = context?.entitlements?.nextTransitionAt;
 useEffect(()=>{
  if(!nextTransition)return;
  const cutoff=Date.parse(nextTransition);
  let timer:number;
  const schedule=()=>{
   const remaining=cutoff-Date.now();
   if(remaining>0){
    timer=window.setTimeout(schedule,Math.min(remaining+100,2_147_483_647));
   }else if(client.current){
    void load(client.current,undefined,true);
   }
  };
  timer=window.setTimeout(schedule,0);
  return()=>window.clearTimeout(timer);
 },[load,nextTransition]);
 async function choose(id:string){
  const transport=client.current;if(!transport||!context)return;
  const current=++revision.current;loadingWorkspace.current=true;setBusy(true);setBranch(null);setError('');forget();
  try{
   const checked=await transport.branch(id);
   if(current!==revision.current)return;
   if(!validWorkspaceBranch(checked,context)||checked.id!==id)throw new WorkspaceError(t('Shop access could not be verified. Please try again.'),502);
   setBranch(checked);try{sessionStorage.setItem(workspaceBranchKey(context),checked.id);}catch{}
  }catch(cause){if(current===revision.current){setError(cause instanceof WorkspaceError?cause.message:t('Branch could not be selected. Please try again.'));if(cause instanceof WorkspaceError&&(cause.status===401||cause.status===403)){setContext(null);setBranches([]);setCursor(null);}}}
  finally{if(current===revision.current){loadingWorkspace.current=false;setBusy(false);}}
 }
 const canMedicine=!!context&&!!branch&&canWriteFeature(context.entitlements,'catalog')&&context.permissions.includes('medicine:read');
 const canInventory=!!context&&!!branch&&canWriteFeature(context.entitlements,'inventory')&&context.permissions.includes('stock:read');
 const canCatalog=canMedicine||canInventory;
 const canPos=!!context&&!!branch&&feature('pos');
 const entitlementState=context?.entitlements?.state;
 const noticeCutoff=entitlementState==='GRACE'?context?.entitlements?.graceEnd:entitlementState==='EXPIRED'?context?.entitlements?.periodEnd:null;
 const historicalReports=entitlementState==='EXPIRED'||entitlementState==='CANCELED';
 const canReports=!!context&&!!branch&&context.permissions.includes('report:read')&&(historicalReports||canWriteFeature(context.entitlements,'reports'));
 const canTeam=!!context?.allBranches&&(!!context.billingAccess||context.permissions.includes('user:read')||context.permissions.includes('role:read'));
 const has=(permission:string)=>!!context?.permissions.includes(permission);
 const navCandidates:[View,string,typeof LayoutDashboard,boolean][]=[
  ['dashboard','Dashboard',LayoutDashboard,!!branch],
  ['pos','Point of sale',ShoppingCart,canPos&&has('sale:create')&&has('medicine:read')],
  ['catalog','Medicine catalog',Pill,canMedicine],
  ['inventory','Inventory',PackageSearch,canInventory],
  ['stock-history','Stock history',Clock3,canInventory],
  ['purchases','Purchases',Truck,!!branch&&!!context&&canWriteFeature(context.entitlements,'purchases')&&(has('purchase:read')||has('purchase:create')||has('supplier:read'))],
  ['customers','Customers',UsersRound,!!branch&&has('customer:read')],
  ['sales','Sales history',ClipboardList,!!branch&&has('sale:read')],
  ['register','Cash register',Wallet,!!branch&&has('cash-register:read')],
  ['reports','Reports',ChartNoAxesCombined,canReports],
  ['hr','HR & attendance',UsersRound,!!branch&&hrKinds.some(k=>has(hrDefs[k].cap+':read'))],
  ['team','Team access',UsersRound,canTeam],
  ['billing','Subscription & billing',CreditCard,!!context&&hasBillingAccess(context)],
  ['media','Media library',Package,!!branch&&has('media:read')],
  ['settings','Settings',Settings2,!!context],
 ];
 const navItems=navCandidates.filter(item=>item[3]);
 const view=navItems.some(([id])=>id===activeNav)?activeNav:'dashboard';
 useEffect(()=>{if(!navLoading)return;const timer=window.setTimeout(()=>setNavLoading(false),350);return()=>window.clearTimeout(timer);},[activeNav,navLoading]);
 const navigate=(next:string)=>{if(navItems.some(([id])=>id===next)){if(view!==next)setNavLoading(true);setActiveNav(next as View);setMobileNav(false);window.scrollTo({top:0,behavior:'instant'});}};
 const navButtons=(ids:View[])=>navItems.filter(([id])=>ids.includes(id)).map(([id,label,Icon])=><button type="button" key={id} title={t(label)} className={`nav-link${view===id?' nav-link-active':''}`} aria-label={`${t('Go to')} ${t(label)}`} aria-current={view===id?'page':undefined} onClick={()=>navigate(id)}><Icon size={17}/><span>{t(label)}</span></button>);
 const initials=(user?.fullName??'Pharmacy').split(/\s+/).slice(0,2).map(name=>name.charAt(0).toUpperCase()).join('');
 return <section className={`app-frame tenant-workspace tenant-legacy-shell${sidebarCollapsed?' sidebar-collapsed':''}`} data-theme={theme} aria-label={t('Shop workspace')} aria-busy={busy}>
  <WorkspaceAppearance key={selected.tenant.id} tenantId={selected.tenant.id}/>
  {mobileNav&&<button type="button" className="sidebar-mobile-backdrop" aria-label={t('Close navigation')} onClick={()=>setMobileNav(false)}/>}
  <aside id="tenant-workspace-nav" className={`sidebar${mobileNav?' sidebar-mobile-open':''}`} aria-label={t('Shop navigation')}>
   <button type="button" className="brand" onClick={()=>navigate('dashboard')} aria-label={t('Home')}><span className="brand-mark"><Pill size={21}/></span><span className="brand-copy"><strong>Pharmacy</strong><small>CARE · CONTROL · CLARITY</small></span></button>
   {mobileNav&&<button className="sidebar-mobile-close" type="button" aria-label={t('Close navigation')} onClick={()=>setMobileNav(false)}><X size={18}/></button>}
   {context&&<button type="button" className="branch-switcher" onClick={()=>setSettings(true)} aria-label={t('Change branch')} title={t('Change branch')}><span className="branch-avatar">{selected.tenant.name.charAt(0).toUpperCase()}</span><span className="branch-name workspace-current-branch"><strong>{branch?.name??t('Choose a branch in workspace settings')}</strong><small>{selected.tenant.name}</small></span><ChevronDown size={15}/></button>}
   <nav className="side-navigation" aria-label={t('Shop navigation')}>
    <p className="nav-caption">{t('WORKSPACE')}</p>
    {navButtons(['dashboard'])}
    <p className="nav-caption nav-caption-spaced">{t('PHARMACY')}</p>
    {navButtons(['pos','catalog','inventory','stock-history','purchases','customers','sales','register','reports'])}
    <p className="nav-caption nav-caption-spaced">{t('MANAGEMENT')}</p>
    {navButtons(['hr','team','billing','media','settings'])}
   </nav>
   <div className="sidebar-bottom"><div className="sidebar-footer"><span className="online-dot"/>{t('Secure workspace')}</div></div>
  </aside>
  <div className="main-column">
   <header className="topbar"><div className="topbar-leading"><button type="button" className="topbar-menu-button" aria-label={mobileNav?t('Close navigation'):t('Menu')} title={t('Toggle sidebar')} aria-expanded={mobileNav} onClick={()=>{if(window.matchMedia('(max-width: 800px)').matches)setMobileNav(open=>!open);else setSidebarCollapsed(collapsed=>!collapsed);}}>{mobileNav?<X size={19}/>:sidebarCollapsed?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}</button><div className="breadcrumb"><span>{t('Workspace')}</span><span className="breadcrumb-slash">/</span><strong>{t(navItems.find(([id])=>id===view)?.[1]??'Dashboard')}</strong></div></div>
    <div className="topbar-actions"><button type="button" className="tenant-shop-switch shop-access-switch" onClick={onSwitchShop} aria-label={t('Switch shop')} title={t('Switch shop')}><Building2 size={16}/><span>{selected.tenant.name}</span><ChevronDown size={15}/></button>
     <label className="language-switcher"><span className="sr-only">{t('Language')}</span><select aria-label={t('Language')} value={language} onChange={e=>setLanguage(e.target.value as 'bn'|'en')}><option value="en">English</option><option value="bn">বাংলা</option></select></label>
     <button type="button" className="icon-button theme-toggle" aria-label={t(theme==='dark'?'Switch to light mode':'Switch to dark mode')} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
     <div className="topbar-divider"/>
     <div className="profile-menu-wrap" ref={profileMenuRef}><button type="button" className="profile-trigger" aria-expanded={profileOpen} aria-controls="tenant-profile-menu" onClick={()=>setProfileOpen(open=>!open)}><span className="user-avatar">{initials}</span><span className="user-menu-copy"><strong>{language==='bn'?user?.fullNameBangla||user?.fullName:user?.fullName}</strong><small>{context?.role.name??selected.role.name}</small></span><ChevronDown size={16} className={profileOpen?'profile-chevron is-open':'profile-chevron'}/></button>
      {profileOpen&&<div className="profile-dropdown" id="tenant-profile-menu"><div className="profile-dropdown-identity"><span className="user-avatar">{initials}</span><span><strong>{user?.fullName}</strong><small>{context?.role.name??selected.role.name}</small></span></div>
       <label className="tenant-profile-language">{t('Language')}<select aria-label={t('Language')} value={language} onChange={e=>setLanguage(e.target.value as 'bn'|'en')}><option value="en">English</option><option value="bn">বাংলা</option></select></label>
       <button type="button" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>} {t(theme==='dark'?'Switch to light mode':'Switch to dark mode')}</button>
       <button type="button" className="profile-signout" onClick={logout}><LogOut size={16}/>{t('Sign out')}</button>
      </div>}
     </div>
    </div>
   </header>
  <main className="workspace-content tenant-workspace-content" aria-busy={navLoading}>
  {navLoading&&<div className="tenant-tab-loading" role="status"><span className="tenant-tab-loading-spinner" aria-hidden="true"/>{t('Loading section…')}</div>}
  {!busy&&context&&!branch&&<div className="tenant-workspace-toolbar"><div><span>{t('Working branch')}</span><strong>{t('Choose a branch in workspace settings')}</strong></div><button type="button" aria-label={t('Workspace settings')} onClick={()=>setSettings(true)}><Settings2 size={17}/>{t('Change branch')}</button>{ownerTransferEnabled&&context.allBranches&&context.role.name==='Shop owner'&&
   <Link href={`/owner-self-service?shop=${encodeURIComponent(selected.tenant.id)}`}>{t('Shop ownership transfer')}</Link>}</div>}
  {!busy&&context&&branch&&view!=='dashboard'&&<div className="tenant-workspace-toolbar"><div><span>{t('Working branch')}</span><strong>{branch.name}</strong></div><button type="button" aria-label={t('Workspace settings')} onClick={()=>setSettings(true)}><Settings2 size={17}/>{t('Change branch')}</button>{ownerTransferEnabled&&context.allBranches&&context.role.name==='Shop owner'&&
   <Link href={`/owner-self-service?shop=${encodeURIComponent(selected.tenant.id)}`}>{t('Shop ownership transfer')}</Link>}</div>}
  {!busy&&context?.entitlements&&(!context.entitlements.operable||entitlementState==='GRACE')&&<div className="shop-preview-notice tenant-expiry-notice" role="status">
   <span>{t(entitlementState==='GRACE'?'The subscription is in its grace period.':entitlementState==='EXPIRED'?'Subscription expired. Authorized records are read-only.':entitlementState==='CANCELED'?'Subscription canceled. Authorized records are read-only.':entitlementState==='PENDING_PAYMENT'?'Payment verification and settlement are pending.':'Shop tools are read-only. Review the billing agreement to restore access.')}</span>
   {noticeCutoff&&<time dateTime={noticeCutoff}>
    {t(entitlementState==='GRACE'?'Grace period ends':'Subscription ended')}{' '}
    {new Date(noticeCutoff).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})}
   </time>}
   {hasBillingAccess(context)&&<button type="button" onClick={()=>{posOpen.current=true;setBilling(true);}}>{t(context.billingAccess||context.billingCapabilities?.includes('billing:request')?'Renew subscription':'Review subscription')}</button>}
  </div>}
  {error&&!settings&&<div role="alert" className="shop-access-error"><p>{t(error)}</p><button type="button" disabled={busy} onClick={()=>{if(client.current)void load(client.current);}}>{t('Retry')}</button></div>}
  {busy&&<DataSkeleton variant="form" rows={2}>{t('Loading workspace…')}</DataSkeleton>}
  {!busy&&context&&!branch&&<div className="tenant-feature-empty"><h2>{t('Choose a branch')}</h2><p>{t('Select an active branch before opening shop tools.')}</p><button onClick={()=>setSettings(true)}>{t('Choose a branch in workspace settings')}</button></div>}
  {!busy&&context&&branch&&<>
   {view==='dashboard'&&<TenantDashboard key={`dashboard:${branch.id}`} context={context} branch={branch} onNavigate={navigate}/>}
   {view!=='dashboard'&&<header className="tenant-module-heading"><div><span>{t('SHOP WORKSPACE')}</span><h2>{t(navItems.find(([id])=>id===view)?.[1]??'Dashboard')}</h2><p>{selected.tenant.name} · {branch.name}</p></div></header>}
   {['catalog','inventory','stock-history'].includes(view)&&canCatalog&&<TenantCatalog key={`${view}:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} initialTab={view==='catalog'?'medicines':view==='stock-history'?'history':'stocks'} writesEnabled={feature('catalog')&&feature('inventory')}/>}
   {view==='purchases'&&<TenantPurchases context={context} branch={branch} writesEnabled={feature('purchases')} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='pos'&&<TenantPos key={`pos:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}} onLeave={()=>navigate('dashboard')}/>}
   {view==='customers'&&<CustomerWorkspace key={`customers:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('customers')} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='sales'&&<SalesWorkspace key={`sales:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='register'&&<div className="tenant-module-launch"><p>{t('Open, review and close your current cash register session.')}</p><RegisterWorkspace key={`register:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')}/></div>}
   {view==='reports'&&<TenantReports key={`reports:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='hr'&&<TenantHrWorkspace key={`hr:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('hr')} teamWritesEnabled={feature('team')} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='team'&&<><div className="tenant-inline-toolbar"><p>{t('Invite team members, review roles, and assign shop or branch access.')}</p><button type="button" onClick={()=>{posOpen.current=true;setTeam(true);}}>{t('Team access')}</button></div>{!team&&<TeamWorkspace key={`team-inline:${selected.tenant.id}`} context={context} writesEnabled={feature('team')} recoveryEnabled={writesEnabled} inline onClose={()=>{}}/>}</>}
   {view==='billing'&&<><div className="tenant-inline-toolbar"><p>{t('Review subscription terms, invoices, payment status, and billing requests.')}</p><button type="button" onClick={()=>{posOpen.current=true;setBilling(true);}}>{t('Shop subscription & billing')}</button></div>{!billing&&<ShopBillingPortal key={`billing-inline:${selected.tenant.id}`} tenantId={selected.tenant.id} writesEnabled={writesEnabled} inline onClose={()=>{}}/>}</>}
   {view==='media'&&<><div className="tenant-inline-toolbar"><p>{t('Search, preview, and organize private files for this branch.')}</p><button type="button" onClick={()=>{posOpen.current=true;setMedia(true);}}>{t('Media library')}</button></div>{!media&&<MediaLibrary key={`media-inline:${selected.tenant.id}:${branch.id}`} context={context} branch={branch} writesEnabled={feature('communications')} recoveryEnabled={writesEnabled} inline onClose={()=>{}}/>}</>}
   {view==='settings'&&<div className="tenant-settings-view"><section className="tenant-settings-panel"><h3>{t('Shop settings')}</h3><div className="tenant-settings-summary"><span>{t('Working branch')}: <strong>{branch.name}</strong></span><button onClick={()=>setSettings(true)}>{t('Change branch')}</button>{ownerTransferEnabled&&context.allBranches&&context.role.name==='Shop owner'&&
   <Link href={`/owner-self-service?shop=${encodeURIComponent(selected.tenant.id)}`}>{t('Shop ownership transfer')}</Link>}</div>{context.entitlements&&<p>{t('Branches')}: {context.entitlements.usage.branches} / {context.entitlements.limits.branches??t('Unlimited')} · {t('Team seats')}: {context.entitlements.usage.seats} / {context.entitlements.limits.seats??t('Unlimited')}</p>}<div className="workspace-access"><h3>{t('Available access')}</h3><ul>{accessLabels.filter(([key])=>context.permissions.includes(key)).map(([key,label])=><li key={key}>{t(label)}</li>)}</ul></div></section>{context.allBranches&&has('settings:read')&&<div className="tenant-workspace-appearance-section"><TenantCustomizationEditor key={selected.tenant.id} tenantId={selected.tenant.id} canUpdate={feature('customization')&&has('settings:update')} busy={busy} onNotice={()=>{}} onError={setError}/></div>}</div>}
  </>}
  {team&&context?.allBranches&&<TeamWorkspace key={`team:${selected.tenant.id}`} context={context} writesEnabled={feature('team')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setTeam(false);if(client.current)void load(client.current);}}/>}
  {billing&&context&&hasBillingAccess(context)&&<ShopBillingPortal key={`billing:${selected.tenant.id}`} tenantId={selected.tenant.id} writesEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setBilling(false);if(client.current)void load(client.current);}}/>}
  {media&&context&&branch&&context.permissions.includes('media:read')&&<MediaLibrary key={`media:${selected.tenant.id}:${branch.id}`} context={context} branch={branch} writesEnabled={feature('communications')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setMedia(false);if(client.current)void load(client.current);}}/>}
  {settings&&<BranchSettings error={error} branches={branches} branch={branch} busy={busy} hasMore={!!cursor} canChoose={!!context} onChoose={choose} onMore={()=>{if(client.current&&cursor)void load(client.current,cursor);}} onClose={()=>setSettings(false)}/>}
  </main><footer className="workspace-footer"><span>{t('Pharmacy POS')}</span><span>{t('Secure workspace · Asia/Dhaka')}</span></footer></div>
 </section>;
}
function BranchSettings({error,branches,branch,busy,hasMore,canChoose,onChoose,onMore,onClose}:{error:string;branches:WorkspaceBranch[];branch:WorkspaceBranch|null;busy:boolean;hasMore:boolean;canChoose:boolean;onChoose:(id:string)=>Promise<void>;onMore:()=>void;onClose:()=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
 return <dialog ref={dialog} className="workspace-branch-dialog" aria-labelledby="workspace-branch-title" onCancel={onClose} onClose={()=>{if(!dialog.current?.open)onClose();}} onClick={event=>{if(event.target!==event.currentTarget)return;const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}>
  <header><h2 id="workspace-branch-title">{t('Workspace settings')}</h2><button type="button" aria-label={t('Close')} onClick={onClose}><X size={18}/></button></header>
  <label className="workspace-branch-field"><span>{t('Working branch')}</span><Select aria-label={t('Shop working branch')} value={branch?.id??''} disabled={busy||!canChoose||!branches.length} onChange={event=>{if(event.target.value)void onChoose(event.target.value);}}><option value="">{t('Select a branch')}</option>{branches.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Select></label>
  <p>{t('Only active branches assigned to this shop are available.')}</p>
  {error&&<div className="shop-access-error" role="alert">{t(error)}</div>}
  {!branches.length&&!busy&&<p role="status">{t('No active branches available. Contact your administrator.')}</p>}
  {busy&&<p role="status">{t('Verifying access…')}</p>}
  {hasMore&&<button type="button" disabled={busy} onClick={onMore}>{t('Load more branches')}</button>}
  <button type="button" className="workspace-branch-done" onClick={onClose}>{t('Done')}</button>
 </dialog>;
}
