"use client";
import { useCallback,useEffect,useId,useRef,useState,type FormEvent,type RefObject } from 'react';
import { ArrowUpRight,Barcode,Boxes,ClipboardList,Database,Filter,LayoutGrid,List,Package,PackagePlus,Search,Truck,X } from 'lucide-react';
import { DataSkeleton } from '@/components/ui/skeleton';
import { Select } from '@/components/ui/select';
import { useLanguage } from '@/lib/i18n/language-provider';
import { sessionBoundary } from '@/lib/api/session-boundary';
import { type ShopContext } from './shop-contract';
import { type WorkspaceBranch } from './workspace-contract';
import { createWorkspaceClient,WorkspaceError } from './workspace-client';
import { type CatalogMedicine,type InventoryStock,type CatalogMeta,validCatalogMedicine,validInventoryStock,validCatalogPage } from './catalog-contract';
import { MedicineEditor } from './medicine-editor';
import { ReferencePicker } from './reference-picker';
import { medicineReferences } from './medicine-form-policy';
import { StockEditor } from './stock-editor';
import { type StockMovement,validStockMovement,movementLabels } from './history-contract';
import { HistoryDetail } from './history-detail';
import { BulkEditor } from './bulk-editor';
import {MasterManager} from './master-manager';
import {SupplierManager} from './supplier-manager';
import {PurchaseEditor} from './purchase-editor';
import {PurchaseManager} from './purchase-manager';
import {stockExpiryStatus} from './stock-expiry-policy';
import './tenant-catalog-ux.css';

type Tab='medicines'|'stocks'|'history';type Client=ReturnType<typeof createWorkspaceClient>;
const formatMoney=(value:number|string)=>`BDT ${Number(value).toFixed(2)}`;
export function TenantCatalog({context,branch,writesEnabled=false,initialTab,detailId=null,onDetailChange}:{context:ShopContext;branch:WorkspaceBranch;writesEnabled?:boolean;initialTab?:Tab;detailId?:string|null;onDetailChange?:(id:string|null)=>void}){
 const {t,language}=useLanguage();const defaultTab=initialTab&&context.permissions.includes(initialTab==='medicines'?'medicine:read':'stock:read')?initialTab:context.permissions.includes('medicine:read')?'medicines':'stocks';
 const [tab,setTab]=useState<Tab>(defaultTab),[search,setSearch]=useState(''),[draft,setDraft]=useState<Record<string,string>>({});
 const [medicineView,setMedicineView]=useState<'cards'|'table'>('cards');
 const [inventoryView,setInventoryView]=useState<'cards'|'table'>('table');
 const [bulk,setBulk]=useState<'import'|'prices'|null>(null);
 const [mastersOpen,setMastersOpen]=useState(false);
 const [suppliersOpen,setSuppliersOpen]=useState(false);
 const [purchaseOpen,setPurchaseOpen]=useState(false);
 const [purchasesOpen,setPurchasesOpen]=useState(false);
 const [query,setQuery]=useState<{page:number;filters:Record<string,string>}>({page:1,filters:{}}),[retry,setRetry]=useState(0);
 const [medicines,setMedicines]=useState<CatalogMedicine[]>([]),[stocks,setStocks]=useState<InventoryStock[]>([]),[meta,setMeta]=useState<CatalogMeta|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [detail,setDetail]=useState<CatalogMedicine|null>(null),[detailLoading,setDetailLoading]=useState(false);
 const [editor,setEditor]=useState<{id:string|null}|null>(null),[notice,setNotice]=useState('');
 const [stockEditor,setStockEditor]=useState<{stockId?:string;medicineId?:string;transfer?:boolean}|null>(null);
 const [history,setHistory]=useState<StockMovement[]>([]),[movement,setMovement]=useState<StockMovement|null>(null),[historyStockName,setHistoryStockName]=useState('');
 const client=useRef<Client|null>(null),revision=useRef(0),detailRevision=useRef(0),syncedDetailId=useRef<string|null>(null),filterTrigger=useRef<HTMLButtonElement>(null),filterId=useId();
 const filterDialog=useRef<HTMLDialogElement>(null);
 const detailTrigger=useRef<HTMLElement|null>(null),detailWasOpen=useRef(false),cancelledDetailId=useRef<string|null>(null),loadingDialog=useRef<HTMLDialogElement>(null);
 const [filtersOpen,setFiltersOpen]=useState(false);
 function closeFilters(){setFiltersOpen(false);filterTrigger.current?.focus({preventScroll:true});}
 useEffect(()=>{const node=filterDialog.current;if(!node)return;if(filtersOpen){if(!node.open)node.showModal();}else if(node.open)node.close();},[filtersOpen]);
 const invalidate=useCallback(()=>{revision.current++;detailRevision.current++;},[]);
 useEffect(()=>{
  const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);client.current=transport;const current=++revision.current;let active=true;
  queueMicrotask(()=>{if(!active)return;setLoading(true);setError('');setMedicines([]);setStocks([]);setHistory([]);setMeta(null);
   void transport[tab](branch.id,query.page,query.filters).then(value=>{
    if(current!==revision.current)return;
    if(tab==='medicines'){
     if(!validCatalogPage(value,query.page,(row):row is CatalogMedicine=>validCatalogMedicine(row,context.tenant.id,branch.id)))throw new Error('Invalid catalog response');
     setMedicines(value.data);setMeta(value.meta);
    }else if(tab==='history'){
     if(!validCatalogPage(value,query.page,(row):row is StockMovement=>validStockMovement(row,context.tenant.id,branch.id)))throw new Error('Invalid stock history response');setHistory(value.data);setMeta(value.meta);
    }else{
     if(!validCatalogPage(value,query.page,(row):row is InventoryStock=>validInventoryStock(row,context.tenant.id,branch.id)))throw new Error('Invalid inventory response');
     setStocks(value.data);setMeta(value.meta);
    }
   }).catch(cause=>{if(current===revision.current)setError(cause instanceof WorkspaceError?cause.message:t(tab==='history'?'Stock history could not be loaded. Please try again.':'Medicines could not be loaded. Please try again.'));}).finally(()=>{if(current===revision.current)setLoading(false);});
  });
  return()=>{active=false;invalidate();transport.dispose();client.current=null;};
 },[context,branch.id,tab,query,retry,t,invalidate]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active||editor||stockEditor||detailId===syncedDetailId.current)return;syncedDetailId.current=detailId;if(!detailId){cancelledDetailId.current=null;if(detail)setDetail(null);return;}if(detailId===cancelledDetailId.current)return;if(detail?.id!==detailId&&!detailLoading&&client.current)void open(detailId).then(ok=>{if(!ok)onDetailChange?.(null);});});return()=>{active=false;};},[detailId,detail,detailLoading,editor,stockEditor]);
 function changeTab(next:Tab){if(next===tab)return;syncedDetailId.current=null;setDetail(null);setMovement(null);onDetailChange?.(null);setTab(next);setDraft({});setSearch('');setHistoryStockName('');setQuery({page:1,filters:{}});closeFilters();}
 function apply(event:FormEvent){event.preventDefault();const start=draft[tab==='history'?'startDate':'expiryStartDate'],end=draft[tab==='history'?'endDate':'expiryEndDate'];if(start&&end&&start>end){setError(t('Start date must be on or before end date'));return;}setQuery({page:1,filters:{...draft,search}});closeFilters();}
 async function open(id:string):Promise<boolean>{
  const transport=client.current;if(!transport)return false;const current=++detailRevision.current;syncedDetailId.current=id;setDetail(null);setDetailLoading(true);setError('');
  try{const row=await transport.medicine(id,branch.id);if(current!==detailRevision.current)return false;if(!validCatalogMedicine(row,context.tenant.id,branch.id)||row.id!==id)throw new Error('Invalid medicine response');setDetail(row);return true;}
  catch(cause){if(current===detailRevision.current){setError(cause instanceof WorkspaceError?cause.message:t('Medicine details could not be loaded. Please try again.'));if(cause instanceof WorkspaceError&&(cause.status===401||cause.status===403)){setMedicines([]);setStocks([]);setMeta(null);}}return false;}
  finally{if(current===detailRevision.current)setDetailLoading(false);}
 }
 const loadingOpen=detailLoading&&!detail&&!editor&&!stockEditor;
 useEffect(()=>{const anyOpen=!!detail||!!movement||detailLoading;if(anyOpen)detailWasOpen.current=true;else if(detailWasOpen.current){detailWasOpen.current=false;if(detailTrigger.current?.isConnected)detailTrigger.current.focus({preventScroll:true});detailTrigger.current=null;}},[detail,movement,detailLoading]);
 useEffect(()=>{const node=loadingDialog.current;if(!node)return;if(loadingOpen){if(!node.open)node.showModal();}else if(node.open)node.close();},[loadingOpen]);
 function cancelDetailLoad(){const id=syncedDetailId.current;detailRevision.current++;if(id)cancelledDetailId.current=id;syncedDetailId.current=null;setDetailLoading(false);onDetailChange?.(null);}
 function showMedicine(trigger:HTMLElement,id:string){detailTrigger.current=trigger;onDetailChange?.(id);void open(id);}
 const fields=tab==='medicines'?[['barcode','Barcode'],['unit','Unit'],['dosageForm','Dosage form'],['strength','Strength']]:tab==='history'?[['batchNumber','Batch number']]:[['batchNumber','Batch number'],['rackNumber','Rack'],['unit','Unit']];
 const available=(['medicines','stocks','history']as const).filter(value=>context.permissions.includes(value==='medicines'?'medicine:read':'stock:read'));
 const activeFilterCount=Object.entries(query.filters).filter(([key,value])=>!['search','sortBy','sortOrder'].includes(key)&&Boolean(value.trim())).length;
 const medicineSort=`${query.filters.sortBy??'createdAt'}:${query.filters.sortOrder??'desc'}`;
 const showStockHistory=(row:InventoryStock)=>{syncedDetailId.current=null;setDetail(null);setMovement(null);onDetailChange?.(null);setTab('history');setSearch('');setHistoryStockName(`${row.medicine.name} · ${row.batchNumber}`);setDraft({stockId:row.id});setQuery({page:1,filters:{stockId:row.id}});};
 const adjustStock=writesEnabled&&context.permissions.includes('stock:update')?(row:InventoryStock)=>setStockEditor({stockId:row.id}):undefined;
 const transferStock=writesEnabled&&context.permissions.includes('stock:update')?(row:InventoryStock)=>setStockEditor({stockId:row.id,transfer:true}):undefined;
 if(!available.length)return null;
 return <section className="tenant-catalog" aria-label={t('Shop medicines and inventory')}>
  <div className="tenant-catalog-tabs" role="tablist" aria-label={t('Pharmacy views')}>{available.map(value=><button type="button" role="tab" aria-selected={tab===value} aria-controls={`${filterId}-results`} id={`${filterId}-${value}`} key={value} onClick={()=>changeTab(value)}>{t(value==='medicines'?'Medicine catalog':value==='history'?'Stock history':'Inventory')}</button>)}</div>
  <div className="tenant-catalog-actions">
  {writesEnabled&&context.permissions.includes('medicine:create')&&<button type="button" className="tenant-catalog-add" data-primary={tab==='medicines'||undefined} onClick={()=>{setNotice('');setEditor({id:null});}}>{t('Add medicine')}</button>}
  {writesEnabled&&context.permissions.includes('medicine:create')&&<button type="button" className="tenant-catalog-add" onClick={()=>{setNotice('');setBulk('import');}}>{t('Import medicines')}</button>}
  {writesEnabled&&context.permissions.includes('medicine:update')&&context.permissions.includes('stock:read')&&<button type="button" className="tenant-catalog-add" onClick={()=>{setNotice('');setBulk('prices');}}>{t('Bulk price update')}</button>}
  {writesEnabled&&context.permissions.includes('stock:create')&&context.permissions.includes('medicine:read')&&<button type="button" className="tenant-catalog-add" data-primary={tab==='stocks'||undefined} onClick={()=>{setNotice('');setStockEditor({});}}>{t('Opening stock')}</button>}
  </div>
  {notice&&<p role="status" className="tenant-save-notice">{t(notice)}</p>}
  <form onSubmit={event=>{event.preventDefault();setQuery(current=>({page:1,filters:{...current.filters,search}}));}} className="tenant-catalog-search"><label><Search size={17}/><input aria-label={t('Search shop medicines')} value={search} onChange={event=>setSearch(event.target.value)} maxLength={tab==='history'?100:200} placeholder={t('Search name or generic…')}/></label><button type="submit">{t('Search')}</button><button ref={filterTrigger} type="button" aria-label={t('Filters')} aria-description={activeFilterCount>0?`${t('Active filters')}: ${activeFilterCount}`:undefined} aria-expanded={filtersOpen} aria-controls={filtersOpen?filterId:undefined} data-active={activeFilterCount>0||undefined} onClick={()=>{if(filtersOpen){closeFilters();return;}setDraft(query.filters);setFiltersOpen(true);}}><Filter size={16}/>{t('Filters')}{activeFilterCount>0&&<span className="tenant-filter-count">{activeFilterCount}</span>}</button></form>
  {tab==='medicines'&&<div className="tenant-catalog-view-toolbar"><label>{t('Sort by')}<Select aria-label={t('Sort catalog medicines')} value={medicineSort} onChange={e=>{const [sortBy,sortOrder]=e.target.value.split(':');setQuery(value=>({page:1,filters:{...value.filters,sortBy,sortOrder}}));}}><option value="createdAt:desc">{t('Recently added')}</option><option value="createdAt:asc">{t('Oldest first')}</option><option value="name:asc">{t('Name A–Z')}</option><option value="name:desc">{t('Name Z–A')}</option><option value="salePrice:asc">{t('Price: low to high')}</option><option value="salePrice:desc">{t('Price: high to low')}</option></Select></label><div role="group" className="tenant-catalog-view-switch" aria-label={t('Catalog view')}><button type="button" aria-label={t('Card mode')} aria-pressed={medicineView==='cards'} onClick={()=>setMedicineView('cards')}><LayoutGrid size={17}/>{t('Card mode')}</button><button type="button" aria-label={t('List mode')} aria-pressed={medicineView==='table'} onClick={()=>setMedicineView('table')}><List size={17}/>{t('List mode')}</button></div></div>}
  {tab==='stocks'&&<div className="tenant-catalog-view-toolbar tenant-inventory-view-toolbar"><span>{t('Inventory batches')}</span><div role="group" className="tenant-catalog-view-switch" aria-label={t('Inventory view')}><button type="button" aria-label={t('Card mode')} aria-pressed={inventoryView==='cards'} onClick={()=>setInventoryView('cards')}><LayoutGrid size={17}/>{t('Card mode')}</button><button type="button" aria-label={t('List mode')} aria-pressed={inventoryView==='table'} onClick={()=>setInventoryView('table')}><List size={17}/>{t('List mode')}</button></div></div>}
  <dialog ref={filterDialog} className="tenant-medicine-dialog workspace-branch-dialog tenant-filter-modal" aria-label={t('Medicine filters')} onCancel={e=>{e.preventDefault();closeFilters();}} onClick={e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeFilters();}}>{filtersOpen&&<div className="tenant-filter-body"><header><h2>{t('Medicine filters')}</h2><button type="button" aria-label={t('Close filters')} onClick={closeFilters}><X size={18}/></button></header><form onSubmit={apply}>
   {fields.map(([key,label])=><label key={key}><span>{t(label)}</span><input value={draft[key]??''} onChange={event=>setDraft(value=>({...value,[key]:event.target.value}))} maxLength={tab==='history'?100:200}/></label>)}
   {tab==='medicines'&&<details className="tenant-catalog-advanced-filters"><summary>{t('Advanced name filters')}</summary><div>{([['name','Exact medicine name'],['nameBangla','Exact Bangla medicine name'],['genericName','Exact generic name'],['genericNameBangla','Exact Bangla generic name']]as const).map(([key,label])=><label key={key}><span>{t(label)}</span><input maxLength={200} value={draft[key]??''} onChange={e=>setDraft(value=>({...value,[key]:e.target.value}))}/></label>)}</div></details>}
   {tab!=='history'&&<div className="tenant-reference-filters">{medicineReferences.filter(ref=>tab==='medicines'||ref.key==='medicineManufacturerId').map(ref=><div className="tenant-editor-reference" key={ref.key}><span>{t(ref.label)}</span><ReferencePicker tenantId={context.tenant.id} kind={ref.kind} label={ref.label} value={draft[ref.key]??''} canRead={context.permissions.includes(ref.permission)} onChange={id=>setDraft(value=>({...value,[ref.key]:id}))}/></div>)}</div>}
   {tab==='stocks'&&<div className="tenant-editor-reference"><span>{t('Stock medicine')}</span><ReferencePicker tenantId={context.tenant.id} branchId={branch.id} kind="stock-medicines" label="Stock medicine" value={draft.medicineId??''} canRead={context.permissions.includes('medicine:read')} onChange={id=>setDraft(value=>({...value,medicineId:id}))}/></div>}
   {tab==='history'&&<><label><span>{t('Direction')}</span><Select aria-label={t('Movement direction')} value={draft.type??''} onChange={event=>setDraft(value=>({...value,type:event.target.value}))}><option value="">{t('All')}</option><option value="in">{t('In')}</option><option value="out">{t('Out')}</option></Select></label><label><span>{t('Change type')}</span><Select aria-label={t('Movement change type')} value={draft.stockChangeType??''} onChange={event=>setDraft(value=>({...value,stockChangeType:event.target.value}))}><option value="">{t('All')}</option>{Object.entries(movementLabels).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</Select></label><div className="tenant-editor-reference"><span>{t('Medicine')}</span><ReferencePicker tenantId={context.tenant.id} branchId={branch.id} kind="history-medicines" label="History medicine" value={draft.medicineId??''} canRead={context.permissions.includes('medicine:read')} onChange={id=>setDraft(value=>({...value,medicineId:id}))}/></div></>}
   {tab==='medicines'?<><label><span>{t('Branch catalog scope')}</span><Select aria-label={t('Branch catalog scope')} value={draft.registeredOnly??''} onChange={event=>setDraft(value=>({...value,registeredOnly:event.target.value}))}><option value="">{t('Registered in this branch')}</option><option value="false">{t('All shop medicines')}</option></Select></label><label><span>{t('Status')}</span><Select aria-label={t('Medicine status')} value={draft.isActive??''} onChange={event=>setDraft(value=>({...value,isActive:event.target.value}))}><option value="">{t('All')}</option><option value="true">{t('Active')}</option><option value="false">{t('Inactive')}</option></Select></label><label><span>{t('Stock')}</span><Select aria-label={t('Medicine stock')} value={draft.hasStock??''} onChange={event=>setDraft(value=>({...value,hasStock:event.target.value}))}><option value="">{t('All registered')}</option><option value="true">{t('In stock')}</option><option value="false">{t('No stock')}</option></Select></label></>:<>{(tab==='history'?[['startDate','From date'],['endDate','To date']]:[['expiryStartDate','Expiry from'],['expiryEndDate','Expiry to']]).map(([key,label])=><label key={key}><span>{t(label)}</span><input type="date" value={draft[key]??''} onChange={event=>setDraft(value=>({...value,[key]:event.target.value}))}/></label>)}</>}
   <button type="submit">{t('Apply filters')}</button><button type="button" onClick={()=>{setDraft({});setSearch('');setHistoryStockName('');setQuery({page:1,filters:{}});closeFilters();}}>{t('Clear filters')}</button></form></div>}</dialog>
  <p className="tenant-catalog-context">{t(tab==='history'?'History dates use Asia/Dhaka. Movement quantity is not a running balance.':'Recorded stock includes expired batches; verify expiry before sale.')}</p>
  {tab==='history'&&historyStockName&&<p className="tenant-history-focus">{historyStockName}<button type="button" onClick={()=>{setHistoryStockName('');setDraft(value=>{const next={...value};delete next.stockId;return next;});setQuery(value=>{const filters={...value.filters};delete filters.stockId;return {page:1,filters};});}}>{t('Clear batch selection')}</button></p>}
  {error&&<div role="alert" className="shop-access-error"><p>{error}</p><button type="button" onClick={()=>setRetry(value=>value+1)}>{t('Retry')}</button></div>}
  <div role="tabpanel" id={`${filterId}-results`} aria-labelledby={`${filterId}-${tab}`} aria-busy={loading||detailLoading}>
   {loading?<DataSkeleton variant={tab==='medicines'&&medicineView==='cards'||tab==='stocks'&&inventoryView==='cards'?'cards':'table'} rows={4}>{t('Loading…')}</DataSkeleton>:<>
    {tab==='medicines'?(medicineView==='table'?<MedicineTable rows={medicines} t={t} onDetails={(row,trigger)=>showMedicine(trigger,row.id)}/>:<div className="tenant-medicine-grid">{medicines.map(row=><button type="button" className="tenant-medicine tenant-catalog-medicine-card" key={row.id} aria-label={`${t('View medicine details')} ${row.name}`} onClick={e=>showMedicine(e.currentTarget,row.id)}><span className="tenant-catalog-medicine-top"><span className="tenant-catalog-medicine-icon"><Package size={21}/></span><span className={`tenant-catalog-medicine-status ${row.isActive?'is-active':'is-inactive'}`}>{t(row.isActive?'Active':'Inactive')}</span></span><strong className="tenant-catalog-medicine-name">{row.name}</strong><span className="tenant-catalog-medicine-generic">{row.genericName||row.unit}</span><span className="tenant-catalog-medicine-meta"><span><Boxes size={14}/>{row.stocks.length} {t('batches')}</span><span>{t('Recorded qty')}: {row.stocks.reduce((sum,item)=>sum+item.quantity,0)} {row.unit}</span></span><span className="tenant-catalog-medicine-footer"><span><small>{t('Sale price')}</small><b>{formatMoney(row.salePrice)}</b></span><span className="tenant-catalog-medicine-arrow" aria-hidden="true"><ArrowUpRight size={18}/></span></span></button>)}</div>):tab==='history'?<HistoryTable rows={history} language={language} t={t} onDetails={setMovement} detailTrigger={detailTrigger}/>:inventoryView==='cards'?<InventoryCards rows={stocks} t={t} onHistory={showStockHistory} onAdjust={adjustStock} onTransfer={transferStock}/>:<InventoryTable rows={stocks} t={t} onHistory={showStockHistory} onAdjust={adjustStock} onTransfer={transferStock}/>}
    {!error&&!(tab==='medicines'?medicines.length:tab==='history'?history.length:stocks.length)&&<p role="status" className="tenant-catalog-empty">{t('No matching records in this branch.')}</p>}
   </>}
  </div>
  <footer className="tenant-catalog-footer" aria-label={t('Catalog tools and results')}>
   {meta&&<span className="tenant-catalog-result-count" role="status">{meta.totalItems} {t('records')} · {t('Page')} {meta.page} / {Math.max(1,meta.totalPages)}</span>}
   <div className="tenant-catalog-related-actions" role="group" aria-label={t('Catalog tools')}>
    {medicineReferences.some(ref=>context.permissions.includes(ref.permission))&&<button type="button" onClick={()=>setMastersOpen(true)}><Database size={16} aria-hidden="true"/>{t('Catalog master data')}</button>}
    {context.permissions.includes('supplier:read')&&<button type="button" onClick={()=>setSuppliersOpen(true)}><Truck size={16} aria-hidden="true"/>{t('Shop suppliers')}</button>}
    {writesEnabled&&['purchase:create','medicine:read','supplier:read'].every(permission=>context.permissions.includes(permission))&&<button type="button" onClick={()=>setPurchaseOpen(true)}><PackagePlus size={16} aria-hidden="true"/>{t('New purchase')}</button>}
    {context.permissions.includes('purchase:read')&&<button type="button" onClick={()=>setPurchasesOpen(true)}><ClipboardList size={16} aria-hidden="true"/>{t('Branch purchases')}</button>}
   </div>
   {meta&&<nav className="tenant-catalog-pages" aria-label={t('Results pages')}><button type="button" disabled={!meta.hasPreviousPage} onClick={()=>setQuery(value=>({...value,page:value.page-1}))}>{t('Previous')}</button><button type="button" disabled={!meta.hasNextPage} onClick={()=>setQuery(value=>({...value,page:value.page+1}))}>{t('Next')}</button></nav>}
  </footer>
  <dialog ref={loadingDialog} className="tenant-medicine-dialog workspace-branch-dialog" aria-label={t('Loading medicine details…')} onCancel={e=>{e.preventDefault();cancelDetailLoad();}} onClick={e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancelDetailLoad();}}>{loadingOpen&&<><header><h2>{t('Loading medicine details…')}</h2><button type="button" onClick={cancelDetailLoad} aria-label={t('Close medicine details')}><X size={18}/></button></header><DataSkeleton rows={3}>{t('Loading medicine details…')}</DataSkeleton></>}</dialog>
  {detail&&<MedicineDetails medicine={detail} onOpening={writesEnabled&&detail.isActive&&context.permissions.includes('stock:create')?()=>{setStockEditor({medicineId:detail.id});setDetail(null);}:undefined} onEdit={writesEnabled&&context.permissions.includes('medicine:update')?()=>{setDetail(null);setEditor({id:detail.id});}:undefined} onClose={()=>{detailRevision.current++;syncedDetailId.current=null;setDetail(null);onDetailChange?.(null);}}/>}
  {editor&&<MedicineEditor context={context} branchId={branch.id} id={editor.id} onClose={()=>setEditor(null)} onSaved={created=>{setEditor(null);setDetail(null);setNotice(created?'Medicine saved. Register opening stock separately to show it in this branch.':'Medicine changes saved.');setRetry(value=>value+1);}}/>}
  {stockEditor&&<StockEditor context={context} branch={branch} stockId={stockEditor.stockId} initialMedicineId={stockEditor.medicineId} transfer={stockEditor.transfer} onClose={()=>setStockEditor(null)} onSaved={()=>{setStockEditor(null);setDetail(null);setNotice(stockEditor.transfer?'Transfer confirmed.':'Stock save confirmed.');setRetry(value=>value+1);}}/>}
  {movement&&<HistoryDetail row={movement} context={context} branch={branch} onClose={()=>setMovement(null)}/>}
  {mastersOpen&&<MasterManager context={context} writesEnabled={writesEnabled} onClose={()=>setMastersOpen(false)}/>}
  {suppliersOpen&&<SupplierManager context={context} writesEnabled={writesEnabled} onClose={()=>setSuppliersOpen(false)}/>}
  {purchaseOpen&&<PurchaseEditor context={context} branch={branch} onClose={()=>setPurchaseOpen(false)} onSaved={reference=>{setPurchaseOpen(false);setNotice(`${t('Purchase saved')}: ${reference}`);setRetry(value=>value+1);}}/>}
  {purchasesOpen&&<PurchaseManager context={context} branch={branch} writesEnabled={writesEnabled} onClose={()=>{setPurchasesOpen(false);setRetry(value=>value+1);}}/>}
  {bulk&&<BulkEditor mode={bulk} context={context} branch={branch} onClose={()=>setBulk(null)} onSaved={()=>{setNotice(bulk==='import'?'Import confirmed. Register opening stock separately to show medicines in this branch.':'Batch price updates confirmed.');setBulk(null);setRetry(value=>value+1);}}/>}
 </section>;
}
function MedicineTable({rows,t,onDetails}:{rows:CatalogMedicine[];t:(key:string)=>string;onDetails:(row:CatalogMedicine,trigger:HTMLElement)=>void}){
 return <div className="tenant-stock-table tenant-catalog-responsive-table tenant-catalog-medicine-table" tabIndex={0} aria-label={t('Medicine catalog table')}><table><thead><tr>{['Medicine','Generic','Barcode','Sale price','Stock','Status','Actions'].map(label=><th key={label} scope="col">{t(label)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}><td data-label={t('Medicine')}><strong>{row.name}</strong></td><td data-label={t('Generic')}>{row.genericName||'—'}</td><td data-label={t('Barcode')}>{row.barcode||'—'}</td><td data-label={t('Sale price')}>{formatMoney(row.salePrice)}</td><td data-label={t('Stock')}><span className="tenant-catalog-stock-cell">{row.stocks.reduce((sum,item)=>sum+item.quantity,0)} {row.unit}<small>{row.stocks.length} {t('batches')}</small></span></td><td data-label={t('Status')}><span className={`tenant-catalog-medicine-status ${row.isActive?'is-active':'is-inactive'}`}>{t(row.isActive?'Active':'Inactive')}</span></td><td data-label={t('Actions')}><button type="button" className="tenant-catalog-table-details" aria-label={`${t('View medicine details')} ${row.name}`} onClick={e=>onDetails(row,e.currentTarget)}>{t('Details')}</button></td></tr>)}</tbody></table></div>;
}
type InventoryActionsProps={row:InventoryStock;t:(key:string)=>string;onHistory:(row:InventoryStock)=>void;onAdjust?:(row:InventoryStock)=>void;onTransfer?:(row:InventoryStock)=>void};
function InventoryExpiry({date,t}:{date:string;t:(key:string)=>string}){
 const status=stockExpiryStatus(date);
 return <span className="tenant-inventory-expiry-detail"><time dateTime={date.slice(0,10)}>{date.slice(0,10)}</time><span className={`tenant-inventory-expiry is-${status}`} data-expiry-status={status}>{t(status==='expired'?'Expired':status==='soon'?'Expiring soon':'Expiry valid')}</span></span>;
}
function InventoryActions({row,t,onHistory,onAdjust,onTransfer}:InventoryActionsProps){
 return <div className="tenant-stock-actions"><button type="button" aria-label={`${t('View history')} ${row.medicine.name} ${row.batchNumber}`} onClick={()=>onHistory(row)}>{t('View history')}</button>{onAdjust&&<button type="button" aria-label={`${t('Adjust stock')} ${row.medicine.name} ${row.batchNumber}`} onClick={()=>onAdjust(row)}>{t('Adjust stock')}</button>}{onTransfer&&<button type="button" aria-label={`${t('Transfer stock')} ${row.medicine.name} ${row.batchNumber}`} onClick={()=>onTransfer(row)}>{t('Transfer stock')}</button>}</div>;
}
function InventoryCards({rows,t,onHistory,onAdjust,onTransfer}:Omit<InventoryActionsProps,'row'>&{rows:InventoryStock[]}){
 return <div className="tenant-inventory-grid" aria-label={t('Inventory batches')}>{rows.map(row=><article className="tenant-inventory-card" key={row.id}>
  <header><span className="tenant-inventory-card-icon" aria-hidden="true"><Boxes size={20}/></span><span className="tenant-inventory-card-title"><strong>{row.medicine.name}</strong><small>{t('Batch number')}: {row.batchNumber}</small></span></header>
  <div className="tenant-inventory-card-info"><div><span>{t('Quantity')}</span><strong className={`tenant-catalog-quantity${row.quantity===0?' is-empty':''}`}>{row.quantity} {row.unit}</strong></div><div><span>{t('MRP')}</span><strong>{formatMoney(row.mrp)}</strong></div><div><span>{t('Rack')}</span><strong>{row.rackNumber||'—'}</strong></div><div><span>{t('Expiry')}</span><InventoryExpiry date={row.expiryDate} t={t}/></div></div>
  <InventoryActions row={row} t={t} onHistory={onHistory} onAdjust={onAdjust} onTransfer={onTransfer}/>
 </article>)}</div>;
}
function InventoryTable({rows,t,onHistory,onAdjust,onTransfer}:Omit<InventoryActionsProps,'row'>&{rows:InventoryStock[]}){
 return <div className="tenant-stock-table tenant-catalog-responsive-table" tabIndex={0} aria-label={t('Inventory batches')}><table><thead><tr>{['Medicine','Batch number','Expiry','Quantity','Rack','MRP','Actions'].map(label=><th scope="col" key={label}>{t(label)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}><td data-label={t('Medicine')}><strong>{row.medicine.name}</strong></td><td data-label={t('Batch number')}>{row.batchNumber}</td><td data-label={t('Expiry')}><InventoryExpiry date={row.expiryDate} t={t}/></td><td data-label={t('Quantity')}><span className={`tenant-catalog-quantity${row.quantity===0?' is-empty':''}`}>{row.quantity} {row.unit}</span></td><td data-label={t('Rack')}>{row.rackNumber||'—'}</td><td data-label={t('MRP')}>{formatMoney(row.mrp)}</td><td data-label={t('Actions')}><InventoryActions row={row} t={t} onHistory={onHistory} onAdjust={onAdjust} onTransfer={onTransfer}/></td></tr>)}</tbody></table></div>;
}
function HistoryTable({rows,t,language,onDetails,detailTrigger}:{rows:StockMovement[];t:(key:string)=>string;language:string;onDetails:(row:StockMovement)=>void;detailTrigger:RefObject<HTMLElement|null>}){
 return <div className="tenant-stock-table tenant-catalog-responsive-table" tabIndex={0} aria-label={t('Stock movements')}><table><thead><tr>{['Medicine','Movement quantity','Direction','Date','Batch number','Change type','Actions'].map(label=><th scope="col" key={label}>{t(label)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}><td data-label={t('Medicine')}><strong>{row.medicine.name}</strong></td><td data-label={t('Movement quantity')}>{row.type==='in'?'+':'−'}{row.quantity} {row.stock.unit}</td><td data-label={t('Direction')}><span className={`tenant-movement-${row.type}`}>{t(row.type==='in'?'In':'Out')}</span></td><td data-label={t('Date')}>{new Date(row.createdAt).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</td><td data-label={t('Batch number')}>{row.stock.batchNumber}</td><td data-label={t('Change type')}>{t(movementLabels[row.stockChangeType]??row.stockChangeType)}</td><td data-label={t('Actions')}><button type="button" aria-label={`${t('Movement details')} ${row.medicine.name} ${row.quantity}`} onClick={e=>{detailTrigger.current=e.currentTarget;onDetails(row);}}>{t('Details')}</button></td></tr>)}</tbody></table></div>;
}
function MedicineDetails({medicine,onClose,onEdit,onOpening}:{medicine:CatalogMedicine;onClose:()=>void;onEdit?:()=>void;onOpening?:()=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
 return <dialog className="tenant-medicine-dialog workspace-branch-dialog tenant-catalog-detail-dialog" ref={dialog} aria-labelledby="tenant-medicine-title" onCancel={onClose} onClose={()=>{if(!dialog.current?.open)onClose();}} onClick={event=>{if(event.target!==event.currentTarget)return;const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}>
  <header className="tenant-catalog-detail-head"><span className="tenant-catalog-detail-icon"><Package size={23}/></span><span className="tenant-catalog-detail-title"><small>{t('Medicine details')}</small><h2 id="tenant-medicine-title">{medicine.name}</h2><span>{medicine.genericName||medicine.unit} · {t(medicine.isActive?'Active':'Inactive')}</span></span><button type="button" onClick={onClose} aria-label={t('Close medicine details')}><X size={18}/></button></header>
  <div className="tenant-catalog-detail-price"><span>{t('Sale price')}</span><strong>{formatMoney(medicine.salePrice)}</strong><span>{t('Recorded qty')}: {medicine.stocks.reduce((sum,row)=>sum+row.quantity,0)} {medicine.unit}</span></div>
  <dl className="tenant-catalog-detail-facts"><dt>{t('Generic')}</dt><dd>{medicine.genericName||'—'}</dd><dt><Barcode size={14}/>{t('Barcode')}</dt><dd>{medicine.barcode||'—'}</dd><dt>{t('Unit')}</dt><dd>{medicine.unit}</dd></dl>
  <div className="tenant-catalog-detail-section-title"><h3>{t('Branch batches')}</h3><span>{medicine.stocks.length} {t('batches')}</span></div>
  <div className="tenant-catalog-detail-batches">{medicine.stocks.map(row=><div className="tenant-medicine-batch" key={row.id}><span><strong>{row.batchNumber}</strong><small>{t('Expiry')}: {row.expiryDate.slice(0,10)}</small><small>{t('MRP')}: {formatMoney(row.mrp)} · {t('Rack')}: {row.rackNumber||'—'}</small></span><span>{row.quantity} {row.unit}</span></div>)}{!medicine.stocks.length&&<p>{t('No stock')}</p>}</div>
  {(onEdit||onOpening)&&<footer className="tenant-catalog-detail-actions">{onEdit&&<button type="button" onClick={onEdit}>{t('Edit medicine')}</button>}{onOpening&&<button className="tenant-catalog-detail-primary" type="button" onClick={onOpening}>{t('Opening stock')}<ArrowUpRight size={16}/></button>}</footer>}
 </dialog>;
}
