"use client";

import {useEffect,useState} from 'react';
import {AlertTriangle,ArrowDownLeft,ArrowUpRight,CalendarDays,ChartNoAxesCombined,Clock3,PackageX,RefreshCw,ShoppingCart,Wallet} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {DataSkeleton} from '@/components/ui/skeleton';
import type {WorkspaceBootstrap,WorkspaceBranch} from './workspace-contract';
import {canWriteFeature} from './entitlement-policy';
import {createWorkspaceClient} from './workspace-client';
import {validTenantSummary,reportCents,type TenantSummary,type ReportSelection} from './report-policy';
import {validCatalogPage,validCatalogMedicine,validInventoryStock,type CatalogMedicine,type InventoryStock} from './catalog-contract';
import './tenant-dashboard.css';

type Snapshot={today:TenantSummary|null;week:TenantSummary|null;activeMedicines:number|null;noStock:number|null;expiring:number|null;reportError:string;stockError:string};
const empty:Snapshot={today:null,week:null,activeMedicines:null,noStock:null,expiring:null,reportError:'',stockError:''};
const dhakaDate=(date:Date)=>new Date(date.getTime()+21600000).toISOString().slice(0,10);
const daysBefore=(date:string,days:number)=>new Date(Date.parse(date)-days*86400000).toISOString().slice(0,10);
const daysAfter=(date:string,days:number)=>daysBefore(date,-days);
const amount=(value:string,locale:string)=>new Intl.NumberFormat(locale,{style:'currency',currency:'BDT',maximumFractionDigits:0}).format(Number(reportCents(value))/100);
const number=(count:number|null,locale:string)=>count===null?'—':new Intl.NumberFormat(locale).format(count);

export function TenantDashboard({context,branch,onNavigate}:{context:WorkspaceBootstrap;branch:WorkspaceBranch;onNavigate:(view:string)=>void}){
 const {language,t}=useLanguage(),locale=language==='bn'?'bn-BD':'en-BD';
 const [snapshot,setSnapshot]=useState<Snapshot>(empty),[loading,setLoading]=useState(true),[reload,setReload]=useState(0);
 const canReport=context.permissions.includes('report:read')&&canWriteFeature(context.entitlements,'reports'),canMedicine=context.permissions.includes('medicine:read')&&canWriteFeature(context.entitlements,'catalog'),canStock=context.permissions.includes('stock:read')&&canWriteFeature(context.entitlements,'inventory');
 useEffect(()=>{
  let active=true;const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);
  const today=dhakaDate(new Date()),weekStart=daysBefore(today,6);
  const selection=(startDate:string):ReportSelection=>({branchId:branch.id,startDate,endDate:today,search:''});
  queueMicrotask(()=>{
   if(!active)return;setLoading(true);setSnapshot(empty);
   const reports=canReport?Promise.allSettled([transport.report('summary',selection(today)),transport.report('summary',selection(weekStart))]).then(([daily,weekly])=>{
    const validDaily=daily.status==='fulfilled'&&validTenantSummary(daily.value,context.tenant.id,selection(today));
    const validWeekly=weekly.status==='fulfilled'&&validTenantSummary(weekly.value,context.tenant.id,selection(weekStart));
    return {today:validDaily?daily.value as TenantSummary:null,week:validWeekly?weekly.value as TenantSummary:null,error:!validDaily||!validWeekly};
   }):Promise.resolve({today:null,week:null,error:false});
   const medicines=canMedicine?Promise.all([transport.medicines(branch.id,1,{isActive:'true'}),transport.medicines(branch.id,1,{hasStock:'false'})]).then(([activeRows,emptyRows])=>{
    const valid=(value:unknown)=>validCatalogPage(value,1,(row):row is CatalogMedicine=>validCatalogMedicine(row,context.tenant.id,branch.id));
    if(!valid(activeRows)||!valid(emptyRows)||!activeRows.data.every((row:CatalogMedicine)=>row.isActive)||!emptyRows.data.every((row:CatalogMedicine)=>row.stocks.every(stock=>stock.quantity===0)))throw new Error('Dashboard medicine counts could not be verified.');
    return {activeMedicines:activeRows.meta.totalItems,noStock:emptyRows.meta.totalItems};
   }):Promise.resolve({activeMedicines:null,noStock:null});
   const expiring=canStock?transport.stocks(branch.id,1,{expiryStartDate:today,expiryEndDate:daysAfter(today,30)}).then(value=>{
    if(!validCatalogPage(value,1,(row):row is InventoryStock=>validInventoryStock(row,context.tenant.id,branch.id))||!value.data.every((row:InventoryStock)=>row.expiryDate.slice(0,10)>=today&&row.expiryDate.slice(0,10)<=daysAfter(today,30)))throw new Error('Expiring stock count could not be verified.');
    return value.meta.totalItems;
   }):Promise.resolve(null);
   void Promise.allSettled([reports,medicines,expiring]).then(([reportResult,medicineResult,expiryResult])=>{
    if(!active)return;
    setSnapshot({
     today:reportResult.status==='fulfilled'?reportResult.value.today:null,
     week:reportResult.status==='fulfilled'?reportResult.value.week:null,
     activeMedicines:medicineResult.status==='fulfilled'?medicineResult.value.activeMedicines:null,
     noStock:medicineResult.status==='fulfilled'?medicineResult.value.noStock:null,
     expiring:expiryResult.status==='fulfilled'?expiryResult.value:null,
     reportError:reportResult.status==='rejected'||reportResult.value.error?'Some sales and purchase totals could not be loaded. Try again.':'',
     stockError:medicineResult.status==='rejected'||expiryResult.status==='rejected'?'Inventory counts could not be loaded. Try again.':'',
    });setLoading(false);
   });
  });
  return()=>{active=false;transport.dispose();};
 },[context.tenant.id,context.permissions,branch.id,canReport,canMedicine,canStock,reload]);
 const sales=snapshot.today?.summary.sales,purchases=snapshot.today?.summary.purchases,collections=snapshot.today?.summary.collections;
 const weeklySales=snapshot.week?.summary.sales.netAfterReturns??'0.00',weeklyPurchases=snapshot.week?.summary.purchases.netAfterReturns??'0.00';
 const salesMagnitude=Math.max(0,Number(reportCents(weeklySales))),purchaseMagnitude=Math.max(0,Number(reportCents(weeklyPurchases))),max=Math.max(1,salesMagnitude,purchaseMagnitude);
 const metrics=[
  {label:'Sales today',value:sales?amount(sales.netAfterReturns,locale):'—',detail:sales?`${number(sales.count,locale)} ${t('completed bills')}`:'Today · completed sales',icon:ShoppingCart,tone:'mint'},
  {label:'Purchases today',value:purchases?amount(purchases.netAfterReturns,locale):'—',detail:purchases?`${number(purchases.count,locale)} ${t('completed purchases')}`:'Today · received purchases',icon:ArrowDownLeft,tone:'blue'},
  {label:'Net collections',value:collections?amount(collections.net,locale):'—',detail:'Today · receipts minus refunds',icon:Wallet,tone:'amber'},
  {label:'Sales due',value:sales?amount(sales.outstandingAtEnd,locale):'—',detail:'Outstanding on today’s invoices',icon:Clock3,tone:'rose'},
 ];
 return <section className="tenant-dashboard" aria-label={t('Shop dashboard')}>
  <div className="tenant-dashboard-heading"><div><span>{t('PHARMACY OVERVIEW')}</span><h2>{t('Dashboard')}</h2><p>{context.tenant.name} · {branch.name} · {new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone:'Asia/Dhaka'}).format(new Date())}</p></div><button type="button" className="tenant-dashboard-refresh" disabled={loading} onClick={()=>setReload(value=>value+1)}><RefreshCw size={16}/>{t('Refresh')}</button></div>
  {!canReport&&<div className="tenant-dashboard-notice" role="note">{t('Reports are not available for your current permissions or shop subscription.')}</div>}
  {snapshot.reportError&&<div className="tenant-dashboard-notice tenant-dashboard-error" role="alert">{t(snapshot.reportError)}</div>}
  <div className="tenant-dashboard-metrics" aria-label={t('Today’s pharmacy metrics')}>
   {metrics.map(({label,value,detail,icon:Icon,tone})=><article key={label}><div className={`tenant-dashboard-icon tenant-dashboard-icon-${tone}`}><Icon size={21}/></div><span>{t(label)}</span><strong>{loading?<span className="tenant-dashboard-loading"/>:value}</strong><small>{t(detail)}</small></article>)}
  </div>
  <section className="tenant-dashboard-shortcuts" aria-label={t('Common pharmacy tasks')}><div><span>{t('QUICK ACTIONS')}</span><h3>{t('Get work started')}</h3></div><div className="tenant-dashboard-action-grid">
   {context.permissions.includes('sale:create')&&context.permissions.includes('medicine:read')&&canWriteFeature(context.entitlements,'pos')&&<button type="button" onClick={()=>onNavigate('pos')}><ShoppingCart size={19}/><span>{t('Start a sale')}<small>{t('Point of sale')}</small></span><ArrowUpRight size={16}/></button>}
   {canStock&&<button type="button" onClick={()=>onNavigate('inventory')}><PackageX size={19}/><span>{t('Check inventory')}<small>{t('Review branch stock')}</small></span><ArrowUpRight size={16}/></button>}
   {context.permissions.includes('purchase:create')&&canWriteFeature(context.entitlements,'purchases')&&<button type="button" onClick={()=>onNavigate('purchases')}><ArrowDownLeft size={19}/><span>{t('Record a purchase')}<small>{t('Receive new stock')}</small></span><ArrowUpRight size={16}/></button>}
   {canReport&&<button type="button" onClick={()=>onNavigate('reports')}><ChartNoAxesCombined size={19}/><span>{t('View reports')}<small>{t('Sales & purchases')}</small></span><ArrowUpRight size={16}/></button>}
  </div></section>
  <div className="tenant-dashboard-lower">
   <section className="tenant-dashboard-panel" aria-label={t('Sales & purchases')}><div className="tenant-dashboard-panel-heading"><div><h3>{t('Sales & purchases')}</h3><p>{t('Net totals for the last 7 days')}</p></div><span><CalendarDays size={14}/>{t('Last 7 days')}</span></div>
    {loading?<DataSkeleton variant="report" rows={2}>{t('Loading activity…')}</DataSkeleton>:snapshot.week?<div className="tenant-dashboard-chart">
      {[{label:'Sales',value:weeklySales,width:(salesMagnitude/max)*100,tone:'sales'},{label:'Purchases',value:weeklyPurchases,width:(purchaseMagnitude/max)*100,tone:'purchases'}].map(item=><div key={item.label}><div className="tenant-dashboard-chart-label"><span>{t(item.label)}</span><strong>{amount(item.value,locale)}</strong></div><div className="tenant-dashboard-track"><div className={`tenant-dashboard-bar tenant-dashboard-bar-${item.tone}`} style={{width:`${item.width}%`}}/></div></div>)}
     </div>:<p className="tenant-dashboard-empty">{t(canReport?'Sales and purchases are unavailable for this period.':'Report access is needed to display activity.')}</p>}
    <p className="tenant-dashboard-footnote">{t('Completed invoices after returns. Purchases are not deducted as profit.')}</p>
   </section>
   <section className="tenant-dashboard-panel" aria-label={t('Inventory pulse')}><div className="tenant-dashboard-panel-heading"><div><h3>{t('Inventory pulse')}</h3><p>{t('Stock health at a glance')}</p></div><AlertTriangle size={19}/></div>
    {[{label:'Active medicines',value:snapshot.activeMedicines},{label:'Out of stock',value:snapshot.noStock},{label:'Expiring in 30 days',value:snapshot.expiring}].filter((item,index)=>index<2?canMedicine:canStock).map(item=><div className="tenant-dashboard-inventory-row" key={item.label}><span>{t(item.label)}</span><strong>{loading?'…':number(item.value,locale)}</strong></div>)}
    {snapshot.stockError&&<p className="tenant-dashboard-error" role="alert">{t(snapshot.stockError)}</p>}
    {!canMedicine&&!canStock&&<p className="tenant-dashboard-empty">{t('Inventory read access is required.')}</p>}
    {canStock&&<button type="button" className="tenant-dashboard-link" onClick={()=>onNavigate('inventory')}>{t('Open inventory')} <ArrowUpRight size={16}/></button>}
   </section>
  </div>
 </section>;
}
