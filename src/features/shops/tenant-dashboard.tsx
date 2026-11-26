"use client";

import {useEffect,useState,type FormEvent} from 'react';
import {ArrowRight,AlertTriangle,ArrowDownLeft,ArrowUpRight,Boxes,CalendarDays,PackageCheck,Pill,RefreshCw,ShoppingBag,Wallet} from 'lucide-react';
import {useAuth} from '@/components/providers/auth-provider';
import {DataSkeleton,SkeletonBar} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import type {WorkspaceBootstrap,WorkspaceBranch} from './workspace-contract';
import {canWriteFeature} from './entitlement-policy';
import {createWorkspaceClient} from './workspace-client';
import {validTenantSummary,reportCents,type TenantSummary,type ReportSelection} from './report-policy';
import {validCatalogPage,validCatalogMedicine,validInventoryStock,type CatalogMedicine,type InventoryStock} from './catalog-contract';
import {dashboardBuckets,dashboardPreset,dhakaDate,validDashboardRange,type DashboardRange,type DashboardPreset} from './dashboard-date-policy';

type DailyPoint={startDate:string;endDate:string;sales:string;purchases:string};
type Snapshot={
 period:TenantSummary|null;daily:DailyPoint[]|null;activeMedicines:number|null;
 noStock:number|null;expiring:number|null;lowStock:number|null;reportError:string;stockError:string;
};
const empty:Snapshot={period:null,daily:null,activeMedicines:null,noStock:null,expiring:null,lowStock:null,reportError:'',stockError:''};
const daysBefore=(date:string,days:number)=>new Date(Date.parse(date)-days*86400000).toISOString().slice(0,10);
const daysAfter=(date:string,days:number)=>daysBefore(date,-days);
const amount=(value:string,locale:string)=>new Intl.NumberFormat(locale,{style:'currency',currency:'BDT',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(reportCents(value))/100);
const count=(value:number|null,locale:string)=>value===null?'—':new Intl.NumberFormat(locale).format(value);
const dateLabel=(date:Date,locale:string)=>new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Dhaka'}).format(date);
const shortDate=(date:string,locale:string)=>new Intl.DateTimeFormat(locale,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(`${date}T12:00:00Z`));
const rangeLabel=(range:DashboardRange,locale:string)=>range.startDate===range.endDate?shortDate(range.startDate,locale):`${shortDate(range.startDate,locale)} – ${shortDate(range.endDate,locale)}`;

function DailyChart({points,locale,t}:{points:DailyPoint[];locale:string;t:(key:string)=>string}){
 const values=points.flatMap(row=>[Number(reportCents(row.sales)),Number(reportCents(row.purchases))]);
 const maximum=Math.max(1,...values.map(Math.abs)),signed=values.some(value=>value<0);
 return <><div className="chart-area" data-signed={signed} role="img" aria-label={t('Sales and purchases for the selected period')}>
  {points.map(point=><div className="chart-column" key={point.startDate}><div className="chart-bars">
   {(['sales','purchases'] as const).map(kind=>{const value=Number(reportCents(point[kind]));return <span className="dashboard-bar-track" key={kind}><span className={`chart-bar chart-bar-${kind}`} data-negative={value<0} style={{height:`${Math.abs(value)/maximum*(signed?50:100)}%`,bottom:signed?'50%':0,transform:value<0?'translateY(100%)':undefined}} title={`${t(kind==='sales'?'Sales':'Purchases')}: ${amount(point[kind],locale)}`}/></span>;})}
  </div><span>{rangeLabel(point,locale)}</span></div>)}
 </div><details className="dashboard-chart-data"><summary>{t('View chart data')}</summary><div><table><caption>{t('Sales and purchases for the selected period')}</caption><thead><tr><th scope="col">{t('Date')}</th><th scope="col">{t('Sales')}</th><th scope="col">{t('Purchases')}</th></tr></thead><tbody>{points.map(point=><tr key={point.startDate}><th scope="row">{rangeLabel(point,locale)}</th><td>{amount(point.sales,locale)}</td><td>{amount(point.purchases,locale)}</td></tr>)}</tbody></table></div></details></>;
}

/** The pre-SaaS Overview presentation, backed exclusively by verified tenant/branch-scoped data. */
export function TenantDashboard({context,branch,onNavigate}:{context:WorkspaceBootstrap;branch:WorkspaceBranch;onNavigate:(view:string)=>void}){
 const {user}=useAuth(),{language,t}=useLanguage(),locale=language==='bn'?'bn-BD':'en-BD';
 const [snapshot,setSnapshot]=useState<Snapshot>(empty),[loading,setLoading]=useState(true),[reload,setReload]=useState(0);
 const [draft,setDraft]=useState<DashboardRange>(()=>dashboardPreset('week')),[range,setRange]=useState<DashboardRange>(()=>dashboardPreset('week')),[dateError,setDateError]=useState('');
 const canReport=context.permissions.includes('report:read')&&canWriteFeature(context.entitlements,'reports');
 const canMedicine=context.permissions.includes('medicine:read')&&canWriteFeature(context.entitlements,'catalog');
 const canStock=context.permissions.includes('stock:read')&&canWriteFeature(context.entitlements,'inventory');
 const today=dhakaDate(new Date()),dateDirty=draft.startDate!==range.startDate||draft.endDate!==range.endDate;
 const activePreset=(['today','week','month'] as const).find(preset=>{const value=dashboardPreset(preset,today);return value.startDate===range.startDate&&value.endDate===range.endDate;});
 function preset(value:DashboardPreset){const selected=dashboardPreset(value,today);setDraft(selected);setRange(selected);setDateError('');}
 function applyDates(event:FormEvent){event.preventDefault();if(!validDashboardRange(branch.id,draft,today)){setDateError('Choose a valid date range of up to 366 days ending today or earlier.');return;}setRange({...draft});setDateError('');}
 useEffect(()=>{
  let active=true;
  const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);
  const inventoryToday=dhakaDate(new Date()),buckets=dashboardBuckets(range);
  const selection=(dates:DashboardRange):ReportSelection=>({branchId:branch.id,...dates,search:''});
  queueMicrotask(()=>{
   if(!active)return;setLoading(true);setSnapshot(empty);
   // One selected-window summary plus at most seven independently verified buckets.
   // Larger windows use grouped dates instead of creating dozens of requests.
   const reportWindows=[range,...buckets];
   const reports=canReport?Promise.allSettled(reportWindows.map(window=>transport.report('summary',selection(window)))).then(results=>{
    const verified=results.map((result,index)=>result.status==='fulfilled'&&validTenantSummary(result.value,context.tenant.id,selection(reportWindows[index]))?result.value as TenantSummary:null);
    return {period:verified[0],daily:verified.slice(1).every(Boolean)?buckets.map((bucket,index)=>({...bucket,sales:verified[index+1]!.summary.sales.netAfterReturns,purchases:verified[index+1]!.summary.purchases.netAfterReturns})):null,error:verified.some(value=>!value)};
   }):Promise.resolve({period:null,daily:null,error:false});
   const medicines=canMedicine?Promise.all([transport.medicines(branch.id,1,{isActive:'true'}),transport.medicines(branch.id,1,{hasStock:'false',isActive:'true'})]).then(([activeRows,emptyRows])=>{
    const valid=(value:unknown)=>validCatalogPage(value,1,(row):row is CatalogMedicine=>validCatalogMedicine(row,context.tenant.id,branch.id));
    if(!valid(activeRows)||!valid(emptyRows)||!activeRows.data.every((row:CatalogMedicine)=>row.isActive)||!emptyRows.data.every((row:CatalogMedicine)=>row.isActive&&row.stocks.every(stock=>stock.quantity===0)))throw new Error('Dashboard stock counts could not be verified.');
    return {activeMedicines:activeRows.meta.totalItems,noStock:emptyRows.meta.totalItems};
   }):Promise.resolve({activeMedicines:null,noStock:null});
   const expiring=canStock?transport.stocks(branch.id,1,{expiryStartDate:inventoryToday,expiryEndDate:daysAfter(inventoryToday,30)}).then(value=>{
    if(!validCatalogPage(value,1,(row):row is InventoryStock=>validInventoryStock(row,context.tenant.id,branch.id))||!value.data.every((row:InventoryStock)=>row.expiryDate.slice(0,10)>=inventoryToday&&row.expiryDate.slice(0,10)<=daysAfter(inventoryToday,30)))throw new Error('Expiry counts could not be verified.');
    return value.meta.totalItems;
   }):Promise.resolve(null);
   const summary=canStock?transport.stockSummary(branch.id).then(value=>{
    const row=value as {tenantId?:unknown;branchId?:unknown;lowStock?:number}|null;
    if(row?.tenantId!==context.tenant.id||row.branchId!==branch.id||
       typeof row.lowStock!=='number'||!Number.isSafeInteger(row.lowStock)||row.lowStock<0){
     throw new Error('Low stock count could not be verified.');
    }
    return row.lowStock;
   }):Promise.resolve(null);
   void Promise.allSettled([reports,medicines,expiring,summary]).then(([reportResult,medicineResult,expiryResult,summaryResult])=>{
    if(!active)return;
    setSnapshot({
     period:reportResult.status==='fulfilled'?reportResult.value.period:null,
     daily:reportResult.status==='fulfilled'?reportResult.value.daily:null,
     activeMedicines:medicineResult.status==='fulfilled'?medicineResult.value.activeMedicines:null,
     noStock:medicineResult.status==='fulfilled'?medicineResult.value.noStock:null,
     expiring:expiryResult.status==='fulfilled'?expiryResult.value:null,
     lowStock:summaryResult.status==='fulfilled'?summaryResult.value:null,
     reportError:reportResult.status==='rejected'||reportResult.value.error?'Some sales and purchase totals could not be loaded. Try again.':'',
     stockError:medicineResult.status==='rejected'||expiryResult.status==='rejected'||summaryResult.status==='rejected'?'Inventory counts could not be loaded. Try again.':'',
    });setLoading(false);
   });
  });
  return()=>{active=false;transport.dispose();};
 },[context.tenant.id,context.permissions,branch.id,canReport,canMedicine,canStock,range,reload]);

 const activeSubscription=context.entitlements?.state==='ACTIVE';
 const now=new Date();
 const hour=Number(new Intl.DateTimeFormat('en-US',{hour:'numeric',hour12:false,timeZone:'Asia/Dhaka'}).format(now));
 const greeting=t(hour<12?'Good morning':hour<17?'Good afternoon':'Good evening');
 const firstName=(language==='bn'?user?.fullNameBangla||user?.fullName:user?.fullName)?.split(' ')[0]||t('there');
 const sales=snapshot.period?.summary.sales,purchases=snapshot.period?.summary.purchases,collections=snapshot.period?.summary.collections;
 const metrics=[
  {label:'Sales in period',value:sales?amount(sales.netAfterReturns,locale):'—',support:sales?`${count(sales.count,locale)} ${t('completed bills')}`:'Completed sales after returns',icon:ShoppingBag,tone:'mint'},
  {label:'Purchases in period',value:purchases?amount(purchases.netAfterReturns,locale):'—',support:purchases?`${count(purchases.count,locale)} ${t('completed purchases')}`:'Received purchases after returns',icon:ArrowDownLeft,tone:'blue'},
  {label:'Outstanding due',value:sales?amount(sales.outstandingAtEnd,locale):'—',support:'All branch invoice dues at period end',icon:AlertTriangle,tone:'amber'},
  {label:'Net collections',value:collections?amount(collections.net,locale):'—',support:'Receipts minus refunds during period',icon:Wallet,tone:'rose'},
 ];
 const shortcuts=[
  {key:'pos',label:'Start a sale',description:'Open point of sale',icon:ShoppingBag,available:context.permissions.includes('sale:create')&&context.permissions.includes('medicine:read')&&canWriteFeature(context.entitlements,'pos')},
  {key:'inventory',label:'Check inventory',description:'Review branch stock',icon:PackageCheck,available:canStock},
  {key:'sales',label:'Review sales & dues',description:'Find invoices and collect payment',icon:Wallet,available:context.permissions.includes('sale:read')},
  {key:'purchases',label:'Record a purchase',description:'Receive new stock',icon:Boxes,available:context.permissions.includes('purchase:create')&&canWriteFeature(context.entitlements,'purchases')},
 ];
 return <section className="overview-page tenant-dashboard" aria-label={t('Shop dashboard')}>
  <div className="page-heading-row dashboard-welcome"><div><p className="eyebrow">{t('PHARMACY OVERVIEW')}</p><h1>{greeting}, {firstName}</h1><p className="page-subtitle">{t('Verified sales, purchases and collections for your selected dates.')}</p></div>
   <div className="overview-context">{activeSubscription&&<span className="date-chip tenant-subscription-chip">{t('Subscription active')}</span>}<div className="date-chip"><CalendarDays size={16}/><span>{dateLabel(now,locale)}</span></div><button type="button" className="date-chip tenant-overview-refresh" aria-label={t('Refresh')} disabled={loading} onClick={()=>setReload(value=>value+1)}><RefreshCw size={16}/></button></div>
  </div>
  <form className="dashboard-date-filter" aria-label={t('Dashboard date filter')} onSubmit={applyDates}>
   <div className="dashboard-date-filter-heading"><div><strong>{t('Date range')}</strong><span>{rangeLabel(range,locale)} · Asia/Dhaka</span></div><div className="dashboard-date-presets" role="group" aria-label={t('Date presets')}>{(['today','week','month'] as const).map(p=><button key={p} type="button" aria-pressed={activePreset===p&&!dateDirty} disabled={!canReport} onClick={()=>preset(p)}>{t(p==='today'?'Today':p==='week'?'Last 7 days':'Last 30 days')}</button>)}</div></div>
   <div className="dashboard-date-fields"><label>{t('From date')}<input type="date" required max={today} value={draft.startDate} disabled={!canReport} onChange={e=>setDraft(current=>({...current,startDate:e.target.value}))}/></label><label>{t('To date')}<input type="date" required max={today} value={draft.endDate} disabled={!canReport} onChange={e=>setDraft(current=>({...current,endDate:e.target.value}))}/></label><button type="submit" disabled={!canReport||!dateDirty}>{t('Apply dates')}</button></div>
   {dateDirty&&!dateError&&<p role="status">{t('Date changes have not been applied yet.')}</p>}{dateError&&<p role="alert">{t(dateError)}</p>}
  </form>
  {shortcuts.some(action=>action.available)&&<section className="overview-quick-actions" aria-label={t('Common pharmacy tasks')}><div className="overview-quick-heading"><h2>{t('Quick actions')}</h2></div>
   <div className="overview-quick-grid">{shortcuts.filter(action=>action.available).map(({key,label,description,icon:Icon})=><button type="button" key={key} data-primary={key==='pos'||undefined} onClick={()=>onNavigate(key)}><span><Icon size={18}/></span><div><strong>{t(label)}</strong><small>{t(description)}</small></div><ArrowUpRight size={15}/></button>)}</div>
  </section>}
  {!canReport&&<div className="notice-card"><AlertTriangle size={18}/><p>{t('Reports are not available for your current permissions or shop subscription.')}</p></div>}
  {snapshot.reportError&&<div className="notice-card notice-error" role="alert"><AlertTriangle size={18}/><p>{t(snapshot.reportError)}</p><button className="text-button" type="button" onClick={()=>setReload(value=>value+1)}><RefreshCw size={14}/>{t('Try again')}</button></div>}
  <section className="metric-grid" aria-label={t('Dashboard period metrics')}>
   {loading?<DataSkeleton variant="report" rows={4}>{t('Loading activity…')}</DataSkeleton>:metrics.map(({label,value,support,icon:Icon,tone})=><article className="metric-card" key={label} data-tone={tone}><div className={`metric-icon metric-icon-${tone}`}><Icon size={19} strokeWidth={1.8}/></div><p className="metric-label">{t(label)}</p><p className="metric-value">{value}</p><p className="metric-support">{t(support)}</p></article>)}
  </section>
  <div className="dashboard-grid"><section className="panel sales-panel"><div className="panel-heading"><div><h2>{t('Sales & purchases')}</h2><p>{t('Verified totals across selected dates · up to 7 chart groups')}</p></div><span className="dashboard-period-pill">{rangeLabel(range,locale)}</span></div>
   {loading?<DataSkeleton variant="report" rows={3}>{t('Loading activity…')}</DataSkeleton>:snapshot.daily?<DailyChart points={snapshot.daily} locale={locale} t={t}/>:<div className="chart-empty">{t(canReport?'No activity to display yet.':'Report access is needed to display activity.')}</div>}
   <div className="chart-legend"><span><i className="legend-sales"/>{t('Sales')}</span><span><i className="legend-purchases"/>{t('Purchases')}</span></div>
  </section>
   <section className="panel inventory-panel"><div className="panel-heading"><div><h2>{t('Inventory pulse')}</h2><p>{t('Live stock snapshot · not affected by date filter')}</p></div><Boxes size={19} className="panel-heading-icon"/></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-good"><PackageCheck size={17}/></span><span>{t('Active medicines')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.activeMedicines,locale)}</strong></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-warning"><AlertTriangle size={17}/></span><span>{t('Out of stock')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.noStock,locale)}</strong></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-warning"><AlertTriangle size={17}/></span><span>{t('Low stock')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.lowStock,locale)}</strong></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-danger"><Pill size={17}/></span><span>{t('Expiring in 30 days')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.expiring,locale)}</strong></div>
    {snapshot.stockError&&<p className="tenant-dashboard-stock-error" role="alert">{t(snapshot.stockError)}</p>}
    {canStock&&<button type="button" className="dashboard-text-link" onClick={()=>onNavigate('inventory')}>{t('View inventory')}<ArrowRight size={15}/></button>}
    <div className="inventory-footnote">{t('Counts use verified branch inventory and expiry records.')}</div>
   </section>
  </div>
  <section className="panel cash-panel"><div className="cash-icon"><Wallet size={20}/></div><div className="cash-copy"><h2>{t('Collections breakdown')}</h2><p>{t('Receipts minus refunds during period')} · {rangeLabel(range,locale)}</p></div>
   <strong>{loading?<SkeletonBar className="skeleton-number"/>:collections?amount(collections.net,locale):'—'}</strong>
   {context.permissions.includes('cash-register:read')&&<button className="tenant-cash-open" type="button" onClick={()=>onNavigate('register')} aria-label={t('Cash register')}><ArrowUpRight size={18}/></button>}
  </section>
  {collections&&<div className="dashboard-collection-details" aria-label={t('Collection details')}><div><span>{t('Same-day sale receipts')}</span><strong>{amount(collections.sameDay,locale)}</strong></div><div><span>{t('Previous-day dues collected')}</span><strong>{amount(collections.previousDayDue,locale)}</strong></div><div><span>{t('Money refunded')}</span><strong>{amount(collections.refunds,locale)}</strong></div></div>}
  {sales&&<p className="tenant-dashboard-due-note">{t('Outstanding due includes older invoices; collections are not profit.')}</p>}
 </section>;
}
