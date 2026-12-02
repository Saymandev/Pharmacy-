"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {ReferencePicker} from './reference-picker';
import {medicineReferences} from './medicine-form-policy';
import {FilterButton,FilterModal} from '@/components/ui/filter-modal';
import {Select} from '@/components/ui/select';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {useToast} from '@/components/providers/toast-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {barcodeError,barcodeValue,exactBarcodeMatch} from '@/features/pos/barcode-policy';
import {PosCalculator} from '@/features/pos/pos-calculator';
import {AlertTriangle,Barcode,Calculator,ChevronDown,Eye,Keyboard,LayoutGrid,List,Maximize2,Minimize2,MoreHorizontal,Package,Pause,Plus,Search,ShoppingBag} from 'lucide-react';
import {type ShopContext} from './shop-contract';
import {type WorkspaceBranch} from './workspace-contract';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import {validCatalogPage,validCatalogMedicine,validCatalogStock,type CatalogMedicine,type CatalogMeta} from './catalog-contract';
import {validPaymentAccount,paymentAccountType,supplierPaymentMethods,type PaymentAccount} from './purchase-payment-policy';
import {validRegister,validRegisterBody} from './register-policy';
import {buildPosBody,posTotals,posLineInput,posLineNet,posFunding,posFundingPreview,validPosCustomer,saleableStock,validPosResult,posAutoPrintPreference,type PosCustomer,type PosLine,type PosBody,type PosReceipt} from './tenant-pos-policy';
import {CustomerProfileForm} from './customer-workspace';
import {PosCustomerPicker} from './pos-customer-picker';
import {buildPosDraft,validPosDraftResult,type PosDraftBody} from './pos-draft-policy';
import './tenant-pos.css';
import './tenant-pos-approved.css';
import {receiptSnapshot} from './receipt-snapshot';
import {ReceiptLogo} from './receipt-logo';
import {validPosTaxDefaults} from './shop-tax-policy';
const money=(v:number|string)=>`BDT ${Number(v).toFixed(2)}`;
const taka=(v:number|string)=>`\u09f3${Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
type Client=ReturnType<typeof createWorkspaceClient>;
export function TenantPos({context,branch,writesEnabled,onOpenChange,onLeave,onResume,onCartCounts}:{context:ShopContext;branch:WorkspaceBranch;writesEnabled:boolean;onOpenChange:(open:boolean)=>void;onLeave?:()=>void;onResume?:()=>void;onCartCounts?:(items:number,held:number)=>void}){
 const {t}=useLanguage(),[open,setOpen]=useState(true),[working,setWorking]=useState(false);
 useEffect(()=>{onOpenChange(open||working);return()=>onOpenChange(false);},[open,working,onOpenChange]);
 if(!writesEnabled||!context.permissions.includes('sale:create')||!context.permissions.includes('medicine:read'))return null;
 return <><div className="tenant-inline-toolbar tenant-pos-tools"><p>{t('Search medicines, add items and manage the current sale from the familiar cashier layout.')}</p><button type="button" aria-label={t('Open tenant POS')} disabled={working} title={t(working?'Finish the current cart before opening full screen.':'Open full-screen cashier')} onClick={()=>{onOpenChange(true);setOpen(true);}}>{t('Full screen POS')}</button>{onResume&&<button type="button" disabled={working||open} onClick={onResume}>{t('Resume pending sale')}</button>}</div>{/* Full-screen toggle keeps the same PosScreen instance: the cart is never cleared or reloaded from storage on toggle. */}<PosScreen context={context} branch={branch} embedded={!open} onEnterFullscreen={()=>{onOpenChange(true);setOpen(true);}} onCartActivity={setWorking} onCartCounts={onCartCounts} onClose={()=>{if(open){setOpen(false);onOpenChange(false);}else onLeave?.();}}/></>;
}
function ProductDetailDialog({medicine,onClose,onAdd,money}:{medicine:CatalogMedicine;onClose:()=>void;onAdd:(medicine:CatalogMedicine)=>void;money:(value:number|string)=>string}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=dialog.current;if(!node)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;node.showModal();return()=>{node.close();if(previous?.isConnected)previous.focus();};},[]);
 const batches=medicine.stocks.filter(s=>saleableStock(s)),stock=batches.reduce((total,batch)=>total+batch.quantity,0);
 return <dialog ref={dialog} className="pos-product-detail-dialog" aria-label={medicine.name} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}><div className="pos-product-detail"><header><div><h2>{medicine.name}</h2>{medicine.genericName&&<p>{medicine.genericName}</p>}</div><button type="button" className="pos-detail-close" aria-label={t('Close')} onClick={onClose}>×</button></header><div className="pos-product-detail-meta"><div><span>{t('Sale price')}</span><strong>{money(medicine.salePrice)}</strong></div><div><span>{t('Total')}</span><strong>{stock} {medicine.unit}</strong></div>{medicine.barcode&&<div><span>{t('Barcode')}</span><strong>{medicine.barcode}</strong></div>}<div><span>{t('Batch')}</span><strong>{batches[0]?.batchNumber??t('No batch')}</strong></div></div>{batches.length>0&&<div className="pos-product-detail-batches">{batches.map(batch=><div key={batch.id}><span>{batch.batchNumber} · {new Date(batch.expiryDate).toLocaleDateString()}</span><strong>{batch.quantity} {batch.unit}</strong></div>)}</div>}<footer><button type="button" className="pos-detail-cancel" onClick={onClose}>{t('Close')}</button><button type="button" className="pos-detail-add" disabled={!medicine.isActive||!stock} onClick={()=>{onAdd(medicine);onClose();}}><Plus size={16}/>{t('Add')}</button></footer></div></dialog>;
}
function PosShortcutsDialog({onClose}:{onClose:()=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=dialog.current;if(!node)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;node.showModal();return()=>{node.close();if(previous?.isConnected)previous.focus();};},[]);
 const groups:[string,Array<[string,string]>][]=[
  [t('Search'),[[t('Search'), 'F2'],[t('Search'), '/'],[t('Search'), 'Ctrl+K'],[t('Move from search to products'), '↓']]],
  [t('Filters & view'),[[t('Filters'), 'F6'],[`${t('Card mode')} / ${t('List mode')}`, 'F7']]],
  [t('Barcode & cart'),[[t('Barcode search'), 'F3'],[t('Cart'), 'F8']]],
  [t('Checkout'),[[t('Checkout'), 'F4']]],
  [t('Shortcuts & close'),[[t('Keyboard shortcuts'), '?'],[t('Close dialogs / exit POS'), 'Esc']]],
 ];
 return <dialog ref={dialog} className="pos-shortcuts-dialog" aria-label={t('Keyboard shortcuts')} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}><div className="pos-shortcuts-body"><header><div><h2>{t('Keyboard shortcuts')}</h2><p>{t('POS cashier shortcuts')}</p></div><button type="button" className="pos-detail-close" aria-label={t('Close')} onClick={onClose}>×</button></header><div className="pos-shortcuts-groups">{groups.map(([heading,rows])=><section key={heading}><h3>{heading}</h3><ul>{rows.map(([label,key])=><li key={label+key}><span>{label}</span><kbd>{key}</kbd></li>)}</ul></section>)}</div><footer><button type="button" onClick={onClose}>{t('Close')}</button></footer></div></dialog>;
}
function PosScreen({context,branch,onClose,embedded=false,onEnterFullscreen,onCartActivity,onCartCounts}:{context:ShopContext;branch:WorkspaceBranch;onClose:()=>void;embedded?:boolean;onEnterFullscreen?:()=>void;onCartActivity?:(active:boolean)=>void;onCartCounts?:(items:number,held:number)=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null),searchInput=useRef<HTMLInputElement>(null),quantityInput=useRef<HTMLInputElement>(null),client=useRef<Client|null>(null),alive=useRef(false),guard=useRef(false),focusAfterReceipt=useRef(false),pending=useRef<{body:PosBody|PosDraftBody;key:string;customerName:string}|null>(null);
 const { notify } = useToast();
 const [addingCustomer,setAddingCustomer]=useState(false);
 const customerDialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(addingCustomer)customerDialog.current?.showModal();},[addingCustomer]);
 const autoPrintKey=`pharmacy.pos.autoPrint.${context.tenant.id}.${context.userId}`;
 const [autoPrint,setAutoPrint]=useState(true);
 useEffect(()=>{
  let active=true;
  queueMicrotask(()=>{if(active){try{setAutoPrint(posAutoPrintPreference(localStorage.getItem(autoPrintKey)));}catch{setAutoPrint(true);}}});
  return()=>{active=false;};
 },[autoPrintKey]);
 function changeAutoPrint(enabled:boolean){
  setAutoPrint(enabled);
  try{localStorage.setItem(autoPrintKey,enabled?'1':'0');}catch{/* The toggle still applies to this sale. */}
 }
 const [savedDraft,setSavedDraft]=useState<{invoiceNumber:string}|null>(null);
 const [customer,setCustomer]=useState<PosCustomer|null>(null),[customerBusy,setCustomerBusy]=useState(false),[paymentAmount,setPaymentAmount]=useState(''),[advance,setAdvance]=useState('0'),[receiptCustomerName,setReceiptCustomerName]=useState(''),[receiptAdvance,setReceiptAdvance]=useState(0);
 // Keep an explicitly entered collection amount when a due customer is selected.
 // Reset only the old customer's wallet allocation, never the cashier's tender.
 const selectCustomer=useCallback((value:PosCustomer|null)=>{setCustomer(value);setAdvance('0');},[]);
 const canAdvance=context.permissions.includes('customer:update');
 const [query,setQuery]=useState({page:1,search:'',filters:{} as Record<string,string>}),[search,setSearch]=useState(''),[sortKey,setSortKey]=useState('createdAt:desc'),[rows,setRows]=useState<CatalogMedicine[]>([]),[meta,setMeta]=useState<CatalogMeta|null>(null),[busy,setBusy]=useState(true),[mode,setMode]=useState<'cards'|'list'>('cards'),[lines,setLines]=useState<PosLine[]>([]),[cart,setCart]=useState(false),[editing,setEditing]=useState(''),[checkout,setCheckout]=useState(false),[discount,setDiscount]=useState('0'),[vat,setVat]=useState('0'),[note,setNote]=useState(''),[method,setMethod]=useState('cash'),[accounts,setAccounts]=useState<PaymentAccount[]>([]),[account,setAccount]=useState(''),[accountSearch,setAccountSearch]=useState(''),[accountQuery,setAccountQuery]=useState({page:1,search:''}),[accountMeta,setAccountMeta]=useState<CatalogMeta|null>(null),[accountBusy,setAccountBusy]=useState(false),[registerReady,setRegisterReady]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[receipt,setReceipt]=useState<PosReceipt|null>(null),[calculator,setCalculator]=useState(false),[confirmExit,setConfirmExit]=useState(false),[shortcutsOpen,setShortcutsOpen]=useState(false);
 const [checkoutError,setCheckoutError]=useState('');
  const [quickCashPrefill,setQuickCashPrefill]=useState(false);
 const [defaultVat,setDefaultVat]=useState('0'),[taxIssue,setTaxIssue]=useState('');
 const vatTouched=useRef(false);
 const previouslyFinished=useRef(false);
 useEffect(()=>{const finished=!!receipt||!!savedDraft;
  if(previouslyFinished.current&&!finished){vatTouched.current=false;setVat(defaultVat);}
  previouslyFinished.current=finished;
 },[receipt,savedDraft,defaultVat]);
 const [heldCarts,setHeldCarts]=useState<Array<{id:string;lines:PosLine[];customer:PosCustomer|null;discount:string;vat:string;note:string}>>([]);
 const [detail,setDetail]=useState<CatalogMedicine|null>(null);
 const [showHeld,setShowHeld]=useState(false);
 const posStorageKey=`pharmacy.pos.cart:${context.tenant.id}:${context.userId}:${branch.id}`;
  const accountPreferenceKey=`pharmacy.tenant-pos.account:${context.tenant.id}:${context.userId}:${branch.id}:${method}`;
 const posRestored=useRef(false);
 function validStoredLine(value:unknown):value is PosLine{
  if(!value||typeof value!=='object')return false;const line=value as PosLine;
  return validCatalogMedicine(line.medicine,context.tenant.id,branch.id)&&validCatalogStock(line.stock,context.tenant.id,branch.id)
   &&line.medicine.stocks.some(s=>s.id===line.stock.id)&&saleableStock(line.stock)
   &&Number.isInteger(line.quantity)&&line.quantity>=1&&line.quantity<=line.stock.quantity&&(line.discountValue===undefined||typeof line.discountValue==='string')&&(line.discountMode===undefined||line.discountMode==='fixed'||line.discountMode==='percent');
 }
 function clearPosStorage(){try{sessionStorage.removeItem(posStorageKey);}catch{}}
 useEffect(()=>{ // RESTORE — must be declared BEFORE the persist effect below.
  if(posRestored.current)return;let dropped=0;
  try{const raw=sessionStorage.getItem(posStorageKey);if(raw){const stored=JSON.parse(raw) as Record<string,unknown>;
   const linesOk=Array.isArray(stored.lines)&&stored.lines.length<=50;
   const heldOk=Array.isArray(stored.heldCarts);
   const customerOk=stored.customer===null||validPosCustomer(stored.customer,context.tenant.id)&&!(stored.customer as PosCustomer).isWalkIn;
   const stringsOk=typeof stored.discount==='string'&&typeof stored.vat==='string'&&typeof stored.note==='string'&&(stored.note as string).length<=2000&&Number.isFinite(Number(stored.discount))&&Number(stored.discount)>=0&&Number.isFinite(Number(stored.vat))&&Number(stored.vat)>=0;
   if(linesOk&&heldOk&&customerOk&&stringsOk){
    const seen=new Set<string>();const lines=(stored.lines as unknown[]).filter((v):v is PosLine=>{if(!validStoredLine(v)||seen.has(v.stock.id)){dropped++;return false;}seen.add(v.stock.id);return true;});
    const held=(stored.heldCarts as Array<{id:string;lines:unknown[];customer:unknown;discount:string;vat:string;note:string}>).filter(h=>typeof h.id==='string'&&h.id&&Array.isArray(h.lines)&&(h.customer===null||validPosCustomer(h.customer,context.tenant.id)&&!(h.customer as PosCustomer).isWalkIn)&&typeof h.discount==='string'&&typeof h.vat==='string'&&typeof h.note==='string').map(h=>({...h,lines:(h.lines as unknown[]).filter(validStoredLine)}));
    if(lines.length||held.length){vatTouched.current=true;setLines(lines);setHeldCarts(held.map(h=>({id:h.id,lines:h.lines,customer:h.customer as PosCustomer|null,discount:h.discount,vat:h.vat,note:h.note})));selectCustomer(stored.customer as PosCustomer|null);setDiscount(stored.discount as string);setVat(stored.vat as string);setNote(stored.note as string);setCart(Boolean(stored.cart)&&lines.length>0);setCheckout(Boolean(stored.checkout)&&lines.length>0);if(dropped)notify('Some saved items are no longer saleable and were removed.','warning');}
   }else{clearPosStorage();}
  }}catch{clearPosStorage();}
  posRestored.current=true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[posStorageKey]);
 useEffect(()=>{ // PERSIST — gated on posRestored so mount never overwrites stored state with empty state.
  if(!posRestored.current)return;
  try{sessionStorage.setItem(posStorageKey,JSON.stringify({version:1,savedAt:new Date().toISOString(),lines,heldCarts,customer,discount,vat,note,checkout:checkout&&lines.length>0,cart}));}catch{}
 },[posStorageKey,lines,heldCarts,customer,discount,vat,note,checkout,cart]);
 function holdCart(){
  if(locked||!lines.length)return;
  setHeldCarts(carts=>[...carts,{id:crypto.randomUUID(),lines,customer,discount,vat,note}]);
  setLines([]);selectCustomer(null);setPaymentAmount('');setQuickCashPrefill(false);setDiscount('0');setVat(defaultVat);vatTouched.current=false;setNote('');setCart(false);setCheckout(false);setEditing('');
  searchInput.current?.focus();
 }
 function resumeCart(id:string){
  const held=heldCarts.find(cart=>cart.id===id);
  if(!held||lines.length||locked)return;
  setLines(held.lines);selectCustomer(held.customer);setDiscount(held.discount);setVat(held.vat);vatTouched.current=true;setNote(held.note);
  setHeldCarts(carts=>carts.filter(cart=>cart.id!==id));setShowHeld(false);setCart(true);
 }
 const [scannerOpen,setScannerOpen]=useState(false),[scanValue,setScanValue]=useState(''),[scanPending,setScanPending]=useState(false);
 const scanGuard=useRef(false),scanInput=useRef<HTMLInputElement>(null);
 function openScanner(){setScannerOpen(true);requestAnimationFrame(()=>scanInput.current?.focus());}
 async function scan(event:FormEvent){
  event.preventDefault();
  if(scanGuard.current||locked||!client.current)return;
  const problem=barcodeError(scanValue);
  if(problem){notify(problem,'warning');return;}
  const code=barcodeValue(scanValue);
  scanGuard.current=true;setScanPending(true);
  try{
   const result=await client.current.posMedicines(branch.id,1,'',{barcode:code});
   if(!alive.current)return;
   if(!validCatalogPage(result,1,(row):row is CatalogMedicine=>validCatalogMedicine(row,context.tenant.id,branch.id)))throw new Error('POS medicines could not be verified.');
   const match=exactBarcodeMatch(result.data,code);
   if(!match){notify('No exact in-stock barcode match','warning');return;}
   add(match,false);setScanValue('');
  }catch(cause){if(alive.current)notify(cause instanceof Error?cause.message:'Barcode lookup failed. Please scan again.','error');}
  finally{scanGuard.current=false;if(alive.current){setScanPending(false);scanInput.current?.focus();}}
 }
 const filterTrigger=useRef<HTMLButtonElement>(null);
 const [filters,setFilters]=useState<Record<string,string>|null>(null);
 function closeFilters(){setFilters(null);filterTrigger.current?.focus({preventScroll:true});}
 const canReadAccounts=context.permissions.includes('account:read');
 const canReadRegister=context.permissions.includes('cash-register:read');
 const locked=saving||uncertain||scanPending,permissions=canReadRegister;
 const [registerIssue,setRegisterIssue]=useState(''),[registerForm,setRegisterForm]=useState(false),[openingBalance,setOpeningBalance]=useState(''),[openingNote,setOpeningNote]=useState(''),[registerSaving,setRegisterSaving]=useState(false);
 const registerGuard=useRef(false),registerPending=useRef<{body:{branchId:string;openingBalance:number;openingNote:string};key:string}|null>(null);
 const canOpenRegister=context.permissions.includes('cash-register:create');
 async function openRegister(){
  if(registerGuard.current||!client.current||!canOpenRegister)return;
  const attempt=registerPending.current??{body:{branchId:branch.id,openingBalance:Number(openingBalance),openingNote:openingNote.trim()},key:crypto.randomUUID()};
  if(!registerPending.current&&(!openingBalance.trim()||!validRegisterBody(attempt.body))){notify('Enter a cash balance of zero or more with at most two decimal places.','error');return;}
  registerPending.current=attempt;registerGuard.current=true;setRegisterSaving(true);
  try{const value=await client.current.saveRegister(null,attempt.body,attempt.key);if(!alive.current)return;
   if(!validRegister(value,context.tenant.id,branch.id,context.userId)||value.status!=='open'||Number(value.openingBalance)!==Number(attempt.body.openingBalance))throw new WorkspaceError('Register save response could not be verified.',502);
   registerPending.current=null;setRegisterReady(true);setRegisterIssue('');setRegisterForm(false);setOpeningBalance('');setOpeningNote('');
  }catch(cause){if(!alive.current)return;const unknown=cause instanceof WorkspaceError&&cause.status>=500;if(!unknown)registerPending.current=null;notify(cause instanceof Error?cause.message:'Register could not be opened.','error');}
  finally{registerGuard.current=false;if(alive.current)setRegisterSaving(false);}
 }
 const modeChosen=useRef(false);
 const modeStorageKey=`pharmacy.pos.view:${context.tenant.id}:${context.userId}:${branch.id}`;
 function chooseMode(value:'cards'|'list'){
  modeChosen.current=true;setMode(value);
  try{localStorage.setItem(modeStorageKey,value);}catch{/* View changes still work without storage. */}
 }
 useEffect(()=>{modeChosen.current=false;try{const stored=localStorage.getItem(modeStorageKey);if(stored==='cards'||stored==='list'){modeChosen.current=true;setMode(stored);}}catch{/* Continue with tenant template. */}},[modeStorageKey]);
 useEffect(()=>{const root=document.documentElement;function sync(){if(modeChosen.current)return;const value=root.dataset.posTemplate;if(value==='cards'||value==='list')setMode(value);}sync();const observer=new MutationObserver(sync);observer.observe(root,{attributes:true,attributeFilter:['data-pos-template']});return()=>observer.disconnect();},[]);
 useEffect(()=>{let active=true;const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);
  void transport.activeCustomization().then(value=>{if(!active||modeChosen.current||!value||typeof value!=='object')return;const mode=(value as {configs?:{current?:{templates?:{pos?:unknown}}}}).configs?.current?.templates?.pos;if(mode==='cards'||mode==='list')setMode(mode);}).catch(()=>{});
  return()=>{active=false;transport.dispose();};
 },[context.tenant.id]);
 // Fullscreen is presentation state, not an API-session change. Reusing the
 // transport keeps in-flight catalog reads and the current sale intact.
 useEffect(()=>{const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();};},[context.tenant.id]);
 useEffect(()=>{let active=true;const transport=client.current;if(!transport)return;
  void transport.posTaxDefaults(branch.id).then(value=>{if(!active)return;
   if(!validPosTaxDefaults(value))throw new Error('Tax settings could not be verified.');
   if(value.tax.isTaxInclusive){setTaxIssue('Tax-inclusive prices are not supported by this POS. Ask your shop administrator to switch to tax-exclusive pricing in Settings.');return;}
   setTaxIssue('');const rate=String(value.tax.taxPercentage);setDefaultVat(rate);if(!vatTouched.current)setVat(rate);
  }).catch(()=>{if(active)setTaxIssue('Shop VAT default could not be verified. Confirm the VAT rate manually before checkout.');});
  return()=>{active=false;};
 },[branch.id,context.tenant.id]);
 useEffect(()=>{const node=dialog.current;if(!node)return;if(embedded){if(!node.open)node.show();}else{if(node.open)node.close();node.showModal();}searchInput.current?.focus();return()=>{if(!embedded&&node.open)node.close();};},[embedded]);
 useEffect(()=>{if(!receipt&&focusAfterReceipt.current){focusAfterReceipt.current=false;searchInput.current?.focus({preventScroll:true});}},[receipt]);
 useEffect(()=>{onCartActivity?.(lines.length>0||heldCarts.length>0||checkout||!!receipt||!!savedDraft||uncertain);},[lines.length,heldCarts.length,checkout,receipt,savedDraft,uncertain,onCartActivity]);
 useEffect(()=>{onCartCounts?.(lines.length,heldCarts.length);},[lines.length,heldCarts.length,onCartCounts]);
 useEffect(()=>{if(!saving&&!uncertain)return;function handler(event:BeforeUnloadEvent){event.preventDefault();event.returnValue='';}window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler);},[saving,uncertain]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;setBusy(true);setRows([]);setMeta(null);const [sortBy,sortOrder]=sortKey.split(':');const sortFilters=sortKey==='createdAt:desc'?query.filters:{...query.filters,sortBy,sortOrder};void client.current!.posMedicines(branch.id,query.page,query.search,sortFilters).then(value=>{if(!active)return;if(!validCatalogPage(value,query.page,(v):v is CatalogMedicine=>validCatalogMedicine(v,context.tenant.id,branch.id)))throw new Error('POS medicines could not be verified.');setRows(value.data);setMeta(value.meta);}).catch(cause=>{if(active)notify(cause instanceof Error?cause.message:'POS medicines could not be loaded.','error');}).finally(()=>{if(active)setBusy(false);});});return()=>{active=false;};},[query,sortKey,branch.id,context.tenant.id]);
 useEffect(()=>{const timer=window.setTimeout(()=>{setQuery(q=>q.search===search?q:{...q,page:1,search});},300);return()=>window.clearTimeout(timer);},[search]);
 useEffect(()=>{
  if(!checkout)return;
  const transport=client.current;
  if(!transport)return;
  let active=true;
  queueMicrotask(()=>{
   if(!active)return;
   setAccount('');setAccounts([]);setAccountMeta(null);setRegisterIssue('');
   setRegisterReady(false);
   if(canReadAccounts){
    setAccountBusy(true);
    const type=paymentAccountType(method);
    void transport.paymentAccounts(branch.id,accountQuery.page,accountQuery.search,type).then(value=>{
     if(!active)return;
     if(!validCatalogPage(value,accountQuery.page,(row):row is PaymentAccount=>validPaymentAccount(row,context.tenant.id,type)))throw new Error('Payment accounts could not be verified.');
     setAccounts(value.data);setAccountMeta(value.meta);
      // Only restore an account validated by the tenant-scoped payment account response.
      let preferred='';try{preferred=localStorage.getItem(accountPreferenceKey)??'';}catch{}
      const matching=value.data.find(item=>item.id===preferred&&item.type===type);
      setAccount(matching?.id??(value.data.length===1?value.data[0].id:''));
    }).catch(cause=>{if(active)notify(cause instanceof Error?cause.message:'Payment accounts could not be loaded.','error');}).finally(()=>{if(active)setAccountBusy(false);});
   }else setAccountBusy(false);
   if(canReadRegister){
    void transport.activeRegister(branch.id).then(value=>{
     if(!active)return;
     const register=value as {tenantId?:string;branchId?:string;userId?:string;session?:unknown}|null;
     if(!register||register.tenantId!==context.tenant.id||register.branchId!==branch.id||register.userId!==context.userId||!validRegister(register.session,context.tenant.id,branch.id,context.userId)||register.session.status!=='open'){
      setRegisterIssue('Open your cash register in this branch before checkout.');return;
     }
     setRegisterReady(true);
    }).catch(()=>{if(active)setRegisterIssue('Cash register could not be verified. Recheck checkout.');});
   }
  });
  return()=>{active=false;};
 },[checkout,canReadAccounts,canReadRegister,method,accountQuery,branch.id,context.tenant.id,context.userId,accountPreferenceKey]);
 useEffect(()=>{if(editing&&cart&&!scannerOpen)quantityInput.current?.focus();},[editing,cart,scannerOpen]);
 useEffect(()=>{if(!checkout&&!receipt)searchInput.current?.focus();},[checkout,receipt]);
 function exit(){if(guard.current||locked)return;if(lines.length||heldCarts.length)setConfirmExit(true);else onClose();}
 function discardAndExit(){
  if(guard.current||locked)return;
  clearPosStorage();pending.current=null;
  setLines([]);setHeldCarts([]);setCart(false);setCheckout(false);setShowHeld(false);
  selectCustomer(null);setPaymentAmount('');setQuickCashPrefill(false);setDiscount('0');setVat(defaultVat);vatTouched.current=false;setNote('');setAccount('');
  setEditing('');setCheckoutError('');setConfirmExit(false);setRegisterForm(false);
  onClose();
 }
 function add(medicine:CatalogMedicine,openCart=true){if(saving||uncertain||scanGuard.current&&openCart)return;const available=medicine.stocks.filter(s=>saleableStock(s)),stock=available[0];if(!medicine.isActive||!stock){notify('No saleable batch available.','error');return;}setLines(old=>{const found=old.find(l=>l.stock.id===stock.id);if(found)return old.map(l=>l.stock.id===stock.id?{...l,quantity:Math.min(l.stock.quantity,l.quantity+1)}:l);if(old.length>=50)return old;return [...old,{medicine,stock,quantity:1}];});setEditing(stock.id);if(openCart)setCart(true);}
 function quantity(id:string,value:number){if(locked)return;setLines(old=>old.map(l=>l.stock.id===id?{...l,quantity:Math.max(1,Math.min(l.stock.quantity,Number.isInteger(value)?value:1))}:l));}
 function changeItemDiscount(id:string,patch:Pick<PosLine,'discountValue'|'discountMode'>){if(locked)return;setLines(old=>old.map(l=>l.stock.id===id?{...l,...patch}:l));}
 function itemDiscountControl(l:PosLine){
  const net=posLineNet(l),mode=l.discountMode??'fixed';
  return <div className="pos-line-discount" aria-label={`${t('Item discount')} ${l.medicine.name}`}><label><span>{t('Item discount')}</span><input aria-label={`${t('Item discount')} ${l.medicine.name}`} type="number" min="0" max={mode==='percent'?100:Number(l.medicine.salePrice)*l.quantity} step="0.01" value={l.discountValue??''} placeholder="0" aria-invalid={net===null} onChange={e=>changeItemDiscount(l.stock.id,{discountValue:e.target.value})}/></label><Select aria-label={`${t('Discount type')} ${l.medicine.name}`} value={mode} onChange={e=>changeItemDiscount(l.stock.id,{discountMode:e.target.value as 'fixed'|'percent',discountValue:''})}><option value="fixed">BDT</option><option value="percent">%</option></Select>{net===null&&<small role="alert">{t('Check the item discount.')}</small>}</div>;
 }
 function startCheckout(){if(!locked&&lines.length){setQuickCashPrefill(paymentAmount.trim()==='');setCheckoutError('');setCheckout(true);setCart(false);}}
 let totals:{subtotal:number;discount:number;tax:number;total:number}|null=null;try{totals=posTotals(lines.map(posLineInput),Number(discount),Number(vat));}catch{}
  function quickCashCheckout(){if(locked||!lines.length||!totals)return;setQuickCashPrefill(true);setMethod('cash');setPaymentAmount('');setCheckoutError('');setCheckout(true);setCart(false);}
  const lineDiscountTotal=totals?Math.round((lines.reduce((sum,l)=>sum+Number(l.medicine.salePrice)*l.quantity,0)-totals.subtotal)*100)/100:0;
  const effectivePaymentAmount=quickCashPrefill&&totals?Math.max(0,totals.total-Math.max(0,Number(advance)||0)).toFixed(2):paymentAmount;
   const cartQuantities=lines.reduce<Record<string,number>>((count,line)=>{count[line.medicine.id]=(count[line.medicine.id]??0)+line.quantity;return count;},{});
 let funding:ReturnType<typeof posFundingPreview>|null=null,fundingError='';
 try{if(totals&&advance.trim()){
  const cash=effectivePaymentAmount.trim()===''?null:Number(effectivePaymentAmount),wallet=Number(advance);
  funding=posFundingPreview(totals.total,cash,wallet);
  try{posFunding(totals.total,customer,cash,wallet,canAdvance);}catch(cause){fundingError=cause instanceof Error?cause.message:'Check the sale.';}
 }}catch(cause){fundingError=cause instanceof Error?cause.message:'Check the sale.';}
 const needsDueCustomer=!!funding&&funding.due>0&&!customer;
 function focusSaleCustomer(){const select=dialog.current?.querySelector<HTMLSelectElement>('.pos-customer-picker select');select?.scrollIntoView({block:'center',behavior:'smooth'});select?.focus({preventScroll:true});}
 async function complete(event?:FormEvent){event?.preventDefault();if(guard.current||customerBusy||!client.current||!permissions)return;guard.current=true;setCheckoutError('');setSaving(true);
  try{
   if(taxIssue.startsWith('Tax-inclusive'))throw new Error(taxIssue);
   if(!pending.current){try{if(funding?.payment&&(!canReadAccounts||accountBusy||!accountMeta))throw new Error('Payment accounts could not be verified.');if(!registerReady)throw new Error('Open your cash register in this branch before checkout.');let person=customer;
    if(person){if(!context.permissions.includes('customer:read'))throw new Error('Customer read access is required.');const fresh=await client.current.posCustomer(person.id);if(!alive.current)return;if(!validPosCustomer(fresh,context.tenant.id)||fresh.id!==person.id||fresh.isWalkIn)throw new Error('Customer could not be verified.');person=fresh;setCustomer(fresh);}
    if(!discount.trim()||!vat.trim()||!advance.trim())throw new Error('Check the discount, VAT and total.');const body=buildPosBody(branch.id,lines,Number(discount),Number(vat),note,account,method,{tenantId:context.tenant.id,customer:person,payment:effectivePaymentAmount.trim()===''?null:Number(effectivePaymentAmount),advance:Number(advance),canAdvance});
    const selected=accounts.find(a=>a.id===account);if(body.payments.length&&(!selected||selected.tenantId!==context.tenant.id||selected.type!==paymentAccountType(method)))throw new Error('Choose a payment account and check the sale.');
    pending.current={body,key:crypto.randomUUID(),customerName:person?.name??t('Walk-in Customer')};
   }catch(cause){if(alive.current){const message=cause instanceof Error?cause.message:'Check the sale.';setCheckoutError(message);notify(message,'error');}return;}}
   const attempt=pending.current;if(attempt.body.status!=='completed')return;const result=await client.current.createSale(attempt.body,attempt.key);if(!alive.current)return;if(!validPosResult(result,context.tenant.id,context.userId,attempt.body))throw new WorkspaceError('Sale response could not be verified.',502);pending.current=null;setUncertain(false);clearPosStorage();setReceiptCustomerName(attempt.customerName);setReceiptAdvance(attempt.body.advanceAmount);setReceipt(result);setCheckout(false);setLines([]);setConfirmExit(false);}
  catch(cause){if(!alive.current)return;const unknown=!(cause instanceof WorkspaceError)||cause.status>=500;setUncertain(unknown);if(!unknown)pending.current=null;const message=cause instanceof Error?cause.message:'Sale could not be saved.';setCheckoutError(message);notify(message,'error');}
  finally{guard.current=false;if(alive.current)setSaving(false);}
 }
 async function saveDraft(){if(guard.current||customerBusy||!client.current)return;guard.current=true;setCheckoutError('');setSaving(true);try{
  if(taxIssue.startsWith('Tax-inclusive'))throw new Error(taxIssue);
  if(!pending.current){try{let person=customer;if(person){const fresh=await client.current.posCustomer(person.id);if(!alive.current)return;if(!validPosCustomer(fresh,context.tenant.id)||fresh.id!==person.id||fresh.isWalkIn)throw new Error('Customer could not be verified.');person=fresh;setCustomer(fresh);}if(!discount.trim()||!vat.trim())throw new Error('Check the discount, VAT and total.');pending.current={body:buildPosDraft(context.tenant.id,branch.id,lines,Number(discount),Number(vat),note,person),key:crypto.randomUUID(),customerName:person?.name??t('Walk-in Customer')};}catch(cause){if(alive.current){const message=cause instanceof Error?cause.message:'Draft could not be saved.';setCheckoutError(message);notify(message,'error');}return;}}
  const attempt=pending.current;if(attempt.body.status!=='pending')return;const result=await client.current.createSale(attempt.body,attempt.key);if(!alive.current)return;if(!validPosDraftResult(result,context.tenant.id,context.userId,attempt.body))throw new WorkspaceError('Draft response could not be verified.',502);pending.current=null;setUncertain(false);clearPosStorage();setSavedDraft({invoiceNumber:result.invoiceNumber});setLines([]);setCheckout(false);setCart(false);setConfirmExit(false);
 }catch(cause){if(!alive.current)return;const unknown=!(cause instanceof WorkspaceError)||cause.status>=500;setUncertain(unknown);if(!unknown)pending.current=null;const message=cause instanceof Error?cause.message:'Draft could not be saved.';setCheckoutError(message);notify(message,'error');}finally{guard.current=false;if(alive.current)setSaving(false);}}
 const collecting=!!funding&&funding.payment>0;
 const completeBlocker=taxIssue.startsWith('Tax-inclusive')?taxIssue:!totals?'Check the discount, VAT and total.':fundingError||(!funding?'Check the payment amount.':!canReadRegister?'Cash register read access is required for checkout.':!registerReady?'Open your cash register in this branch before checkout.':collecting&&!canReadAccounts?'Payment account read access is required for checkout.':collecting&&(accountBusy||!accountMeta)?'Wait for payment accounts to load.':collecting&&!account?'Choose a payment account for the collected amount.':'');
 const canComplete=!completeBlocker&&!customerBusy&&!locked;
 return <dialog ref={dialog} open={embedded||undefined} className={`tenant-pos-screen${embedded?' tenant-pos-inline':' tenant-pos-fullscreen'}`} aria-label={embedded?t('POS cashier workspace'):t('Tenant point of sale')} onCancel={e=>{e.preventDefault();if(showHeld)setShowHeld(false);else if(scannerOpen&&!scanGuard.current)setScannerOpen(false);else if(!embedded)onClose();else exit();}} onKeyDown={e=>{if(locked||confirmExit||addingCustomer||calculator||receipt||savedDraft||detail||filters||shortcutsOpen)return;if(e.key==='F2'){e.preventDefault();setCheckout(false);setCart(false);searchInput.current?.focus();}if(e.key==='F3'&&!checkout){e.preventDefault();openScanner();}if(e.key==='F8'){e.preventDefault();if(checkout){setCheckout(false);setCart(true);}else setCart(v=>!v);}if(e.key==='F4'){e.preventDefault();startCheckout();}
if(e.key==='F6'){e.preventDefault();if(!filters)setFilters({...query.filters});}
if(e.key==='F7'){e.preventDefault();chooseMode(mode==='cards'?'list':'cards');}
if(e.key==='?'&&!(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"]'))){e.preventDefault();setShortcutsOpen(true);}
if(e.key==='/'&&!(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"]'))){e.preventDefault();searchInput.current?.focus();}
if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchInput.current?.focus();}}}>
  <header><div><strong>{t(embedded?'Medicine catalog':'Point of sale')}</strong>{!embedded&&<span>{branch.name}</span>}<span className="pos-terminal-pill">● {t('Cashier mode')}</span></div>{!embedded&&<><button disabled={locked} onClick={onClose}><Minimize2 size={16}/>{t('Exit full screen')}</button><button className="tenant-pos-exit-button" disabled={locked} onClick={exit}>{t('Exit POS')}</button></>}</header>
  {showHeld&&<section className="pos-held-carts" aria-label={t('Held carts')}>
   <p>{t('Held carts stay in this tab until you discard them. They do not reserve stock.')}</p>
   {heldCarts.map(({id,lines:heldLines,customer:heldCustomer})=><div key={id}>
    <span>{heldCustomer?.name??t('Walk-in Customer')} · {heldLines.length} {t('items')}</span>
    <button type="button" disabled={locked||!!lines.length||!!receipt||!!savedDraft} onClick={()=>resumeCart(id)}>{t('Resume cart')}</button>
   </div>)}
  </section>}
  {confirmExit&&<DiscardCartDialog items={lines.length} held={heldCarts.length} onKeep={()=>setConfirmExit(false)} onDiscard={discardAndExit}/>}
  {uncertain&&<div className="tenant-pos-error" role="alert">
   <AlertTriangle size={19} aria-hidden="true"/>
   <div className="tenant-pos-error-copy">
    {uncertain&&<strong>{t('Sale result is unknown. Retry the same request before continuing.')}</strong>}
   </div>
   {uncertain&&<button type="button" disabled={saving} onClick={()=>void(pending.current?.body.status==='pending'?saveDraft():complete())}>{t('Retry same request')}</button>}
  </div>}
  {savedDraft&&<section className="tenant-pos-draft-saved" aria-label={t('Draft saved')}><h2>{t('Draft saved')}</h2><strong>{savedDraft.invoiceNumber}</strong><p>{t('Saving a draft does not apply stock or payment. Completion checks stock again.')}</p><p>{t(context.permissions.includes('sale:read')?'Open Sales history to review the current draft status.':'A user with Sales history access can complete or reject this draft.')}</p><div><button onClick={()=>{setSavedDraft(null);selectCustomer(null);setPaymentAmount('');setQuickCashPrefill(false);setDiscount('0');setVat('0');setNote('');setAccount('');setQuery(q=>({...q}));}}>{t('New sale')}</button><button onClick={onClose}>{t('Exit POS')}</button></div></section>}
  {!savedDraft&&(checkout?<main className="tenant-pos-checkout" data-due={!!funding&&funding.due>0}><form onSubmit={complete}><header><h2>{t('Review & pay')}</h2><button type="button" disabled={locked||customerBusy} onClick={()=>{setCheckout(false);setCart(true);setRegisterForm(false);if(quickCashPrefill){setPaymentAmount('');setQuickCashPrefill(false);}}}>{t('Back to cart')}</button></header>{checkoutError&&<div className="tenant-pos-checkout-error" role="alert"><AlertTriangle size={18}/><span>{checkoutError}</span></div>}{registerIssue&&<div className="tenant-pos-register-banner" role="alert"><AlertTriangle size={18}/><div><strong>{t('Register verification required.')}</strong><p>{t(registerIssue)}</p></div>{permissions&&canOpenRegister&&<button type="button" disabled={locked||registerSaving} onClick={()=>setRegisterForm(true)}>{t('Open register')}</button>}</div>}<fieldset disabled={locked}>
   <div className="pos-checkout-review"><div className="pos-checkout-customer"><div className="pos-customer-heading"><h3>{t('Customer')}</h3>{context.permissions.includes('customer:create')&&context.permissions.includes('customer:read')&&<button type="button" onClick={()=>setAddingCustomer(true)}><Plus size={16}/>{t('Add customer')}</button>}</div>{context.permissions.includes('customer:read')?<PosCustomerPicker tenantId={context.tenant.id} value={customer} disabled={locked} onChange={selectCustomer} onBusyChange={setCustomerBusy}/>:<p>{t('Customer read access is required.')} · {t('Walk-in Customer')}</p>}</div>
   <section><h3>{t('Order summary')}</h3><ul className="pos-checkout-lines">{lines.map(l=><li key={l.stock.id}><div><span>{l.medicine.name} × {l.quantity}</span><strong>{posLineNet(l)===null?'—':money(posLineNet(l)!)}</strong></div>{itemDiscountControl(l)}</li>)}</ul><div className="tenant-pos-fields"><label>{t('Discount amount')}<input type="number" min="0" step="0.01" required value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>{t('VAT (%)')}<input type="number" min="0" max="100" step="0.01" required value={vat} onChange={e=>{vatTouched.current=true;setVat(e.target.value);}}/></label></div>{taxIssue&&<p role="alert" className="tenant-pos-complete-hint">{t(taxIssue)}</p>}<dl><div><dt>{t('Subtotal')}</dt><dd>{money((totals?.subtotal??0)+lineDiscountTotal)}</dd></div><div><dt>{t('Item discount')}</dt><dd>− {money(lineDiscountTotal)}</dd></div><div><dt>{t('Sale discount')}</dt><dd>− {money(totals?.discount??0)}</dd></div><div><dt>{t('VAT')}</dt><dd>{money(totals?.tax??0)}</dd></div><div><dt>{t('Total payable')}</dt><dd>{money(totals?.total??0)}</dd></div></dl><button type="button" onClick={()=>setCalculator(true)}>{t('Calculator')}</button></section></div>
   <section className="pos-checkout-payment-panel"><h3>{t('Payment')}</h3><p>{t(customer?'Enter the amount collected now. Enter zero for a fully due sale.':'Select a registered customer above to record a partial or fully due sale. Walk-in sales require full payment.')}</p>{!permissions&&<p role="alert">{t('Cash register read access is required for checkout.')}</p>}{collecting&&!canReadAccounts&&<p role="alert">{t('Payment account read access is required for checkout.')}</p>}
    {customer&&<><label>{t('Advance to apply')}<input type="number" min="0" step="0.01" value={advance} disabled={!customer||!canAdvance} onChange={e=>setAdvance(e.target.value)}/></label>{customer&&!canAdvance&&<p>{t('Advance use requires customer update permission.')}</p>}</>}
    <label>{t('Collect now')}<input type="number" min="0" step="0.01" value={effectivePaymentAmount} placeholder={money(Math.max(0,(totals?.total??0)-Number(advance)))} onChange={e=>{setQuickCashPrefill(false);setPaymentAmount(e.target.value);}}/></label><small>{t('Leave blank to collect the remaining total after advance.')}</small>
    <div className="pos-funding-summary" aria-label={t('Payment breakdown')}><div><span>{t('Collect now')}</span><strong>{funding?money(funding.payment):'—'}</strong></div><div><span>{t('Advance applied')}</span><strong>{funding?money(funding.advance):'—'}</strong></div><div><span>{t('Outstanding due')}</span><strong>{funding?money(funding.due):'—'}</strong></div></div>{fundingError&&<p role="alert">{t(fundingError)}</p>}{needsDueCustomer&&<div className="pos-due-customer-callout"><strong>{t('A registered customer is needed to track this due.')}</strong><p>{t('Select an existing customer or add one. Your entered collection amount will stay unchanged.')}</p><div>{context.permissions.includes('customer:read')&&<button type="button" onClick={focusSaleCustomer}>{t('Select customer')}</button>}{context.permissions.includes('customer:create')&&context.permissions.includes('customer:read')&&<button type="button" onClick={()=>setAddingCustomer(true)}>{t('Add customer')}</button>}</div></div>}
    <label>{t('Payment method')}<Select aria-label={t('Payment method')} value={method} onChange={e=>{setAccount('');setAccountMeta(null);setRegisterReady(false);setAccountSearch('');setRegisterForm(false);setMethod(e.target.value);setAccountQuery({page:1,search:''});}}>{supplierPaymentMethods.map(m=><option key={m} value={m}>{t(m)}</option>)}</Select></label><details className="pos-payment-options"><summary>{t('Search payment accounts')}</summary><div className="tenant-pos-account-search"><label>{t('Search payment accounts')}<input maxLength={200} value={accountSearch} onChange={e=>setAccountSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setAccountQuery({page:1,search:accountSearch});}}}/></label><button type="button" onClick={()=>setAccountQuery({page:1,search:accountSearch})}>{t('Search accounts')}</button></div></details>
    <label>{t('Payment account')}<Select disabled={accountBusy||funding?.payment===0} value={account} onChange={e=>{const next=e.target.value;setAccount(next);try{if(next)localStorage.setItem(accountPreferenceKey,next);else localStorage.removeItem(accountPreferenceKey);}catch{}}}><option value="">{t(accountBusy?'Loading…':accounts.length?'Select an account':'No matching accounts')}</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</Select></label>{funding?.payment!==0&&permissions&&<small>{t(paymentAccountType(method)==='bank'?'Bank accounts appear for Bank Transfer and other bank payment methods.':paymentAccountType(method)==='mfs'?'This method uses mobile wallet accounts.':'Cash uses cash accounts. For a bank account, choose Bank Transfer.')}</small>}{accountMeta&&accountMeta.totalPages>1&&<nav><button type="button" disabled={accountBusy||!accountMeta.hasPreviousPage} onClick={()=>setAccountQuery(q=>({...q,page:q.page-1}))}>{t('Previous')}</button><span>{accountMeta.page} / {Math.max(1,accountMeta.totalPages)}</span><button type="button" disabled={accountBusy||!accountMeta.hasNextPage} onClick={()=>setAccountQuery(q=>({...q,page:q.page+1}))}>{t('Next')}</button></nav>}
    <details className="pos-payment-options"><summary>{t('Note')}</summary><textarea aria-label={t('Note')} maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></details>{registerIssue?<p role="alert">{t(registerIssue)}</p>:<p>{t(registerReady?'Register verified for this branch.':'Register verification required.')}</p>}{!!registerIssue&&permissions&&canOpenRegister&&<button type="button" disabled={locked||registerSaving} onClick={()=>{setRegisterForm(v=>!v);}}>{t(registerForm?'Cancel':'Open register')}</button>}{registerForm&&!!registerIssue&&permissions&&canOpenRegister&&<section className="tenant-pos-register-open" aria-label={t('Open cash register')}><label>{t('Opening cash balance')}<span className="pos-currency-input"><b>৳</b><input type="number" min="0" step="0.01" inputMode="decimal" autoFocus disabled={registerSaving} value={openingBalance} onChange={e=>setOpeningBalance(e.target.value)}/></span></label><label>{t('Opening note')}<textarea maxLength={2000} disabled={registerSaving} value={openingNote} onChange={e=>setOpeningNote(e.target.value)}/></label><div><button type="button" disabled={registerSaving} onClick={()=>setRegisterForm(false)}>{t('Cancel')}</button><button type="button" disabled={registerSaving||!openingBalance.trim()} onClick={()=>void openRegister()}>{t(registerSaving?'Opening…':'Open register')}</button></div></section>}<button type="button" onClick={()=>setAccountQuery(q=>({...q}))}>{t('Recheck checkout')}</button></section>
   </fieldset><footer><div><strong>{money(totals?.total??0)}</strong><small>{t('Save pending keeps the sale as a draft without reducing stock or recording payment.')}</small>{!!funding&&funding.due>0&&<span className="pos-due-badge">{t('DUE')} · {money(funding.due)}</span>}{!!completeBlocker&&<small role="status" className="tenant-pos-complete-hint">{t(completeBlocker)}</small>}</div><div className="pos-checkout-save-actions"><button type="button" disabled={locked||customerBusy||!totals} onClick={()=>void saveDraft()}>{t('Save pending')}</button>{needsDueCustomer&&context.permissions.includes('customer:read')&&<button type="button" className="pos-due-customer-action" disabled={locked||customerBusy} onClick={focusSaleCustomer}>{t('Select customer')}</button>}<button type="submit" disabled={!canComplete}>{t(saving?'Saving…':'Complete sale')}</button></div></footer></form></main>:<>
   <form className={`tenant-pos-search${embedded?' tenant-pos-legacy-search':''}`} onSubmit={e=>{e.preventDefault();setQuery(q=>({...q,page:1,search}));}}>
    <label className="pos-search-field"><Search size={18}/><input ref={searchInput} aria-label={t('Search POS medicines')} placeholder={t('Search medicine or scan barcode…')} maxLength={200} value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();dialog.current?.querySelector<HTMLButtonElement>('.tenant-pos-medicines button:not(:disabled)')?.focus();}}}/></label>
    <button type="submit" className="tenant-pos-search-submit" aria-label={t('Search')}><Search size={16}/><span>{t('Search')}</span></button>
    <FilterButton count={Object.keys(query.filters).length} onClick={()=>setFilters({...query.filters})} expanded={!!filters} className="pos-filter-toggle" shortcutLabel="F6" buttonRef={filterTrigger}/>
    {filters&&<FilterModal open={!!filters} onClose={closeFilters} activeCount={Object.keys(query.filters).length} onApply={()=>{setQuery({page:1,search,filters:Object.fromEntries(Object.entries(filters).map(([key,value])=>[key,value.trim()]).filter(([,value])=>value))});closeFilters();}} onClear={()=>{setQuery({page:1,search,filters:{}});closeFilters();}}>
     <div className="pos-catalog-filters">
      <label>{t('Exact medicine name')}<input maxLength={200} value={filters.name??''} onChange={e=>setFilters({...filters,name:e.target.value})}/></label>
      <label>{t('Exact Bangla medicine name')}<input maxLength={200} value={filters.nameBangla??''} onChange={e=>setFilters({...filters,nameBangla:e.target.value})}/></label>
      <label>{t('Exact barcode')}<input maxLength={100} value={filters.barcode??''} onChange={e=>setFilters({...filters,barcode:e.target.value})}/></label>
      {medicineReferences.filter(ref=>context.permissions.includes(ref.permission)&&ref.key==='categoryId').map(ref=><div className="pos-reference-filter" key={ref.key}>
       <ReferencePicker tenantId={context.tenant.id} kind={ref.kind} label={ref.label} canRead anchored value={filters[ref.key]??''} onChange={id=>setFilters({...filters,[ref.key]:id})}/>
      </div>)}
      <label>{t('Dosage form')}<input maxLength={80} value={filters.dosageForm??''} onChange={e=>setFilters({...filters,dosageForm:e.target.value})}/></label>
      <label>{t('Strength')}<input maxLength={80} value={filters.strength??''} onChange={e=>setFilters({...filters,strength:e.target.value})}/></label>
      <label><span>{t('In stock only')}</span><input type="checkbox" checked={filters.registeredOnly!=='false'} onChange={e=>setFilters({...filters,registeredOnly:e.target.checked?'':'false'})}/></label>
      <details className="pos-advanced-filters">
       <summary>{t('More filters')}</summary>
       {medicineReferences.filter(ref=>context.permissions.includes(ref.permission)&&ref.key!=='categoryId').map(ref=><div className="pos-reference-filter" key={ref.key}>
        <ReferencePicker tenantId={context.tenant.id} kind={ref.kind} label={ref.label} canRead anchored value={filters[ref.key]??''} onChange={id=>setFilters({...filters,[ref.key]:id})}/>
       </div>)}
      <label>{t('Exact generic name')}<input maxLength={200} value={filters.genericName??''} onChange={e=>setFilters({...filters,genericName:e.target.value})}/></label>
      <label>{t('Exact Bangla generic name')}<input maxLength={200} value={filters.genericNameBangla??''} onChange={e=>setFilters({...filters,genericNameBangla:e.target.value})}/></label>
      <label>{t('Exact unit')}<input maxLength={50} value={filters.unit??''} onChange={e=>setFilters({...filters,unit:e.target.value})}/></label>
      </details>
     </div>
    </FilterModal>}
    {Object.keys(query.filters).length>0&&<button type="button" onClick={()=>setQuery({page:1,search,filters:{}})}>{t('Clear filters')}</button>}
    <label className="tenant-pos-sort">{t('Sort by')}<Select aria-label={t('Sort POS medicines')} value={sortKey} onChange={e=>{setSortKey(e.target.value);setQuery(q=>({...q,page:1}));}}><option value="createdAt:desc">{t('Recently added')}</option><option value="name:asc">{t('Name A–Z')}</option><option value="name:desc">{t('Name Z–A')}</option><option value="salePrice:asc">{t('Price: low to high')}</option><option value="salePrice:desc">{t('Price: high to low')}</option></Select></label>
    <div className="tenant-pos-view-switch" role="group" aria-label={t('Catalog view')}>
     <button type="button" aria-label={t('Card mode')} aria-pressed={mode==='cards'} onClick={()=>chooseMode('cards')}><LayoutGrid size={17}/><span>{t('Card mode')}</span></button>
     <button type="button" aria-label={t('List mode')} aria-pressed={mode==='list'} onClick={()=>chooseMode('list')}><List size={17}/><span>{t('List mode')}</span></button>
    </div>
    {!checkout&&!receipt&&!savedDraft&&<div className="tenant-pos-header-actions">
     <button type="button" className="tenant-pos-tool-icon" disabled={locked} aria-label={t('Barcode search')} title={t('Barcode search')} onClick={openScanner}><Barcode size={18}/></button>
     <button type="button" className="tenant-pos-tool-icon" disabled={locked} aria-label={t('Calculator')} title={t('Calculator')} onClick={()=>setCalculator(true)}><Calculator size={18}/></button>
     <details className="tenant-pos-more-tools"><summary aria-label={t('More POS tools')} title={t('More POS tools')}><MoreHorizontal size={19}/><span>{t('More')}</span><ChevronDown size={14}/>{heldCarts.length>0&&<b aria-label={`${heldCarts.length} ${t('Held carts')}`}>{heldCarts.length}</b>}</summary>
      <div className="tenant-pos-more-menu">
       <button type="button" disabled={locked} aria-haspopup="dialog" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');setShortcutsOpen(true);}}><Keyboard size={17}/>{t('Keyboard shortcuts')}<kbd>?</kbd></button>
       {embedded&&onEnterFullscreen&&<button type="button" disabled={locked} onClick={onEnterFullscreen}><Maximize2 size={17}/>{t('Full screen')}</button>}
       <button type="button" disabled={locked||!lines.length} onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');holdCart();}}><Pause size={17}/>{t('Hold cart')}</button>
       <button type="button" disabled={locked} aria-expanded={showHeld} onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');setShowHeld(value=>!value);}}>{t('Held carts')} ({heldCarts.length})</button>
       <label className="pos-auto-print"><input type="checkbox" checked={autoPrint} onChange={event=>changeAutoPrint(event.target.checked)}/>{t('Auto-print receipt')}</label>
      </div>
     </details>
    </div>}
   </form>
   {scannerOpen&&<form className="tenant-pos-scanner" aria-label={t('Barcode scanner')} onSubmit={scan}>
    <label>{t('Scan barcode')}<input ref={scanInput} value={scanValue} maxLength={200} autoComplete="off" onChange={e=>setScanValue(e.target.value)}/></label>
    <button type="submit" disabled={locked||!scanValue.trim()}>{t(scanPending?'Loading…':'Add item')}</button>
    <button type="button" disabled={scanPending} onClick={()=>{setScannerOpen(false);searchInput.current?.focus();}}>{t('Close barcode scanner')}</button>
   </form>}
   <main className={`tenant-pos-catalog with-cart${embedded?' pos-restored-cashier':''}${cart?' cart-open':''}`}><section className="tenant-pos-products" aria-label={t('POS medicines')}>{busy?<DataSkeleton rows={6}>{t('Loading…')}</DataSkeleton>:<><p className="tenant-pos-products-meta">{rows.length} {t('medicines')}</p><div className={`tenant-pos-medicines ${mode}`}>{rows.map((med,index)=>{
     const batches=med.stocks.filter(s=>saleableStock(s));
     const stock=batches.reduce((total,batch)=>total+batch.quantity,0);
     const tintIndex=[...med.id].reduce((hash,char)=>(Math.imul(hash^char.charCodeAt(0),16777619)>>>0),2166136261)%6;
      const alreadyAdded=cartQuantities[med.id]??0;
     return mode==='list'?<div className="pos-product-cell pos-list-cell" data-in-cart={alreadyAdded>0?'true':undefined} key={med.id}><button type="button" data-pos-tint={String(tintIndex)} className="pos-product-card pos-list-row" disabled={!med.isActive||!stock} title={`${t('Add')} ${med.name}`} aria-label={`${t('Add')} ${med.name}`} onClick={()=>add(med)}>
      <span className="pos-list-icon"><Package size={18}/></span>
      <span className="pos-list-main"><span className="pos-list-title"><strong>{med.name}</strong>{med.unit&&<span className="pos-list-badge">{med.unit}</span>}{batches[0]&&batches[0].unit!==med.unit&&<span className="pos-list-pack">{batches[0].unit}</span>}{alreadyAdded>0&&<span className="pos-live-added">✓ {t('In cart')} ×{alreadyAdded}</span>}</span><small>{med.genericName||med.unit}</small></span>
      <span className="pos-list-right"><span className={stock>0?"pos-list-stock is-in":"pos-list-stock is-out"}>{stock>0?`${stock} ${t('In stock')}`:t('Out of stock')}</span><strong className="pos-list-price">{taka(med.salePrice)}</strong></span>
     </button><div className="pos-list-actions"><button type="button" className="pos-product-detail-trigger pos-list-detail-trigger" title={`${t('View details')} ${med.name}`} aria-label={`${t('View details')} ${med.name}`} onClick={()=>setDetail(med)}><Eye size={16} aria-hidden="true"/></button></div></div>
     :<div className="pos-product-cell pos-card-cell" data-pos-tint={String(tintIndex)} data-in-cart={alreadyAdded>0?'true':undefined} key={med.id}><button type="button" data-pos-tint={String(tintIndex)} className="pos-product-card" disabled={!med.isActive||!stock} onClick={()=>add(med)}>
      <span className="pos-product-icon"><Package size={19}/></span>
      <span className="pos-product-copy"><strong>{med.name}</strong><small>{med.genericName||med.unit}</small>{alreadyAdded>0&&<span className="pos-live-added">✓ {t('In cart')} ×{alreadyAdded}</span>}</span>
      <span className="pos-stock-badge">{stock} {med.unit}</span>
      <span className="pos-product-bottom"><span className="pos-product-price"><strong>{money(med.salePrice)}</strong><small>{batches[0]?.batchNumber??t('No batch')}</small></span><span className="pos-add-icon"><Plus size={16}/>{t('Add')}</span></span>
     </button><div className="pos-product-footer"><button type="button" className="pos-product-detail-trigger" aria-label={`${t('View details')} ${med.name}`} onClick={()=>setDetail(med)}><Eye size={15}/>{t('View details')}</button></div></div>;
    })}</div>{!rows.length&&<p>{t('No medicines found.')}</p>}<nav><button disabled={!meta?.hasPreviousPage} onClick={()=>setQuery(q=>({...q,page:q.page-1}))}>{t('Previous')}</button><span>{query.page} / {Math.max(1,meta?.totalPages??0)}</span><button disabled={!meta?.hasNextPage} onClick={()=>setQuery(q=>({...q,page:q.page+1}))}>{t('Next')}</button></nav></>}</section>
   <aside className="tenant-pos-cart" aria-label={t('Current sale')}>
    <header><h2>{t('Current sale')} <small>· {lines.length} {t('items')}</small></h2>{(!embedded||cart)&&<button aria-label={t('Close cart')} onClick={()=>setCart(false)}>×</button>}</header>
    <div className="tenant-pos-cart-lines">{!lines.length&&<div className="tenant-pos-empty-cart"><ShoppingBag size={25}/><strong>{t('Your cart is empty')}</strong><small>{t('Search or scan a medicine to begin a sale.')}</small></div>}{lines.map(l=><article key={l.stock.id}><div><strong>{l.medicine.name}</strong><button aria-label={`${t('Remove')} ${l.medicine.name}`} onClick={()=>setLines(old=>old.filter(v=>v.stock.id!==l.stock.id))}>×</button></div><Select aria-label={`${t('Batch')} ${l.medicine.name}`} value={l.stock.id} onChange={e=>{const stock=l.medicine.stocks.find(s=>s.id===e.target.value);if(!stock||lines.some(v=>v.stock.id===stock.id&&v!==l))return;setLines(old=>old.map(v=>v===l?{...v,stock,quantity:Math.min(v.quantity,stock.quantity)}:v));setEditing(stock.id);}}>{l.medicine.stocks.filter(s=>saleableStock(s)).map(s=><option key={s.id} value={s.id}>{s.batchNumber} · {s.quantity} {s.unit} · {new Date(s.expiryDate).toLocaleDateString()}</option>)}</Select><div className="tenant-pos-quantity"><button aria-label={`${t('Decrease')} ${l.medicine.name}`} onClick={()=>quantity(l.stock.id,l.quantity-1)}>−</button><input ref={editing===l.stock.id?quantityInput:undefined} aria-label={`${t('Quantity')} ${l.medicine.name}`} type="number" min="1" max={l.stock.quantity} value={l.quantity} onFocus={()=>setEditing(l.stock.id)} onChange={e=>quantity(l.stock.id,Number(e.target.value))} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setCart(false);searchInput.current?.focus();searchInput.current?.select();}}}/><button aria-label={`${t('Increase')} ${l.medicine.name}`} onClick={()=>quantity(l.stock.id,l.quantity+1)}>+</button><strong>{posLineNet(l)===null?'—':money(posLineNet(l)!)}</strong></div>{itemDiscountControl(l)}</article>)}</div>
    <footer className="pos-smart-cart-footer"><div className="pos-smart-totals"><div><span>{t('Subtotal')}</span><strong>{money((totals?.subtotal??0)+lineDiscountTotal)}</strong></div><div><span>{t('Item discount')}</span><strong>− {money(lineDiscountTotal)}</strong></div><div><span>{t('Sale discount')}</span><strong>− {money(totals?.discount??0)}</strong></div><div><span>{t('VAT')}</span><strong>{money(totals?.tax??0)}</strong></div><div className="pos-smart-grand"><span>{t('Grand total')}</span><strong>{money(totals?.total??0)}</strong></div></div><div className="pos-smart-actions"><button className="pos-quick-cash" disabled={!lines.length||locked||!totals} onClick={quickCashCheckout}>{t('Quick Cash Checkout')} · {money(totals?.total??0)}</button><button className="pos-checkout-alt" disabled={!lines.length||locked} onClick={startCheckout}>{t('Proceed to checkout')}</button></div></footer>
   </aside>
   </main><footer className="tenant-pos-bottom"><button onClick={()=>setCart(v=>!v)}>{t('Cart')} ({lines.length}) · {money(totals?.total??0)}</button><button className="pos-quick-cash" disabled={!lines.length||locked||!totals} onClick={quickCashCheckout}>{t('Quick Cash')}</button><button disabled={!lines.length||locked} onClick={startCheckout}>{t('Checkout')}</button></footer>
  </>)}
  {receipt&&<PosReceiptDialog onClose={()=>{focusAfterReceipt.current=true;setReceipt(null);selectCustomer(null);setPaymentAmount('');setQuickCashPrefill(false);setDiscount('0');setVat('0');setNote('');setAccount('');setQuery(q=>({...q}));}}><CommittedReceipt key={receipt.invoiceNumber} receipt={receipt} autoPrint={autoPrint} returnAfterPrint customerName={receiptCustomerName} advance={receiptAdvance} branch={branch} tenantName={context.tenant.name} onNew={()=>{focusAfterReceipt.current=true;setReceipt(null);selectCustomer(null);setPaymentAmount('');setQuickCashPrefill(false);setDiscount('0');setVat('0');setNote('');setAccount('');setQuery(q=>({...q}));}}/></PosReceiptDialog>}
  {addingCustomer&&<dialog ref={customerDialog} className="pos-add-customer-dialog" aria-label={t('Add customer')} onCancel={event=>{event.preventDefault();event.stopPropagation();}}>
   <CustomerProfileForm context={context} before={null} quick onClose={()=>setAddingCustomer(false)} onReload={()=>{}} onSaved={record=>{selectCustomer(record);setAddingCustomer(false);}}/>
  </dialog>}
  {calculator&&<PosCalculator onClose={()=>setCalculator(false)} onApply={checkout?(value)=>{setQuickCashPrefill(false);setPaymentAmount(String(value));}:undefined}/>}
  {detail&&<ProductDetailDialog medicine={detail} onClose={()=>setDetail(null)} onAdd={med=>add(med)} money={money}/>}
  {shortcutsOpen&&<PosShortcutsDialog onClose={()=>setShortcutsOpen(false)}/>}
 </dialog>;
}
export function DiscardCartDialog({items,held,onKeep,onDiscard}:{items:number;held:number;onKeep:()=>void;onDiscard:()=>void}){
 const {t}=useLanguage();
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const current=dialog.current;current?.showModal();return()=>current?.close();},[]);
 return <dialog ref={dialog} className="tenant-pos-discard-dialog" aria-labelledby="pos-discard-title" aria-describedby="pos-discard-description" onCancel={event=>{event.preventDefault();event.stopPropagation();onKeep();}}>
  <h2 id="pos-discard-title">{t('Leave POS without saving?')}</h2>
  <p id="pos-discard-description">{t('If you leave now, your unsaved cart will be cleared.')}</p>
  <ul><li>{t('Items in cart')} <strong>{items}</strong></li>{held>0&&<li>{t('Held carts')} <strong>{held}</strong></li>}</ul>
  <footer><button type="button" autoFocus onClick={onKeep}>{t('Keep working')}</button><button type="button" onClick={onDiscard}>{t('Discard and exit')}</button></footer>
 </dialog>;
}
function PosReceiptDialog({children,onClose}:{children:React.ReactNode;onClose:()=>void}){
 const {t}=useLanguage(),modal=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=modal.current;node?.showModal();return()=>node?.close();},[]);
 return <dialog ref={modal} className="tenant-pos-receipt-modal" aria-label={t('Receipt preview')} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}>
  <header><h2>{t('Receipt preview')}</h2><button type="button" aria-label={t('Close')} onClick={onClose}>×</button></header>
  {children}
 </dialog>;
}
type ReceiptView=Pick<PosReceipt,'invoiceNumber'|'createdAt'|'paymentStatus'|'totalPrice'|'discountAmount'|'taxAmount'|'netPrice'|'paidAmount'|'dueAmount'>&{status?:string;saleItems:(PosReceipt['saleItems'][number]&{discountAmount?:number|string})[];returnTotal?:number|string;returnDueReduction?:number|string};
export function CommittedReceipt({receipt,branch,tenantName,customerName,advance,onNew,actionLabel='New sale',autoPrint=false,returnAfterPrint=false}:{receipt:ReceiptView;branch:WorkspaceBranch;tenantName:string;customerName:string;advance:number;onNew:()=>void;actionLabel?:string;autoPrint?:boolean;returnAfterPrint?:boolean}){
 const {t,language}=useLanguage(),content=useRef<HTMLElement>(null);
 const printFrame=useRef<HTMLIFrameElement|null>(null),autoPrinted=useRef(false);
 const print=useCallback(()=>{
  if(!content.current||printFrame.current)return;
  const frame=document.createElement('iframe');
  frame.title='Receipt print document';
  frame.style.cssText='position:fixed;width:0;height:0;border:0';
  document.body.append(frame);
  const doc=frame.contentDocument,win=frame.contentWindow;
  if(!doc||!win){frame.remove();return;}
  printFrame.current=frame;
  const remove=()=>{frame.remove();if(printFrame.current===frame)printFrame.current=null;};
  doc.title=receipt.invoiceNumber;
  doc.documentElement.lang=language;
  const style=doc.createElement('style');
  style.textContent=receiptPrintStyles;
  doc.head.append(style);
  doc.body.append(content.current.cloneNode(true));
  win.addEventListener('afterprint',()=>{remove();if(returnAfterPrint)onNew();},{once:true});
  const images=Array.from(doc.images);
  void Promise.allSettled(images.map(image=>image.decode())).then(()=>{
   if(!frame.isConnected)return;
   win.focus();win.print();
   setTimeout(remove,30000);
  }).catch(remove);
 },[receipt.invoiceNumber,language,returnAfterPrint,onNew]);
 const due=Number(receipt.dueAmount)>0;
 const raw=receipt as ReceiptView&{id?:string;tenantId?:string;receiptSnapshot?:unknown};
 const snapshot=receiptSnapshot(raw.receiptSnapshot,raw.tenantId??'',branch.id);
 const [logoReady,setLogoReady]=useState(false);
 const handleLogoReady=useCallback(()=>setLogoReady(true),[]);
 const ready=!snapshot?.logo||logoReady;
 useEffect(()=>{
  if(!autoPrint||!ready||autoPrinted.current)return;
  autoPrinted.current=true;
  print();
 },[autoPrint,ready,print]);
 return <main className="tenant-pos-receipt"><article ref={content} data-due={due} data-template={snapshot?.template??'standard'}><header className="pos-receipt-brand"><h2>{snapshot?.name?.trim()||tenantName}</h2>{snapshot?.logo&&raw.id&&raw.tenantId&&<ReceiptLogo key={raw.id} tenantId={raw.tenantId} saleId={raw.id} onReady={handleLogoReady}/>}{snapshot?.address&&<p>{snapshot.address}</p>}{snapshot?.phone&&<p>{snapshot.phone}</p>}</header><section className="pos-receipt-meta"><strong>{receipt.invoiceNumber}</strong><p>{new Date(receipt.createdAt).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka'})}</p><p>{customerName} · {t(receipt.paymentStatus==='paid'?'Paid':receipt.paymentStatus==='partial'?'Partial payment':'Unpaid')}</p>{snapshot?.issuedBy&&<p>{t('Issued by')}: {snapshot.issuedBy.name}</p>}</section>
  {receipt.status==='returned'&&<p><strong>{t('Returned invoice')}</strong></p>}{due&&<div className="pos-due-stamp">{t('DUE')}</div>}
  <div className="pos-receipt-column-labels"><span>{t('Item')}</span><span>{t('Amount')}</span></div>
  <ul>{receipt.saleItems.map(l=><li key={l.id}><span>{l.itemName}<small>{l.quantity} {l.unit} × {money(l.price)}</small>{Number(l.discountAmount)>0&&<small>{t('Line discount')}: {money(l.discountAmount!)}</small>}</span><strong>{money(l.totalPrice)}</strong></li>)}</ul>
  <dl>{[['Subtotal',Number(receipt.totalPrice)+receipt.saleItems.reduce((sum,item)=>sum+Number(item.discountAmount??0),0)],...(receipt.saleItems.some(item=>Number(item.discountAmount)>0)?[['Item discount',receipt.saleItems.reduce((sum,item)=>sum+Number(item.discountAmount??0),0)] as const]:[]),['Discount',receipt.discountAmount],['VAT',receipt.taxAmount],['Total',receipt.netPrice],[advance>0?'Paid incl. advance':'Paid',receipt.paidAmount],...(advance>0?[['Advance applied',advance] as const]:[]),...(Number(receipt.returnTotal)>0?[['Returns total',receipt.returnTotal!] as const]:[]),...(Number(receipt.returnDueReduction)>0?[['Due reduced by returns',receipt.returnDueReduction!] as const]:[])].map(([label,value])=><div key={label} className={label==='Total'?'pos-receipt-grand':undefined}><dt>{t(String(label))}</dt><dd>{money(value)}</dd></div>)}{due&&<div className="pos-receipt-due"><dt>{t('Outstanding due')}</dt><dd>{money(receipt.dueAmount)}</dd></div>}</dl>
 {snapshot?.footer&&<footer className="pos-receipt-note">{snapshot.footer}</footer>}
 </article><div><button disabled={!ready} onClick={print}>{t('Print receipt')}</button><button onClick={onNew}>{t(actionLabel)}</button></div></main>;
}

const receiptPrintStyles=`
 @page { size: portrait; margin: 3mm; }
 * { box-sizing: border-box; }
 body { width: 72mm; max-width: 100%; margin: 0 auto; color: #111; font: 10pt/1.35 system-ui, sans-serif; overflow-wrap: anywhere; }
 .pos-receipt-brand > img { display: block; object-fit: contain; max-block-size: 18mm; margin: 1mm auto 2mm; }
 h2 { font-size: 15pt; margin: 0 0 1mm; }
 p { margin: .6mm 0; }
 .pos-receipt-brand { text-align: center; }
 .pos-receipt-meta { margin: 2mm 0; padding: 2mm 0; border-top: 1px dashed; border-bottom: 1px dashed; font-size: 9pt; }
 .pos-receipt-column-labels, li, dl > div { display: flex; justify-content: space-between; gap: 3mm; break-inside: avoid; }
 .pos-receipt-column-labels, .pos-receipt-grand { font-weight: 800; }
 ul, dl, dd { padding: 0; margin: 0; }
 li, dl > div { margin: 1.2mm 0; }
 li > strong, dd { white-space: nowrap; }
 small { display: block; font-size: 8pt; }
 dl { margin-top: 2mm; padding-top: 1mm; border-top: 1px dashed; }
 .pos-receipt-grand, .pos-receipt-due { font-size: 12pt; font-weight: 800; }
 .pos-due-stamp { text-align: center; border: 2px solid; margin: 2mm 0; padding: 1mm; font-weight: 800; }
 .pos-receipt-note { text-align: center; border-top: 1px dashed; margin-top: 2mm; padding-top: 2mm; }
 [data-template=compact] li, [data-template=compact] dl > div { margin-block: .7mm; }
 button { display: none; }
`;
