"use client";
import {hasBillingAccess} from './billing-access-policy';
import {canWriteFeature} from './entitlement-policy';
import {ShopBillingPortal} from './billing-portal';
import {MediaLibrary} from './media-library';
import {hrKinds,hrDefs} from './hr-contract';
import {TenantHrWorkspace} from './tenant-hr';
import {TeamWorkspace} from './team-workspace';
import { useCallback,useEffect,useRef,useState } from 'react';
import { Building2,ChartNoAxesCombined,ClipboardList,Clock3,CreditCard,LayoutDashboard,Menu,Package,PackageSearch,Pill,Settings2,ShoppingCart,Truck,UsersRound,Wallet,X } from 'lucide-react';
import { Select } from '@/components/ui/select';
import { DataSkeleton } from '@/components/ui/skeleton';
import { useLanguage } from '@/lib/i18n/language-provider';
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
export function TenantWorkspace({selected,writesEnabled=false}:{selected:ShopContext;writesEnabled?:boolean}){
 const {t}=useLanguage();
 const feature=(key:Parameters<typeof canWriteFeature>[1])=>writesEnabled&&canWriteFeature(context?.entitlements,key);
 const [context,setContext]=useState<WorkspaceBootstrap|null>(null),[branches,setBranches]=useState<WorkspaceBranch[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [branch,setBranch]=useState<WorkspaceBranch|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[settings,setSettings]=useState(false),[billing,setBilling]=useState(false),[media,setMedia]=useState(false),[team,setTeam]=useState(false);
 const [activeNav,setActiveNav]=useState<View>('dashboard'),[mobileNav,setMobileNav]=useState(false);
 const client=useRef<Client|null>(null),revision=useRef(0),posOpen=useRef(false);
 const invalidate=useCallback(()=>{revision.current++;},[]);
 const forget=useCallback(()=>{try{sessionStorage.removeItem(workspaceBranchKey(selected));}catch{}},[selected]);
 const load=useCallback(async(transport:Client,after?:string)=>{
  const current=++revision.current;setBusy(true);setError('');setBranch(null);setContext(null);
  try{
   const fresh=await transport.bootstrap(after);
   if(current!==revision.current)return;
   if(!validWorkspaceBootstrap(fresh,selected))throw new WorkspaceError('Shop access could not be verified. Please try again.',502);
   setContext(fresh);setCursor(fresh.branches.nextCursor);
   setBranches(old=>after?[...old.filter(row=>validWorkspaceBranch(row,fresh)),...fresh.branches.items.filter(row=>!old.some(item=>item.id===row.id))]:fresh.branches.items);
   let saved='';try{saved=sessionStorage.getItem(workspaceBranchKey(fresh))??'';}catch{}
   const candidate=saved||fresh.homeBranchId;
   if(candidate){
    const checked=await transport.branch(candidate);
    if(current!==revision.current)return;
    if(!validWorkspaceBranch(checked,fresh)||checked.id!==candidate)throw new WorkspaceError('Branch is no longer available. Choose another branch in settings.',404);
    setBranch(checked);
    setBranches(rows=>rows.some(row=>row.id===checked.id)?rows:[checked,...rows]);
    try{sessionStorage.setItem(workspaceBranchKey(fresh),checked.id);}catch{}
   }
  }catch(cause){
   if(current!==revision.current)return;
   forget();setBranch(null);setError(cause instanceof WorkspaceError?cause.message:'Workspace could not be loaded. Please try again.');
   if(cause instanceof WorkspaceError&&(cause.status===401||cause.status===403)){setContext(null);setBranches([]);setCursor(null);}
  }finally{if(current===revision.current)setBusy(false);}
 },[selected,forget]);
 useEffect(()=>{
  const transport=createWorkspaceClient(selected.tenant.id,sessionBoundary.capture().signal);client.current=transport;
  let active=true;queueMicrotask(()=>{if(active)void load(transport);});
  const refresh=()=>{if(!posOpen.current)void load(transport);};window.addEventListener('focus',refresh);
  return()=>{active=false;invalidate();transport.dispose();client.current=null;window.removeEventListener('focus',refresh);};
 },[selected,load,invalidate]);
 async function choose(id:string){
  const transport=client.current;if(!transport||!context)return;
  const current=++revision.current;setBusy(true);setBranch(null);setError('');forget();
  try{
   const checked=await transport.branch(id);
   if(current!==revision.current)return;
   if(!validWorkspaceBranch(checked,context)||checked.id!==id)throw new WorkspaceError(t('Shop access could not be verified. Please try again.'),502);
   setBranch(checked);try{sessionStorage.setItem(workspaceBranchKey(context),checked.id);}catch{}
  }catch(cause){if(current===revision.current){setError(cause instanceof WorkspaceError?cause.message:t('Branch could not be selected. Please try again.'));if(cause instanceof WorkspaceError&&(cause.status===401||cause.status===403)){setContext(null);setBranches([]);setCursor(null);}}}
  finally{if(current===revision.current)setBusy(false);}
 }
 const canMedicine=!!context&&!!branch&&canWriteFeature(context.entitlements,'catalog')&&context.permissions.includes('medicine:read');
 const canInventory=!!context&&!!branch&&canWriteFeature(context.entitlements,'inventory')&&context.permissions.includes('stock:read');
 const canCatalog=canMedicine||canInventory;
 const canPos=!!context&&!!branch&&feature('pos');
 const canReports=!!context&&!!branch&&context.permissions.includes('report:read')&&canWriteFeature(context.entitlements,'reports');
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
 const navigate=(next:string)=>{if(navItems.some(([id])=>id===next)){setActiveNav(next as View);setMobileNav(false);window.scrollTo({top:0,behavior:'instant'});}};
 return <section className="tenant-workspace" aria-label={t('Shop workspace')} aria-busy={busy}>
  <WorkspaceAppearance key={selected.tenant.id} tenantId={selected.tenant.id}/>
  <div className="tenant-workspace-layout">
  {!busy&&context&&<><button type="button" className="tenant-workspace-nav-toggle" aria-expanded={mobileNav} aria-controls="tenant-workspace-nav" onClick={()=>setMobileNav(open=>!open)}><Menu size={19}/>{t('Menu')}</button>
  <nav id="tenant-workspace-nav" className={`tenant-workspace-sidebar${mobileNav?' tenant-workspace-sidebar-open':''}`} aria-label={t('Shop navigation')}>
   <div className="tenant-sidebar-shop"><Building2 size={22}/><span><strong>{selected.tenant.name}</strong><small>{context.role.name}</small></span></div>
   <p>{t('WORKSPACE')}</p>
   {navItems.map(([id,label,Icon])=><button type="button" key={id} className={view===id?'tenant-nav-active':''} aria-label={`${t('Go to')} ${t(label)}`} aria-current={view===id?'page':undefined} onClick={()=>navigate(id)}><Icon size={18}/>{t(label)}</button>)}
  </nav></>}
  <div className="tenant-workspace-content">
  {!busy&&context&&<div className="tenant-workspace-toolbar"><div className="workspace-current-branch"><span>{t('Working branch')}</span><strong>{branch?.name??t('Choose a branch in workspace settings')}</strong></div><button type="button" aria-label={t('Workspace settings')} onClick={()=>setSettings(true)}><Settings2 size={17}/>{t('Change branch')}</button></div>}
  {!busy&&context?.entitlements&&!context.entitlements.operable&&<div className="shop-preview-notice" role="status">{t('Shop tools are read-only. Review the billing agreement to restore access.')}</div>}
  {error&&!settings&&<div role="alert" className="shop-access-error"><p>{t(error)}</p><button type="button" disabled={busy} onClick={()=>{if(client.current)void load(client.current);}}>{t('Retry')}</button></div>}
  {busy&&<DataSkeleton variant="form" rows={2}>{t('Loading workspace…')}</DataSkeleton>}
  {!busy&&context&&!branch&&<div className="tenant-feature-empty"><h2>{t('Choose a branch')}</h2><p>{t('Select an active branch before opening shop tools.')}</p><button onClick={()=>setSettings(true)}>{t('Choose a branch in workspace settings')}</button></div>}
  {!busy&&context&&branch&&<>
   {view==='dashboard'&&<TenantDashboard key={`dashboard:${branch.id}`} context={context} branch={branch} onNavigate={navigate}/>}
   {view!=='dashboard'&&<header className="tenant-module-heading"><div><span>{t('SHOP WORKSPACE')}</span><h2>{t(navItems.find(([id])=>id===view)?.[1]??'Dashboard')}</h2><p>{selected.tenant.name} · {branch.name}</p></div></header>}
   {['catalog','inventory','stock-history'].includes(view)&&canCatalog&&<TenantCatalog key={`${view}:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} initialTab={view==='catalog'?'medicines':view==='stock-history'?'history':'stocks'} writesEnabled={feature('catalog')&&feature('inventory')}/>}
   {view==='purchases'&&<TenantPurchases context={context} branch={branch} writesEnabled={feature('purchases')} onOpenChange={open=>{posOpen.current=open;}}/>}
   {view==='pos'&&<div className="tenant-module-launch"><p>{t('Start a sale, scan or search medicines, and complete checkout from this branch.')}</p><TenantPos key={`pos:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}}/></div>}
   {view==='customers'&&<div className="tenant-module-launch"><p>{t('Manage customer profiles, credit and advance balances.')}</p><CustomerWorkspace key={`customers:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('customers')} onOpenChange={open=>{posOpen.current=open;}}/></div>}
   {view==='sales'&&<div className="tenant-module-launch"><p>{t('Review completed and pending invoices, refunds and due collections.')}</p><SalesWorkspace key={`sales:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}}/></div>}
   {view==='register'&&<div className="tenant-module-launch"><p>{t('Open, review and close your current cash register session.')}</p><RegisterWorkspace key={`register:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')}/></div>}
   {view==='reports'&&<div className="tenant-module-launch"><p>{t('Branch-scoped summaries, sales, purchases, collections and finance reports.')}</p><TenantReports key={`reports:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} onOpenChange={open=>{posOpen.current=open;}}/></div>}
   {view==='hr'&&<div className="tenant-module-launch"><p>{t('Employees, shifts, attendance and leave management.')}</p><TenantHrWorkspace key={`hr:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('hr')} teamWritesEnabled={feature('team')} onOpenChange={open=>{posOpen.current=open;}}/></div>}
   {view==='team'&&<div className="tenant-module-launch"><p>{t('Invite team members and manage branch access and roles.')}</p><button type="button" onClick={()=>{posOpen.current=true;setTeam(true);}}>{t('Team access')}</button></div>}
   {view==='billing'&&<div className="tenant-module-launch"><p>{t('Manage the shop subscription, plan and billing history.')}</p><button type="button" onClick={()=>{posOpen.current=true;setBilling(true);}}>{t('Shop subscription & billing')}</button></div>}
   {view==='media'&&<div className="tenant-module-launch"><p>{t('Organize images and documents for this shop.')}</p><button type="button" onClick={()=>{posOpen.current=true;setMedia(true);}}>{t('Media library')}</button></div>}
   {view==='settings'&&<div className="tenant-settings-view"><section className="tenant-settings-panel"><h3>{t('Shop settings')}</h3><div className="tenant-settings-summary"><span>{t('Working branch')}: <strong>{branch.name}</strong></span><button onClick={()=>setSettings(true)}>{t('Change branch')}</button></div>{context.entitlements&&<p>{t('Branches')}: {context.entitlements.usage.branches} / {context.entitlements.limits.branches??t('Unlimited')} · {t('Team seats')}: {context.entitlements.usage.seats} / {context.entitlements.limits.seats??t('Unlimited')}</p>}<div className="workspace-access"><h3>{t('Available access')}</h3><ul>{accessLabels.filter(([key])=>context.permissions.includes(key)).map(([key,label])=><li key={key}>{t(label)}</li>)}</ul></div></section>{context.allBranches&&has('settings:read')&&<div className="tenant-workspace-appearance-section"><TenantCustomizationEditor key={selected.tenant.id} tenantId={selected.tenant.id} canUpdate={feature('customization')&&has('settings:update')} busy={busy} onNotice={()=>{}} onError={setError}/></div>}</div>}
  </>}
  {team&&context?.allBranches&&<TeamWorkspace key={`team:${selected.tenant.id}`} context={context} writesEnabled={feature('team')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setTeam(false);if(client.current)void load(client.current);}}/>}
  {billing&&context&&hasBillingAccess(context)&&<ShopBillingPortal key={`billing:${selected.tenant.id}`} tenantId={selected.tenant.id} writesEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setBilling(false);if(client.current)void load(client.current);}}/>}
  {media&&context&&branch&&context.permissions.includes('media:read')&&<MediaLibrary key={`media:${selected.tenant.id}:${branch.id}`} context={context} branch={branch} writesEnabled={feature('communications')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setMedia(false);if(client.current)void load(client.current);}}/>}
  {settings&&<BranchSettings error={error} branches={branches} branch={branch} busy={busy} hasMore={!!cursor} canChoose={!!context} onChoose={choose} onMore={()=>{if(client.current&&cursor)void load(client.current,cursor);}} onClose={()=>setSettings(false)}/>}
  </div></div>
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
