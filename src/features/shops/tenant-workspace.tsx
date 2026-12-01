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
import { Bell,Building2,ChartNoAxesCombined,ChevronDown,ClipboardList,Clock3,CornerDownLeft,CreditCard,LayoutDashboard,LogOut,Moon,Package,PackageSearch,PanelLeftClose,PanelLeftOpen,Pill,Search,Settings2,ShoppingCart,Sun,Truck,UsersRound,Wallet,X } from 'lucide-react';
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
import {TenantMedicineMaster} from './medicine-master-access';
import {BookOpenCheck} from 'lucide-react';
import {ShopNotifications} from './shop-notifications';
import {ShopProfile} from './shop-profile';
import {ShopTax} from './shop-tax';
import {ShopFinance} from './shop-finance';
import {RegisterWorkspace} from './register-workspace';
import {TenantPos,DiscardCartDialog} from './tenant-pos';
import {CustomerWorkspace} from './customer-workspace';
import {SalesManager,SalesWorkspace} from './sales-workspace';
import {TenantReports} from './tenant-reports';
import {WorkspaceAppearance} from './workspace-appearance';
import {TenantCustomizationEditor} from '../admin/tenant-customization-editor';
import {TenantDashboard} from './tenant-dashboard';
import {TenantPurchases} from './tenant-purchases';
import './shop-experience.css';

const accessLabels=[['medicine:read','Medicine catalog'],['stock:read','Inventory'],['sale:read','Sales history'],['report:read','Reports'],['account:read','Finance']] as const;
type View='dashboard'|'catalog'|'medicine-reference'|'inventory'|'stock-history'|'purchases'|'pos'|'customers'|'sales'|'finance'|'register'|'reports'|'hr'|'team'|'billing'|'media'|'notifications'|'settings';
type Client=ReturnType<typeof createWorkspaceClient>;
type DetailParam='sale'|'medicine'|'purchase'|'customer';
const detailParamForView:(view:View)=>DetailParam|null=(view)=>view==='sales'?'sale':view==='catalog'||view==='inventory'||view==='stock-history'?'medicine':view==='purchases'?'purchase':view==='customers'?'customer':null;
const validViews:View[]=['dashboard','catalog','medicine-reference','inventory','stock-history','purchases','pos','customers','sales','finance','register','reports','hr','team','billing','media','notifications','settings'];
function readWorkspaceUrl():{view:View;detailId:string|null}{
 try{const params=new URLSearchParams(window.location.search);
  const rawView=params.get('view');
  const view=rawView&&(validViews as string[]).includes(rawView)?rawView as View:'dashboard';
  const param=detailParamForView(view);
  const rawId=param?params.get(param):null;
  const detailId=rawId&&/^[A-Za-z0-9_-]{1,128}$/.test(rawId)?rawId:null;
  return {view,detailId};
 }catch{return {view:'dashboard',detailId:null};}
}
export function TenantWorkspace({selected,writesEnabled=false,ownerTransferEnabled=false,onSwitchShop}:{selected:ShopContext;writesEnabled?:boolean;ownerTransferEnabled?:boolean;onSwitchShop:()=>void}){
 const [pendingSalesOpen,setPendingSalesOpen]=useState(false);
 const {language,setLanguage,t}=useLanguage(),{resolvedTheme:theme,setTheme}=useTheme(),{user,logout}=useAuth();
 const [sidebarCollapsed,setSidebarCollapsed]=useBrowserPreference<boolean>('pharmacy.sidebar-collapsed',false);
 const [profileOpen,setProfileOpen]=useState(false),profileMenuRef=useRef<HTMLDivElement>(null);
 const [quickSearchOpen,setQuickSearchOpen]=useState(false),[quickSearch,setQuickSearch]=useState(''),[quickSelected,setQuickSelected]=useState(0);
 const quickSearchDialog=useRef<HTMLDialogElement>(null),quickSearchInput=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const shortcut=(event:KeyboardEvent)=>{
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
    // The cashier has its own Ctrl+K medicine search; never steal that focus.
    if(event.target instanceof Element&&event.target.closest('.tenant-pos-screen'))return;
    event.preventDefault();setQuickSearch('');setQuickSelected(0);setQuickSearchOpen(true);
   }
  };
  document.addEventListener('keydown',shortcut);
  return()=>document.removeEventListener('keydown',shortcut);
 },[]);
 useEffect(()=>{
  const node=quickSearchDialog.current;
  if(!node)return;
  if(quickSearchOpen){if(!node.open)node.showModal();quickSearchInput.current?.focus();}
  else if(node.open)node.close();
 },[quickSearchOpen]);
 useEffect(()=>{
  if(!quickSearchOpen)return;
  quickSearchDialog.current?.querySelector<HTMLElement>('.shop-command-results button[data-active="true"]')?.scrollIntoView({block:'nearest'});
 },[quickSearchOpen,quickSelected,quickSearch]);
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
 const [detailId,setDetailId]=useState<string|null>(null),[pendingAction,setPendingAction]=useState<{kind:'nav';view:View}|{kind:'branch';id:string}|null>(null),[posCounts,setPosCounts]=useState({items:0,held:0}),[urlReady,setUrlReady]=useState(false);
 const client=useRef<Client|null>(null),revision=useRef(0),posOpen=useRef(false),loadingWorkspace=useRef(true),posExitBypass=useRef(false),urlInitDone=useRef(false);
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
 useEffect(()=>{if(urlInitDone.current)return;urlInitDone.current=true;const next=readWorkspaceUrl();setActiveNav(next.view);setDetailId(next.detailId);},[]);
 useEffect(()=>{
  function onPopState(){const next=readWorkspaceUrl();setActiveNav(next.view);setDetailId(next.detailId);}
  window.addEventListener('popstate',onPopState);
  return()=>window.removeEventListener('popstate',onPopState);
 },[]);
 useEffect(()=>{if(!busy&&context)setUrlReady(true);},[busy,context]);
 const handleCartCounts=useCallback((items:number,held:number)=>{setPosCounts(prev=>prev.items===items&&prev.held===held?prev:{items,held});},[]);
 const handleDetailChange=useCallback((id:string|null)=>{setDetailId(id);},[]);
 const clearPosStorage=()=>{try{if(context&&branch)sessionStorage.removeItem(`pharmacy.pos.cart:${context.tenant.id}:${context.userId}:${branch.id}`);}catch{}};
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
   setBranch(checked);setDetailId(null);try{sessionStorage.setItem(workspaceBranchKey(context),checked.id);}catch{}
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
  ['medicine-reference','Medicine Reference',BookOpenCheck,!!branch&&has('medicine:read')],
  ['inventory','Inventory',PackageSearch,canInventory],
  ['stock-history','Stock history',Clock3,canInventory],
  ['purchases','Purchases',Truck,!!branch&&!!context&&canWriteFeature(context.entitlements,'purchases')&&(has('purchase:read')||has('purchase:create')||has('supplier:read'))],
  ['customers','Customers',UsersRound,!!branch&&has('customer:read')],
  ['sales','Sales history',ClipboardList,!!branch&&has('sale:read')],
  ['finance','Finance',Wallet,!!branch&&(has('transaction:read')||!!context?.allBranches&&has('account:read'))],
  ['register','Cash register',Wallet,!!branch&&has('cash-register:read')],
  ['reports','Reports',ChartNoAxesCombined,canReports],
  ['hr','HR & attendance',UsersRound,!!branch&&hrKinds.some(k=>has(hrDefs[k].cap+':read'))],
  ['team','Team access',UsersRound,canTeam],
  ['billing','Subscription & billing',CreditCard,!!context&&hasBillingAccess(context)],
  ['notifications','Notifications',ClipboardList,has('notification:read')],
  ['media','Media library',Package,!!branch&&has('media:read')],
  ['settings','Settings',Settings2,!!context],
 ];
 const navItems=navCandidates.filter(item=>item[3]);
 const quickResults=navItems.filter(([,label])=>t(label).toLocaleLowerCase().includes(quickSearch.trim().toLocaleLowerCase()));
 const view=navItems.some(([id])=>id===activeNav)?activeNav:'dashboard';
 useEffect(()=>{
  if(!urlReady)return;
  const params=new URLSearchParams(window.location.search);
  if(view==='dashboard')params.delete('view');else params.set('view',view);
  const param=detailParamForView(view);
  (['sale','medicine','purchase','customer'] as const).forEach(key=>{if(key!==param)params.delete(key);});
  if(param){if(detailId)params.set(param,detailId);else params.delete(param);}
  const next=params.toString(),current=window.location.search.replace(/^\?/,'');
  if(next!==current)window.history.replaceState(window.history.state,'',next?`${window.location.pathname}?${next}${window.location.hash}`:`${window.location.pathname}${window.location.hash}`);
 },[urlReady,view,detailId]);
 useEffect(()=>{if(!navLoading)return;const timer=window.setTimeout(()=>setNavLoading(false),350);return()=>window.clearTimeout(timer);},[activeNav,navLoading]);
 const doNavigate=(next:View)=>{if(view!==next)setNavLoading(true);setActiveNav(next);setDetailId(null);setMobileNav(false);window.scrollTo({top:0,behavior:'instant'});};
 const navigate=(next:string)=>{if(!navItems.some(([id])=>id===next))return;const target=next as View;
  if(posExitBypass.current){posExitBypass.current=false;setPosCounts({items:0,held:0});doNavigate(target);return;}
  if(view==='pos'&&(posCounts.items>0||posCounts.held>0)&&target!=='pos'){setPendingAction({kind:'nav',view:target});return;}
  doNavigate(target);};
 function discardPendingAction(){const action=pendingAction;setPendingAction(null);if(!action)return;clearPosStorage();setPosCounts({items:0,held:0});if(action.kind==='nav')doNavigate(action.view);else void choose(action.id);}
 async function chooseGuarded(id:string){if(view==='pos'&&(posCounts.items>0||posCounts.held>0)&&branch?.id!==id){setPendingAction({kind:'branch',id});return;}await choose(id);}
 const navButtons=(ids:View[])=>navItems.filter(([id])=>ids.includes(id)).map(([id,label,Icon])=><button type="button" key={id} title={t(label)} className={`nav-link${view===id?' nav-link-active':''}`} aria-label={`${t('Go to')} ${t(label)}`} aria-current={view===id?'page':undefined} onClick={()=>navigate(id)}><Icon size={17}/><span>{t(label)}</span></button>);
 const initials=(user?.fullName??'Pharmacy').split(/\s+/).slice(0,2).map(name=>name.charAt(0).toUpperCase()).join('');
 return <section className={`app-frame tenant-workspace tenant-legacy-shell${sidebarCollapsed?' sidebar-collapsed':''}`} data-theme={theme} aria-label={t('Shop workspace')} aria-busy={busy}>
  <WorkspaceAppearance key={selected.tenant.id} tenantId={selected.tenant.id}/>
  {mobileNav&&<button type="button" className="sidebar-mobile-backdrop" aria-label={t('Close navigation')} onClick={()=>setMobileNav(false)}/>}
  <aside id="tenant-workspace-nav" className={`sidebar${mobileNav?' sidebar-mobile-open':''}`} aria-label={t('Shop navigation')}>
   <button type="button" className="brand" onClick={()=>navigate('dashboard')} aria-label={t('Home')}><span className="brand-mark"><Pill size={21}/></span><span className="brand-copy"><strong>pharma<span>cloud</span></strong><small>SHOP WORKSPACE</small></span></button>
   {mobileNav&&<button className="sidebar-mobile-close" type="button" aria-label={t('Close navigation')} onClick={()=>setMobileNav(false)}><X size={18}/></button>}
   <button type="button" className="shop-workspace-switch" onClick={onSwitchShop} title={t('Switch shop')} aria-label={t('Switch shop')}><Building2 size={18}/><span><strong>{context?.tenant.name??selected.tenant.name}</strong><small>{t('Shop workspace')} · {branch?.name??t('Choose a branch')}</small></span><ChevronDown size={16}/></button>
   <nav className="side-navigation" aria-label={t('Shop navigation')}>
    <p className="nav-caption">{t('OVERVIEW')}</p>
    {navButtons(['dashboard'])}
    <p className="nav-caption nav-caption-spaced">{t('OPERATIONS')}</p>
    {navButtons(['pos','catalog','medicine-reference','inventory','stock-history','purchases','customers','sales','finance','register','reports'])}
    <p className="nav-caption nav-caption-spaced">{t('MANAGEMENT')}</p>
    {navButtons(['hr','team','billing','notifications','media','settings'])}
   </nav>
   <div className="sidebar-bottom"><div className="sidebar-footer"><span className="online-dot"/>{t('Secure workspace')}</div><div className="shop-sidebar-user"><span className="user-avatar">{initials}</span><span><strong>{user?.fullName??t('Shop owner')}</strong><small>{context?.role.name??selected.role.name}</small></span>{navItems.some(([id])=>id==='settings')&&<button type="button" title={t('Settings')} aria-label={t('Settings')} onClick={()=>navigate('settings')}><Settings2 size={17}/></button>}</div></div>
  </aside>
  <div className="main-column">
   <header className="topbar"><div className="topbar-leading"><button type="button" className="topbar-menu-button" aria-label={mobileNav?t('Close navigation'):t('Menu')} title={t('Toggle sidebar')} aria-expanded={mobileNav} onClick={()=>{if(window.matchMedia('(max-width: 800px)').matches)setMobileNav(open=>!open);else setSidebarCollapsed(collapsed=>!collapsed);}}>{mobileNav?<X size={19}/>:sidebarCollapsed?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}</button><div className="breadcrumb"><span>{t('Workspace')}</span><span className="breadcrumb-slash">/</span><strong>{t(navItems.find(([id])=>id===view)?.[1]??'Dashboard')}</strong></div></div>
    <div className="topbar-actions"><button type="button" className="shop-quick-search-button" onClick={()=>{setQuickSearch('');setQuickSelected(0);setQuickSearchOpen(true);}} aria-label={t('Search shop pages')} title={t('Search shop pages')}><Search size={17}/><span>{t('Search pages…')}</span><kbd>Ctrl K</kbd></button><button type="button" className="tenant-shop-switch shop-access-switch" onClick={()=>setSettings(true)} aria-label={t('Working branch')} title={t('Change branch')}><Building2 size={16}/><span>{branch?.name??t('Choose a branch')}</span><ChevronDown size={15}/></button>
     <div className="topbar-divider"/>
     {navItems.some(([id])=>id==='notifications')&&<button type="button" className="shop-topbar-notifications" aria-label={t('Notifications')} title={t('Notifications')} onClick={()=>navigate('notifications')}><Bell size={19}/></button>}
     <div className="profile-menu-wrap" ref={profileMenuRef}><button type="button" className="profile-trigger" aria-label={t('Profile')} aria-expanded={profileOpen} aria-controls="tenant-profile-menu" onClick={()=>setProfileOpen(open=>!open)}><span className="user-avatar">{initials}</span><span className="user-menu-copy"><strong>{language==='bn'?user?.fullNameBangla||user?.fullName:user?.fullName}</strong><small>{context?.role.name??selected.role.name}</small></span><ChevronDown size={16} className={profileOpen?'profile-chevron is-open':'profile-chevron'}/></button>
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
  {!busy&&context&&!branch&&view!=='settings'&&<div className="tenant-feature-empty"><h2>{t('Choose a branch')}</h2><p>{t('Select an active branch before opening shop tools.')}</p><button onClick={()=>navigate('settings')}>{t('Choose a branch in workspace settings')}</button></div>}
   {!busy&&context&&view==='settings'&&<div className="tenant-settings-view">
    <header className="tenant-settings-intro">
     <div><span>{t('SHOP CONFIGURATION')}</span><h2>{t('Settings')}</h2><p>{t('Manage your workspace, shop identity, checkout tax and appearance in one place.')}</p></div>
     <nav aria-label={t('Settings sections')}>
      <a href="#shop-settings-workspace">{t('Workspace')}</a>
      {context.allBranches&&context.role.name==='Shop owner'&&has('settings:read')&&<a href="#shop-settings-profile">{t('Shop profile')}</a>}
      {context.allBranches&&has('settings:read')&&<><a href="#shop-settings-tax">{t('Tax & VAT')}</a><a href="#shop-settings-appearance">{t('Appearance')}</a></>}
     </nav>
    </header>
    <section className="tenant-settings-panel tenant-settings-workspace" id="shop-settings-workspace" aria-label={t('Workspace & access')}>
     <div className="tenant-settings-section-heading"><div><h3>{t('Workspace & access')}</h3><p>{t('Choose the branch used by your day-to-day tools and review your assigned access.')}</p></div></div>
     <div className="tenant-settings-workspace-grid">
      <div className="tenant-settings-workspace-card workspace-current-branch"><span>{t('Working branch')}</span><strong>{branch?.name??t('Choose a branch')}</strong><button type="button" onClick={()=>setSettings(true)}>{t('Change branch')}</button></div>
      {context.entitlements&&<div className="tenant-settings-workspace-card"><span>{t('Plan capacity')}</span><div className="tenant-settings-usage"><div><strong>{context.entitlements.usage.branches}</strong><small>{t('Branches')} / {context.entitlements.limits.branches??t('Unlimited')}</small></div><div><strong>{context.entitlements.usage.seats}</strong><small>{t('Team seats')} / {context.entitlements.limits.seats??t('Unlimited')}</small></div></div></div>}
     </div>
     <details className="tenant-settings-access-details"><summary>{t('Available access')} · {accessLabels.filter(([key])=>context.permissions.includes(key)).length}</summary><div className="workspace-access"><ul>{accessLabels.filter(([key])=>context.permissions.includes(key)).map(([key,label])=><li key={key}>{t(label)}</li>)}</ul></div></details>
     {ownerTransferEnabled&&context.allBranches&&context.role.name==='Shop owner'&&<div className="tenant-settings-owner-link"><div><strong>{t('Shop ownership')}</strong><p>{t('Ownership transfer requires separate identity verification and review.')}</p></div><Link href={`/owner-self-service?shop=${encodeURIComponent(selected.tenant.id)}`}>{t('Shop ownership transfer')}</Link></div>}
    </section>
    {context.allBranches&&context.role.name==='Shop owner'&&has('settings:read')&&<div id="shop-settings-profile" className="tenant-settings-section"><ShopProfile key={context.tenant.id} tenantId={context.tenant.id} canEdit={writesEnabled&&!!context.entitlements?.operable&&has('settings:update')} canUpload={feature('communications')&&has('media:create')} onSaved={name=>setContext(current=>current?{...current,tenant:{...current.tenant,name}}:current)}/></div>}
    {context.allBranches&&has('settings:read')&&<div id="shop-settings-tax" className="tenant-settings-section"><ShopTax key={`tax:${context.tenant.id}`} tenantId={context.tenant.id} canEdit={writesEnabled&&!!context.entitlements?.operable&&has('settings:update')}/></div>}
    {context.allBranches&&has('settings:read')&&<div id="shop-settings-appearance" className="tenant-workspace-appearance-section tenant-settings-section"><TenantCustomizationEditor key={selected.tenant.id} tenantId={selected.tenant.id} canUpdate={feature('customization')&&has('settings:update')} busy={busy} onNotice={()=>{}} onError={setError}/></div>}
   </div>}
  {!busy&&context&&branch&&<>
   {view==='dashboard'&&<TenantDashboard key={`dashboard:${branch.id}`} context={context} branch={branch} onNavigate={navigate}/>}
   {['catalog','inventory','stock-history'].includes(view)&&canCatalog&&<TenantCatalog key={`${view}:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} initialTab={view==='catalog'?'medicines':view==='stock-history'?'history':'stocks'} writesEnabled={feature('catalog')&&feature('inventory')} detailId={detailId} onDetailChange={handleDetailChange}/>}
   {view==='medicine-reference'&&<TenantMedicineMaster key={context.tenant.id} tenantId={context.tenant.id} canRequest={writesEnabled&&context.allBranches&&context.role.name==='Shop owner'}/>}
   {view==='purchases'&&<TenantPurchases context={context} branch={branch} writesEnabled={feature('purchases')} onOpenChange={open=>{posOpen.current=open;}} detailId={detailId} onDetailChange={handleDetailChange}/>}
   {view==='pos'&&<TenantPos key={`pos:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}} onCartCounts={handleCartCounts} onLeave={()=>{posExitBypass.current=true;navigate('dashboard');}} onResume={context.permissions.includes('sale:read')?()=>{posOpen.current=true;setPendingSalesOpen(true);}:undefined}/>}
   {view==='pos'&&pendingSalesOpen&&<SalesManager context={context} branch={branch} writesEnabled={feature('pos')} duesOnly={false} pendingOnly onClose={()=>{setPendingSalesOpen(false);posOpen.current=false;}}/>}
   {view==='customers'&&<CustomerWorkspace key={`customers:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('customers')} onOpenChange={open=>{posOpen.current=open;}} detailId={detailId} onDetailChange={handleDetailChange}/>}
   {view==='sales'&&<SalesWorkspace key={`sales:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}} detailId={detailId} onDetailChange={handleDetailChange}/>}
   {view==='finance'&&<ShopFinance key={`finance:${context.tenant.id}:${branch.id}:${context.permissions.join(',')}`} context={context} branchId={branch.id} writesEnabled={feature('finance')} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='register'&&<div className="tenant-module-launch"><p>{t('Open, review and close your current cash register session.')}</p><RegisterWorkspace key={`register:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')}/></div>}
   {view==='reports'&&<TenantReports key={`reports:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='hr'&&<TenantHrWorkspace key={`hr:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('hr')} teamWritesEnabled={feature('team')} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='team'&&<><div className="tenant-inline-toolbar"><p>{t('Invite team members, review roles, and assign shop or branch access.')}</p><button type="button" onClick={()=>{posOpen.current=true;setTeam(true);}}>{t('Team access')}</button></div>{!team&&<TeamWorkspace key={`team-inline:${selected.tenant.id}`} context={context} writesEnabled={feature('team')} recoveryEnabled={writesEnabled} inline onClose={()=>{}}/>}</>}
   {view==='billing'&&<><div className="tenant-inline-toolbar"><p>{t('Review subscription terms, invoices, payment status, and billing requests.')}</p><button type="button" onClick={()=>{posOpen.current=true;setBilling(true);}}>{t('Shop subscription & billing')}</button></div>{!billing&&<ShopBillingPortal key={`billing-inline:${selected.tenant.id}`} tenantId={selected.tenant.id} writesEnabled={writesEnabled} inline onClose={()=>{}}/>}</>}
   {view==='notifications'&&<ShopNotifications key={`notifications:${context.tenant.id}:${context.userId}:${branch.id}`} context={context}/>}
   {view==='media'&&<><div className="tenant-inline-toolbar"><p>{t('Search, preview, and organize private files for this branch.')}</p><button type="button" onClick={()=>{posOpen.current=true;setMedia(true);}}>{t('Media library')}</button></div>{!media&&<MediaLibrary key={`media-inline:${selected.tenant.id}:${branch.id}`} context={context} branch={branch} writesEnabled={feature('communications')} recoveryEnabled={writesEnabled} inline onClose={()=>{}}/>}</>}

  </>}
  {team&&context?.allBranches&&<TeamWorkspace key={`team:${selected.tenant.id}`} context={context} writesEnabled={feature('team')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setTeam(false);if(client.current)void load(client.current);}}/>}
  {billing&&context&&hasBillingAccess(context)&&<ShopBillingPortal key={`billing:${selected.tenant.id}`} tenantId={selected.tenant.id} writesEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setBilling(false);if(client.current)void load(client.current);}}/>}
  {media&&context&&branch&&context.permissions.includes('media:read')&&<MediaLibrary key={`media:${selected.tenant.id}:${branch.id}`} context={context} branch={branch} writesEnabled={feature('communications')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setMedia(false);if(client.current)void load(client.current);}}/>}
  {settings&&<BranchSettings error={error} branches={branches} branch={branch} busy={busy} hasMore={!!cursor} canChoose={!!context} onChoose={chooseGuarded} onMore={()=>{if(client.current&&cursor)void load(client.current,cursor);}} onClose={()=>setSettings(false)}/>}
  {pendingAction&&<DiscardCartDialog items={posCounts.items} held={posCounts.held} onKeep={()=>setPendingAction(null)} onDiscard={discardPendingAction}/>}
  <dialog ref={quickSearchDialog} className="shop-command-dialog" aria-label={t('Search shop pages')} onCancel={event=>{event.preventDefault();setQuickSearchOpen(false);}} onClick={event=>{if(event.target===event.currentTarget)setQuickSearchOpen(false);}}>
   <header><div className="shop-command-heading"><span className="shop-command-heading-icon"><Search size={20}/></span><div><h2>{t('Quick navigation')}</h2><p>{t('Find any available shop workspace')}</p></div></div><button type="button" aria-label={t('Close')} onClick={()=>setQuickSearchOpen(false)}><X size={19}/></button></header>
   <label className="shop-command-input"><Search size={19}/><input ref={quickSearchInput} value={quickSearch} onChange={event=>{setQuickSearch(event.target.value);setQuickSelected(0);}} maxLength={100} placeholder={t('Search pages…')} aria-controls="shop-command-results" onKeyDown={event=>{
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();setQuickSelected(index=>Math.max(0,Math.min(quickResults.length-1,index+(event.key==='ArrowDown'?1:-1))));}
    if(event.key==='Enter'&&quickResults.length){event.preventDefault();setQuickSearchOpen(false);navigate(quickResults[Math.min(quickSelected,quickResults.length-1)][0]);}
   }}/><kbd>Esc</kbd></label>
   <div className="shop-command-results" id="shop-command-results"><div className="shop-command-list-label"><span>{t('Available pages')}</span><span>{quickResults.length}</span></div>{quickResults.map(([id,label,Icon],index)=><button type="button" key={id} data-active={index===quickSelected||undefined} onMouseEnter={()=>setQuickSelected(index)} onClick={()=>{setQuickSearchOpen(false);navigate(id);}}><span className="shop-command-result-icon"><Icon size={18}/></span><span className="shop-command-result-name">{t(label)}</span>{index===quickSelected&&<CornerDownLeft size={15} className="shop-command-result-enter"/>}</button>)}{!quickResults.length&&<p role="status">{t('No matching pages')}</p>}</div>
   <footer><span>{t('Available pages are based on your permissions and subscription.')}</span><span className="shop-command-help"><kbd>↑↓</kbd> {t('Navigate')} <kbd>↵</kbd> {t('Open')} <kbd>Esc</kbd> {t('Close')}</span></footer>
  </dialog>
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
