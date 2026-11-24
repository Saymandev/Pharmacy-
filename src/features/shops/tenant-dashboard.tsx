"use client";

import {useEffect,useState} from 'react';
import {ArrowRight,AlertTriangle,ArrowDownLeft,ArrowUpRight,Boxes,CalendarDays,Clock3,PackageCheck,Pill,RefreshCw,ShoppingBag,Wallet} from 'lucide-react';
import {useAuth} from '@/components/providers/auth-provider';
import {DataSkeleton,SkeletonBar} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import type {WorkspaceBootstrap,WorkspaceBranch} from './workspace-contract';
import {canWriteFeature} from './entitlement-policy';
import {createWorkspaceClient} from './workspace-client';
import {validTenantSummary,reportCents,type TenantSummary,type ReportSelection} from './report-policy';
import {validCatalogPage,validCatalogMedicine,validInventoryStock,type CatalogMedicine,type InventoryStock} from './catalog-contract';

type DailyPoint={date:string;sales:string;purchases:string};
type Snapshot={
 today:TenantSummary|null;daily:DailyPoint[]|null;activeMedicines:number|null;
 noStock:number|null;expiring:number|null;lowStock:number|null;reportError:string;stockError:string;
};
const empty:Snapshot={today:null,daily:null,activeMedicines:null,noStock:null,expiring:null,lowStock:null,reportError:'',stockError:''};
const dhakaDate=(date:Date)=>new Date(date.getTime()+21600000).toISOString().slice(0,10);
const daysBefore=(date:string,days:number)=>new Date(Date.parse(date)-days*86400000).toISOString().slice(0,10);
const daysAfter=(date:string,days:number)=>daysBefore(date,-days);
const amount=(value:string,locale:string)=>new Intl.NumberFormat(locale,{style:'currency',currency:'BDT',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(reportCents(value))/100);
const count=(value:number|null,locale:string)=>value===null?'—':new Intl.NumberFormat(locale).format(value);
const dateLabel=(date:Date,locale:string)=>new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Dhaka'}).format(date);

function DailyChart({points,locale,t}:{points:DailyPoint[];locale:string;t:(key:string)=>string}){
 const values=points.flatMap(row=>[Number(reportCents(row.sales)),Number(reportCents(row.purchases))]);
 const maximum=Math.max(1,...values.map(Math.abs)),signed=values.some(value=>value<0);
 return <><div className="chart-area" data-signed={signed} role="img" aria-label={t('Sales and purchases for the last seven days')}>
  {points.map(point=><div className="chart-column" key={point.date}><div className="chart-bars">
   {(['sales','purchases'] as const).map(kind=>{const value=Number(reportCents(point[kind]));return <span className="dashboard-bar-track" key={kind}><span className={`chart-bar chart-bar-${kind}`} data-negative={value<0} style={{height:`${Math.abs(value)/maximum*(signed?50:100)}%`,bottom:signed?'50%':0,transform:value<0?'translateY(100%)':undefined}} title={`${t(kind==='sales'?'Sales':'Purchases')}: ${amount(point[kind],locale)}`}/></span>;})}
  </div><span>{new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'Asia/Dhaka'}).format(new Date(`${point.date}T12:00:00+06:00`))}</span></div>)}
 </div><details className="dashboard-chart-data"><summary>{t('View chart data')}</summary><div><table><caption>{t('Sales and purchases for the last seven days')}</caption><thead><tr><th scope="col">{t('Date')}</th><th scope="col">{t('Sales')}</th><th scope="col">{t('Purchases')}</th></tr></thead><tbody>{points.map(point=><tr key={point.date}><th scope="row">{new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',timeZone:'Asia/Dhaka'}).format(new Date(point.date))}</th><td>{amount(point.sales,locale)}</td><td>{amount(point.purchases,locale)}</td></tr>)}</tbody></table></div></details></>;
}

/** The pre-SaaS Overview presentation, backed exclusively by verified tenant/branch-scoped data. */
export function TenantDashboard({context,branch,onNavigate}:{context:WorkspaceBootstrap;branch:WorkspaceBranch;onNavigate:(view:string)=>void}){
 const {user}=useAuth(),{language,t}=useLanguage(),locale=language==='bn'?'bn-BD':'en-BD';
 const [snapshot,setSnapshot]=useState<Snapshot>(empty),[loading,setLoading]=useState(true),[reload,setReload]=useState(0);
 const canReport=context.permissions.includes('report:read')&&canWriteFeature(context.entitlements,'reports');
 const canMedicine=context.permissions.includes('medicine:read')&&canWriteFeature(context.entitlements,'catalog');
 const canStock=context.permissions.includes('stock:read')&&canWriteFeature(context.entitlements,'inventory');
 useEffect(()=>{
  let active=true;
  const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);
  const today=dhakaDate(new Date()),dates=Array.from({length:7},(_,index)=>daysBefore(today,6-index));
  const selection=(day:string):ReportSelection=>({branchId:branch.id,startDate:day,endDate:day,search:''});
  queueMicrotask(()=>{
   if(!active)return;setLoading(true);setSnapshot(empty);
   // Seven real, independently validated one-day summaries preserve the original
   // seven-column chart without using the legacy unscoped dashboard endpoint.
   const reports=canReport?Promise.allSettled(dates.map(day=>transport.report('summary',selection(day)))).then(results=>{
    const verified=results.map((result,index)=>result.status==='fulfilled'&&validTenantSummary(result.value,context.tenant.id,selection(dates[index]))?result.value as TenantSummary:null);
    return {today:verified[6],daily:verified.every(Boolean)?verified.map((value,index)=>({date:dates[index],sales:value!.summary.sales.netAfterReturns,purchases:value!.summary.purchases.netAfterReturns})):null,error:verified.some(value=>!value)};
   }):Promise.resolve({today:null,daily:null,error:false});
   const medicines=canMedicine?Promise.all([transport.medicines(branch.id,1,{isActive:'true'}),transport.medicines(branch.id,1,{hasStock:'false',isActive:'true'})]).then(([activeRows,emptyRows])=>{
    const valid=(value:unknown)=>validCatalogPage(value,1,(row):row is CatalogMedicine=>validCatalogMedicine(row,context.tenant.id,branch.id));
    if(!valid(activeRows)||!valid(emptyRows)||!activeRows.data.every((row:CatalogMedicine)=>row.isActive)||!emptyRows.data.every((row:CatalogMedicine)=>row.isActive&&row.stocks.every(stock=>stock.quantity===0)))throw new Error('Dashboard stock counts could not be verified.');
    return {activeMedicines:activeRows.meta.totalItems,noStock:emptyRows.meta.totalItems};
   }):Promise.resolve({activeMedicines:null,noStock:null});
   const expiring=canStock?transport.stocks(branch.id,1,{expiryStartDate:today,expiryEndDate:daysAfter(today,30)}).then(value=>{
    if(!validCatalogPage(value,1,(row):row is InventoryStock=>validInventoryStock(row,context.tenant.id,branch.id))||!value.data.every((row:InventoryStock)=>row.expiryDate.slice(0,10)>=today&&row.expiryDate.slice(0,10)<=daysAfter(today,30)))throw new Error('Expiry counts could not be verified.');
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
     today:reportResult.status==='fulfilled'?reportResult.value.today:null,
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
 },[context.tenant.id,context.permissions,branch.id,canReport,canMedicine,canStock,reload]);

 const activeSubscription=context.entitlements?.state==='ACTIVE';
 const now=new Date();
 const hour=Number(new Intl.DateTimeFormat('en-US',{hour:'numeric',hour12:false,timeZone:'Asia/Dhaka'}).format(now));
 const greeting=t(hour<12?'Good morning':hour<17?'Good afternoon':'Good evening');
 const firstName=(language==='bn'?user?.fullNameBangla||user?.fullName:user?.fullName)?.split(' ')[0]||t('there');
 const sales=snapshot.today?.summary.sales,purchases=snapshot.today?.summary.purchases,collections=snapshot.today?.summary.collections;
 const metrics=[
  {label:'Sales today',value:sales?amount(sales.netAfterReturns,locale):'—',support:sales?`${count(sales.count,locale)} ${t('completed bills')}`:'Today · completed sales',icon:ShoppingBag,tone:'mint'},
  {label:'Purchases today',value:purchases?amount(purchases.netAfterReturns,locale):'—',support:purchases?`${count(purchases.count,locale)} ${t('completed purchases')}`:'Today · received purchases',icon:ArrowDownLeft,tone:'blue'},
  {label:'Out of stock',value:count(snapshot.noStock,locale),support:'Medicines with no available stock',icon:AlertTriangle,tone:'amber'},
  {label:'Expiry watch',value:count(snapshot.expiring,locale),support:'Batches expiring in 30 days',icon:Clock3,tone:'rose'},
 ];
 const shortcuts=[
  {key:'pos',label:'Start a sale',description:'Open point of sale',icon:ShoppingBag,available:context.permissions.includes('sale:create')&&context.permissions.includes('medicine:read')&&canWriteFeature(context.entitlements,'pos')},
  {key:'inventory',label:'Check inventory',description:'Review branch stock',icon:PackageCheck,available:canStock},
  {key:'sales',label:'Review sales & dues',description:'Find invoices and collect payment',icon:Wallet,available:context.permissions.includes('sale:read')},
  {key:'purchases',label:'Record a purchase',description:'Receive new stock',icon:Boxes,available:context.permissions.includes('purchase:create')&&canWriteFeature(context.entitlements,'purchases')},
 ];
 return <section className="overview-page tenant-dashboard" aria-label={t('Shop dashboard')}>
  <div className="page-heading-row dashboard-welcome"><div><p className="eyebrow">{t('PHARMACY OVERVIEW')}</p><h1>{greeting}, {firstName}</h1><p className="page-subtitle">{t('Here’s what’s happening at your pharmacy today.')}</p></div>
   <div className="overview-context">{activeSubscription&&<span className="date-chip tenant-subscription-chip">{t('Subscription active')}</span>}<div className="date-chip"><CalendarDays size={16}/><span>{dateLabel(now,locale)}</span></div><button type="button" className="date-chip tenant-overview-refresh" aria-label={t('Refresh')} disabled={loading} onClick={()=>setReload(value=>value+1)}><RefreshCw size={16}/></button></div>
  </div>
  {!canReport&&<div className="notice-card"><AlertTriangle size={18}/><p>{t('Reports are not available for your current permissions or shop subscription.')}</p></div>}
  {snapshot.reportError&&<div className="notice-card notice-error" role="alert"><AlertTriangle size={18}/><p>{t(snapshot.reportError)}</p><button className="text-button" type="button" onClick={()=>setReload(value=>value+1)}><RefreshCw size={14}/>{t('Try again')}</button></div>}
  <section className="metric-grid" aria-label={t('Today’s pharmacy metrics')}>
   {loading?<DataSkeleton variant="report" rows={4}>{t('Loading activity…')}</DataSkeleton>:metrics.map(({label,value,support,icon:Icon,tone})=><article className="metric-card" key={label} data-tone={tone}><div className={`metric-icon metric-icon-${tone}`}><Icon size={19} strokeWidth={1.8}/></div><p className="metric-label">{t(label)}</p><p className="metric-value">{value}</p><p className="metric-support">{t(support)}</p></article>)}
  </section>
  {shortcuts.some(action=>action.available)&&<section className="overview-quick-actions" aria-label={t('Common pharmacy tasks')}><div className="overview-quick-heading"><div><p className="eyebrow">{t('QUICK ACTIONS')}</p><h2>{t('Get work started')}</h2></div><span>{t('Common tasks for your role')}</span></div>
   <div className="overview-quick-grid">{shortcuts.filter(action=>action.available).map(({key,label,description,icon:Icon})=><button type="button" key={key} data-primary={key==='pos'||undefined} onClick={()=>onNavigate(key)}><span><Icon size={18}/></span><div><strong>{t(label)}</strong><small>{t(description)}</small></div><ArrowUpRight size={15}/></button>)}</div>
  </section>}
  <div className="dashboard-grid"><section className="panel sales-panel"><div className="panel-heading"><div><h2>{t('Sales & purchases')}</h2><p>{t('Daily totals for the last 7 days')}</p></div><span className="period-pill">{t('Last 7 days')}</span></div>
   {loading?<DataSkeleton variant="report" rows={3}>{t('Loading activity…')}</DataSkeleton>:snapshot.daily?<DailyChart points={snapshot.daily} locale={locale} t={t}/>:<div className="chart-empty">{t(canReport?'No activity to display yet.':'Report access is needed to display activity.')}</div>}
   <div className="chart-legend"><span><i className="legend-sales"/>{t('Sales')}</span><span><i className="legend-purchases"/>{t('Purchases today')}</span></div>
  </section>
   <section className="panel inventory-panel"><div className="panel-heading"><div><h2>{t('Inventory pulse')}</h2><p>{t('Stock health at a glance')}</p></div><Boxes size={19} className="panel-heading-icon"/></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-good"><PackageCheck size={17}/></span><span>{t('Active medicines')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.activeMedicines,locale)}</strong></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-warning"><AlertTriangle size={17}/></span><span>{t('Out of stock')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.noStock,locale)}</strong></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-warning"><AlertTriangle size={17}/></span><span>{t('Low stock')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.lowStock,locale)}</strong></div>
    <div className="inventory-stat"><span className="inventory-stat-icon inventory-danger"><Pill size={17}/></span><span>{t('Expiring in 30 days')}</span><strong>{loading?<SkeletonBar className="skeleton-number"/>:count(snapshot.expiring,locale)}</strong></div>
    {snapshot.stockError&&<p className="tenant-dashboard-stock-error" role="alert">{t(snapshot.stockError)}</p>}
    {canStock&&<button type="button" className="dashboard-text-link" onClick={()=>onNavigate('inventory')}>{t('View inventory')}<ArrowRight size={15}/></button>}
    <div className="inventory-footnote">{t('Counts use verified branch inventory and expiry records.')}</div>
   </section>
  </div>
  <section className="panel cash-panel"><div className="cash-icon"><Wallet size={20}/></div><div className="cash-copy"><h2>{t('Net collections')}</h2><p>{t('Today · receipts minus refunds')}</p></div>
   <strong>{loading?<SkeletonBar className="skeleton-number"/>:collections?amount(collections.net,locale):'—'}</strong>
   {context.permissions.includes('cash-register:read')&&<button className="tenant-cash-open" type="button" onClick={()=>onNavigate('register')} aria-label={t('Cash register')}><ArrowUpRight size={18}/></button>}
  </section>
  {sales&&<p className="tenant-dashboard-due-note">{t('Sales due')}: <strong>{amount(sales.outstandingAtEnd,locale)}</strong> · {t('Outstanding across all invoices in this branch')}</p>}
 </section>;
}
