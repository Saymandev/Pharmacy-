"use client";
import {hasBillingAccess} from './billing-access-policy';
import {canWriteFeature} from './entitlement-policy';
import {ShopBillingPortal} from './billing-portal';
import {MediaLibrary} from './media-library';
import {hrKinds,hrDefs} from './hr-contract';
import {TenantHrWorkspace} from './tenant-hr';
import {TeamWorkspace} from './team-workspace';
import { useCallback,useEffect,useRef,useState } from 'react';
import { Building2,ChartNoAxesCombined,ClipboardList,LayoutDashboard,Menu,Pill,Settings2,ShoppingCart,UsersRound,X } from 'lucide-react';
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

const accessLabels=[['medicine:read','Medicine catalog'],['stock:read','Inventory'],['sale:read','Sales history'],['report:read','Reports'],['account:read','Finance']] as const;
type Client=ReturnType<typeof createWorkspaceClient>;
export function TenantWorkspace({selected,writesEnabled=false}:{selected:ShopContext;writesEnabled?:boolean}){
 const {t}=useLanguage();
 const feature=(key:Parameters<typeof canWriteFeature>[1])=>writesEnabled&&canWriteFeature(context?.entitlements,key);
 const [context,setContext]=useState<WorkspaceBootstrap|null>(null),[branches,setBranches]=useState<WorkspaceBranch[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [branch,setBranch]=useState<WorkspaceBranch|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[settings,setSettings]=useState(false),[billing,setBilling]=useState(false),[media,setMedia]=useState(false),[team,setTeam]=useState(false);
 const [activeNav,setActiveNav]=useState('dashboard'),[mobileNav,setMobileNav]=useState(false);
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
 const canCatalog=!!context&&!!branch&&(canWriteFeature(context.entitlements,'catalog')||canWriteFeature(context.entitlements,'inventory'))&&(context.permissions.includes('medicine:read')||context.permissions.includes('stock:read'));
 const canPos=!!context&&!!branch&&feature('pos');
 const canReports=!!context&&!!branch&&context.permissions.includes('report:read')&&canWriteFeature(context.entitlements,'reports');
 const canTeam=!!context?.allBranches&&(!!context.billingAccess||context.permissions.includes('user:read')||context.permissions.includes('role:read'));
 const navItems=[
  {id:'dashboard',label:'Dashboard',icon:LayoutDashboard,show:!!context},
  {id:'catalog',label:'Medicine catalog',icon:Pill,show:canCatalog},
  {id:'pos',label:'Point of sale',icon:ShoppingCart,show:canPos},
  {id:'customers',label:'Customers',icon:UsersRound,show:!!context&&!!branch&&context.permissions.includes('customer:read')},
  {id:'sales',label:'Sales history',icon:ClipboardList,show:!!context&&!!branch&&context.permissions.includes('sale:read')},
  {id:'reports',label:'Reports',icon:ChartNoAxesCombined,show:canReports},
  {id:'team',label:'Team access',icon:UsersRound,show:canTeam},
  {id:'settings',label:'Settings',icon:Settings2,show:!!context?.allBranches&&context.permissions.includes('settings:read')},
 ].filter(item=>item.show);
 return <section className="tenant-workspace" aria-label={t('Shop workspace')} aria-busy={busy}>
  <WorkspaceAppearance key={selected.tenant.id} tenantId={selected.tenant.id}/>
  <div className="tenant-workspace-layout">
  {!busy&&context&&<><button type="button" className="tenant-workspace-nav-toggle" aria-expanded={mobileNav} aria-controls="tenant-workspace-nav" onClick={()=>setMobileNav(open=>!open)}><Menu size={19}/>{t('Menu')}</button>
  <nav id="tenant-workspace-nav" className={`tenant-workspace-sidebar${mobileNav?' tenant-workspace-sidebar-open':''}`} aria-label={t('Shop navigation')}>
   <div className="tenant-sidebar-shop"><Building2 size={22}/><span><strong>{selected.tenant.name}</strong><small>{context.role.name}</small></span></div>
   <p>{t('WORKSPACE')}</p>
   {navItems.map(({id,label,icon:Icon})=><a key={id} href={`#tenant-nav-${id}`} className={activeNav===id?'tenant-nav-active':''} aria-current={activeNav===id?'location':undefined} onClick={()=>{setActiveNav(id);setMobileNav(false);}}><Icon size={18}/>{t(label)}</a>)}
  </nav></>}
  <div className="tenant-workspace-content">
  {!busy&&context&&<section id="tenant-nav-dashboard" className="tenant-dashboard" aria-label={t('Shop dashboard')}>
    <div className="tenant-dashboard-heading"><div><span>{t('WORKSPACE OVERVIEW')}</span><h2>{t('Dashboard')}</h2><p>{selected.tenant.name} · {context.role.name}</p></div></div>
    <div className="tenant-dashboard-stats">
     <article><span>{t('Working branch')}</span><strong>{branch?.name??t('Choose a branch in workspace settings')}</strong></article>
     <article><span>{t('Branches')}</span><strong>{context.entitlements?`${context.entitlements.usage.branches} / ${context.entitlements.limits.branches??t('Unlimited')}`:'—'}</strong></article>
     <article><span>{t('Team seats')}</span><strong>{context.entitlements?`${context.entitlements.usage.seats} / ${context.entitlements.limits.seats??t('Unlimited')}`:'—'}</strong></article>
    </div>
    <div className="tenant-dashboard-actions"><h3>{t('Quick actions')}</h3><div>{navItems.filter(item=>['catalog','pos','sales','reports'].includes(item.id)).map(item=><a key={item.id} href={`#tenant-nav-${item.id}`} onClick={()=>setActiveNav(item.id)}>{t(item.label)}</a>)}</div></div>
   </section>}
  {!busy&&canTeam&&<div id="tenant-nav-team" className="tenant-module-shortcut"><button type="button" onClick={()=>{posOpen.current=true;setTeam(true);}}>{t('Team access')}</button></div>}
  {team&&context?.allBranches&&<TeamWorkspace key={`team:${selected.tenant.id}`} context={context} writesEnabled={feature('team')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setTeam(false);if(client.current)void load(client.current);}}/>}
  {context&&hasBillingAccess(context)&&<button type="button" onClick={()=>{posOpen.current=true;setBilling(true);}}>{t('Shop subscription & billing')}</button>}
  {billing&&context&&hasBillingAccess(context)&&<ShopBillingPortal key={`billing:${selected.tenant.id}`} tenantId={selected.tenant.id} writesEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setBilling(false);if(client.current)void load(client.current);}}/>}
  {!busy&&context&&branch&&context.permissions.includes('media:read')&&<button type="button" onClick={()=>{posOpen.current=true;setMedia(true);}}>{t('Media library')}</button>}
  {media&&context&&branch&&context.permissions.includes('media:read')&&<MediaLibrary key={`media:${selected.tenant.id}:${branch.id}`} context={context} branch={branch} writesEnabled={feature('communications')} recoveryEnabled={writesEnabled} onClose={()=>{posOpen.current=false;setMedia(false);if(client.current)void load(client.current);}}/>}
  <header><div><h2>{t('Shop workspace')}</h2><p>{context?.role.name??t('Verifying access…')}</p></div><button type="button" disabled={!context||busy} onClick={()=>setSettings(true)}><Settings2 size={16}/>{t('Workspace settings')}</button></header>
  {!busy&&context&&<aside className="shop-preview-notice" role="status">{t(context.entitlements?.operable?'Subscription access verified.':'Shop tools are read-only. Review the billing agreement to restore access.')} {context.entitlements&&<span>{t('Branches')}: {context.entitlements.usage.branches} / {context.entitlements.limits.branches??t('Unlimited')} · {t('Team seats')}: {context.entitlements.usage.seats} / {context.entitlements.limits.seats??t('Unlimited')} · {t('Reserved storage bytes')}: {context.entitlements.usage.reservedStorageBytes}</span>}</aside>}
  {error&&!settings&&<div role="alert" className="shop-access-error"><p>{t(error)}</p><button type="button" disabled={busy} onClick={()=>{if(client.current)void load(client.current);}}>{t('Retry')}</button></div>}
  {busy&&<DataSkeleton variant="form" rows={2}>{t('Loading workspace…')}</DataSkeleton>}
  {!busy&&context&&<><div className="workspace-current-branch"><span>{t('Working branch')}</span><strong>{branch?.name??t('Choose a branch in workspace settings')}</strong></div><div className="workspace-access"><h3>{t('Available access')}</h3><ul>{accessLabels.filter(([key])=>context.permissions.includes(key)).map(([key,label])=><li key={key}>{t(label)}</li>)}</ul>{!accessLabels.some(([key])=>context.permissions.includes(key))&&!hrKinds.some(k=>context.permissions.includes(hrDefs[k].cap+':read'))&&<p>{t('No operation permissions assigned.')}</p>}</div></>}
  {!busy&&context&&branch&&canCatalog&&<div id="tenant-nav-catalog"><TenantCatalog key={`${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('catalog')&&feature('inventory')}/></div>}
  {!busy&&context&&branch&&canPos&&<div id="tenant-nav-pos" className="tenant-module-shortcut"><TenantPos key={`pos:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}}/></div>}
  {!busy&&context&&branch&&context.permissions.includes('customer:read')&&<div id="tenant-nav-customers" className="tenant-module-shortcut"><CustomerWorkspace key={`customers:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('customers')} onOpenChange={open=>{posOpen.current=open;}}/></div>}
  {!busy&&context&&branch&&context.permissions.includes('sale:read')&&<div id="tenant-nav-sales" className="tenant-module-shortcut"><SalesWorkspace key={`sales:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')} onOpenChange={open=>{posOpen.current=open;}}/></div>}
  {!busy&&context&&branch&&context.permissions.includes('cash-register:read')&&<RegisterWorkspace key={`register:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('pos')}/>}
  {!busy&&context&&branch&&canReports&&<div id="tenant-nav-reports" className="tenant-module-shortcut"><TenantReports key={`reports:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} onOpenChange={open=>{posOpen.current=open;}}/></div>}
  {!busy&&context&&branch&&<TenantHrWorkspace key={`hr:${branch.id}:${context.permissions.join(',')}`} context={context} branch={branch} writesEnabled={feature('hr')} teamWritesEnabled={feature('team')} onOpenChange={open=>{posOpen.current=open;}}/>}
  {context?.allBranches&&context.permissions.includes('settings:read')&&<div id="tenant-nav-settings" className="tenant-workspace-appearance-section"><TenantCustomizationEditor key={selected.tenant.id} tenantId={selected.tenant.id} canUpdate={feature('customization')&&context.permissions.includes('settings:update')} busy={busy} onNotice={()=>{}} onError={setError}/></div>}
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
