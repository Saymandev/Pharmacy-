"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {BookOpenCheck,Plus,X} from 'lucide-react';
import {ReferencePicker} from './reference-picker';
import {Select} from '@/components/ui/select';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {type ShopContext} from './shop-contract';
import {type WorkspaceBranch} from './workspace-contract';
import {createWorkspaceClient,WorkspaceError} from './workspace-client';
import {validPurchaseBody,validPurchaseResult,purchaseTotals,purchaseLinePreview,type PurchaseBody} from './purchase-policy';
import {purchaseMedicineDefaults} from './purchase-medicine-defaults';
import {SupplierQuickCreate} from './supplier-quick-create';
import {PurchaseMasterLookup} from './purchase-master-lookup';
type Line={key:string;medicineId:string;medicineName:string;unit:string;price:string;salePrice:string;mrp:string;quantity:string;batchNumber:string;expiryDate:string;rackNumber:string;discountAmount:string;prefillLoading:boolean;prefillError:string};
const deliveryDefaults=()=>({unit:'Pcs',price:'0',salePrice:'0',mrp:'0',quantity:'1',batchNumber:'',expiryDate:'',rackNumber:'',discountAmount:'0'});
const newLine=():Line=>({key:crypto.randomUUID(),medicineId:'',medicineName:'',...deliveryDefaults(),prefillLoading:false,prefillError:''});
const fields=[['batchNumber','Batch number'],['expiryDate','Expiry date'],['quantity','Quantity'],['unit','Unit'],['price','Unit cost'],['salePrice','Sale price'],['mrp','MRP'],['discountAmount','Line discount'],['rackNumber','Rack']] as const;
const batchFields=fields.filter(([key])=>['batchNumber','expiryDate','rackNumber'].includes(key));
const pricingFields=fields.filter(([key])=>!['batchNumber','expiryDate','rackNumber'].includes(key));
export function PurchaseEditor({context,branch,onClose,onSaved}:{context:ShopContext;branch:WorkspaceBranch;onClose:()=>void;onSaved:(reference:string)=>void}){
 const {t}=useLanguage(),dialog=useRef<HTMLDialogElement>(null),supplierTrigger=useRef<HTMLButtonElement>(null),client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null),active=useRef(false),submitting=useRef(false),attempt=useRef<{body:PurchaseBody;key:string}|null>(null),medicineRequests=useRef(new Map<string,number>());
 const [step,setStep]=useState<1|2>(1),[supplierId,setSupplierId]=useState(''),[supplierLabel,setSupplierLabel]=useState(''),[quickSupplierOpen,setQuickSupplierOpen]=useState(false),[lines,setLines]=useState<Line[]>([]),[status,setStatus]=useState<'pending'|'completed'>('pending'),[discount,setDiscount]=useState('0'),[note,setNote]=useState(''),[review,setReview]=useState<PurchaseBody|null>(null),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState('');
 const [masterLineKey,setMasterLineKey]=useState<string|null>(null),[masterNotice,setMasterNotice]=useState('');
 const allowed=['purchase:create','medicine:read','supplier:read'].every(permission=>context.permissions.includes(permission));
 const canAttachMaster=allowed&&context.permissions.includes('medicine:create');
 useEffect(()=>{const node=dialog.current;node?.showModal();queueMicrotask(()=>setLines([newLine()]));return()=>node?.close();},[]);
 useEffect(()=>{const transport=createWorkspaceClient(context.tenant.id,sessionBoundary.capture().signal);client.current=transport;active.current=true;return()=>{active.current=false;transport.dispose();};},[context]);
 function close(){if(!submitting.current&&!uncertain)onClose();}
 function closeQuickSupplier(){setQuickSupplierOpen(false);queueMicrotask(()=>supplierTrigger.current?.focus({preventScroll:true}));}
 async function selectMedicine(key:string,id:string){
  const revision=(medicineRequests.current.get(key)??0)+1;medicineRequests.current.set(key,revision);
  setError('');setLines(current=>current.map(line=>line.key===key?{...line,...(line.medicineId===id?{}:deliveryDefaults()),medicineId:id,medicineName:'',unit:'Pcs',price:'0',salePrice:'0',mrp:'0',prefillLoading:!!id,prefillError:''}:line));
  if(!id||!client.current)return false;
  try{
   const medicine=await client.current.medicine(id,branch.id);
   const defaults=purchaseMedicineDefaults(medicine,context.tenant.id,id);
   if(!active.current||medicineRequests.current.get(key)!==revision)return false;
   setLines(current=>current.map(line=>line.key===key&&line.medicineId===id?{...line,...defaults,medicineName:typeof (medicine as {name?:unknown}).name==='string'&&(medicine as {name:string}).name.trim()?(medicine as {name:string}).name.trim():'Selected medicine',prefillLoading:false,prefillError:''}:line));
   return true;
  }catch(cause){
   if(!active.current||medicineRequests.current.get(key)!==revision)return false;
   const message=cause instanceof Error?cause.message:'Medicine details could not be loaded. Select the medicine again.';
   setLines(current=>current.map(line=>line.key===key&&line.medicineId===id?{...line,medicineId:'',medicineName:'',prefillLoading:false,prefillError:message}:line));
   return false;
  }
 }
 function build():PurchaseBody{
  if(lines.some(line=>line.prefillLoading||line.prefillError))throw new Error('Wait for medicine details or reselect the medicine before reviewing.');
  const amount=(value:string)=>{if(!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value))throw new Error('Use non-negative prices with at most two decimals.');return Number(value);};
  const body:PurchaseBody={branchId:branch.id,supplierId,type:'pharmacy',status,discountAmount:amount(discount),payments:[],note:note.trim(),purchaseItems:lines.map(line=>{if(!/^\d+$/.test(line.quantity))throw new Error('Quantity must be a positive whole number.');const date=new Date(`${line.expiryDate}T00:00:00.000Z`);if(!/^\d{4}-\d{2}-\d{2}$/.test(line.expiryDate)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==line.expiryDate)throw new Error('Enter a valid expiry date.');return {medicineId:line.medicineId,unit:line.unit.trim(),price:amount(line.price),salePrice:amount(line.salePrice),mrp:amount(line.mrp),quantity:Number(line.quantity),batchNumber:line.batchNumber.trim(),expiryDate:date.toISOString(),rackNumber:line.rackNumber.trim(),discountAmount:amount(line.discountAmount)};})};
  if(!validPurchaseBody(body))throw new Error('Check supplier, medicines, batches, quantities, dates and discounts. Duplicate medicine/batch lines are not allowed.');return body;
 }
 async function submit(event:FormEvent){event.preventDefault();if(!allowed||submitting.current||!client.current)return;setError('');
  if(!review){if(step===1){if(!supplierId){setError(t('Select a supplier before adding medicines.'));return;}setStep(2);return;}try{setReview(build());}catch(cause){setError(t(cause instanceof Error?cause.message:'Invalid purchase.'));}return;}
  if(!attempt.current)attempt.current={body:review,key:crypto.randomUUID()};const current=attempt.current;submitting.current=true;setSaving(true);
  try{const result=await client.current.createPurchase(current.body,current.key);if(!active.current)return;if(!validPurchaseResult(result,context.tenant.id,current.body))throw new Error('Purchase save status could not be verified. Retry the same details.');setUncertain(false);onSaved((result as {poNumber:string}).poNumber);}
  catch(cause){if(!active.current)return;setUncertain(!(cause instanceof WorkspaceError)||cause.status>=500);setError(cause instanceof Error?t(cause.message):t('Purchase could not be saved.'));}
  finally{submitting.current=false;if(active.current)setSaving(false);}
 }
 const totals=review?purchaseTotals(review):null,selectedCount=lines.filter(line=>!!line.medicineId).length;
 return <><dialog ref={dialog} className="tenant-editor tenant-bulk-editor workspace-branch-dialog tenant-purchase-editor" aria-labelledby="tenant-purchase-title" onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target!==event.currentTarget)return;const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close();}}>
  <header><div><h2 id="tenant-purchase-title">{t(review?'Review purchase':'New purchase')}</h2><p>{context.tenant.name} · {branch.name}</p></div><div className="tenant-purchase-steps" aria-label={t('Purchase steps')}><span data-current={!review&&step===1||undefined}>1 · {t('Supplier')}</span><span data-current={!review&&step===2||undefined}>2 · {t('Medicines and batches')}</span><span data-current={!!review||undefined}>3 · {t('Review and receive')}</span></div><button type="button" aria-label={t('Close purchase')} disabled={saving||uncertain} onClick={close}><X size={18}/></button></header>
  {error&&<div role="alert" className="shop-access-error">{error}</div>}
  {uncertain&&<p role="status">{t('Purchase save status is unknown. Retry the same details.')}</p>}
  <form onSubmit={submit}>
   {!review&&step===1&&<fieldset disabled={saving||!allowed} className="tenant-purchase-supplier-step"><legend>{t('Supplier and stock receipt')}</legend><p className="tenant-purchase-step-intro">{t('Choose the supplier and decide whether stock should be received now or saved as pending.')}</p><div className="tenant-editor-grid">
    <div className="tenant-editor-reference tenant-purchase-supplier-field"><div className="tenant-purchase-supplier-label"><span>{t('Supplier')} *</span>{context.permissions.includes('supplier:create')&&<button ref={supplierTrigger} type="button" className="tenant-purchase-add-supplier" disabled={!!review||saving} onClick={()=>setQuickSupplierOpen(true)}><Plus size={15}/>{t('Add supplier')}</button>}</div><ReferencePicker tenantId={context.tenant.id} kind="suppliers" label="Purchase supplier" anchored value={supplierId} currentLabel={supplierLabel} canRead={context.permissions.includes('supplier:read')} disabled={!!review} onChange={(id,name)=>{setSupplierId(id);setSupplierLabel(name??'');}}/></div>
    <label><span>{t('Purchase status')}</span><Select aria-label={t('Purchase status')} value={status} onChange={event=>setStatus(event.target.value as 'pending'|'completed')}><option value="pending">{t('Pending')}</option><option value="completed">{t('Completed')}</option></Select></label>
   </div><p className="tenant-purchase-status-note" data-receives-stock={status==='completed'||undefined}>{t(status==='pending'?'Pending saves a draft without adding stock.':'Completed receives stock immediately. Verify batch cost, unit, MRP and expiry.')}</p></fieldset>}
    {!review&&step===2&&<fieldset disabled={saving||!allowed} className="tenant-purchase-medicines-step"><legend>{t('Medicine selection and delivery batches')}</legend><div className="tenant-purchase-workspace-overview"><div><strong>{selectedCount} / {lines.length} {t('medicines selected')}</strong><span>{t('Select a medicine, then enter its new batch and expiry. Prices are prefilled from the catalog.')}</span></div><span className="tenant-purchase-workspace-count">{lines.length} {t('lines')}</span></div>{masterNotice&&<p role="status" className="tenant-purchase-prefill-note">{t(masterNotice)}</p>}<div className="tenant-purchase-selected-lines" aria-label={t('Selected purchase medicines')}>{lines.map((line,index)=><span key={line.key} data-selected={!!line.medicineId||undefined}>{index+1}. {line.medicineName||t('Select medicine')}{line.medicineId&&<strong>✓</strong>}</span>)}</div>
   {lines.map((line,index)=><section className="tenant-purchase-line" key={line.key}><div className="tenant-purchase-line-heading"><h3>{line.medicineName||t('Purchase line')} {index+1}</h3>{line.medicineId&&<span className="tenant-purchase-selected-badge">✓ {t('Selected')}</span>}<button type="button" disabled={lines.length===1} onClick={()=>{setLines(value=>value.filter(item=>item.key!==line.key));if(masterLineKey===line.key)setMasterLineKey(null);}}>{t('Remove line')} {index+1}</button></div><ReferencePicker tenantId={context.tenant.id} branchId={branch.id} kind="stock-medicines" label={`Purchase medicine ${index+1}`} anchored value={line.medicineId} canRead={context.permissions.includes('medicine:read')} disabled={!!review} onChange={id=>void selectMedicine(line.key,id)}/>
    {canAttachMaster&&<button type="button" className="tenant-purchase-master-trigger" aria-expanded={masterLineKey===line.key} onClick={()=>{setMasterNotice('');setMasterLineKey(value=>value===line.key?null:line.key);}}><BookOpenCheck size={16}/>{t(masterLineKey===line.key?'Close Medicine Master':'Find in Medicine Master')}</button>}
    {masterLineKey===line.key&&canAttachMaster&&<PurchaseMasterLookup key={line.key} tenantId={context.tenant.id} onClose={()=>setMasterLineKey(null)} onSelected={async saved=>{
      const loaded=await selectMedicine(line.key,saved.medicineId);
      if(!loaded)throw new Error('Shop medicine was linked, but its purchase details could not be loaded. Reload the purchase line.');
      setMasterNotice(saved.created?'Medicine added to shop catalog. Enter this delivery batch, expiry and verify all prices.':'Linked medicine selected. Verify the batch, expiry and prices.');
      setMasterLineKey(null);
    }}/>}
    {line.prefillLoading&&<p role="status" className="tenant-purchase-prefill-note">{t('Loading medicine prices and unit…')}</p>}
    {line.prefillError&&<p role="alert" className="shop-access-error">{t(line.prefillError)}</p>}
    <div className="tenant-purchase-field-groups">{([{title:'Batch and expiry',fields:batchFields},{title:'Quantity and prices',fields:pricingFields}]as const).map(group=><section key={group.title} aria-label={t(group.title)}><h4>{t(group.title)}</h4><div className="tenant-editor-grid">{group.fields.map(([key,label])=><label key={key}><span>{t(label)}{key==='rackNumber'?'':' *'}</span><input aria-label={`${t(label)} ${index+1}`} disabled={line.prefillLoading&&['unit','price','salePrice','mrp'].includes(key)} required={key!=='rackNumber'} type={key==='expiryDate'?'date':'text'} inputMode={['price','salePrice','mrp','discountAmount'].includes(key)?'decimal':key==='quantity'?'numeric':undefined} maxLength={key==='unit'?50:100} value={line[key]} onChange={event=>setLines(value=>value.map(item=>item.key===line.key?{...item,[key]:event.target.value}:item))}/>{key==='expiryDate'&&<small className="tenant-purchase-field-hint">{t('Expiry is required to track each stock batch. Use the date printed on the package.')}</small>}</label>)}</div></section>)}</div>
    <PurchaseLineEstimate line={line} index={index} t={t}/>
    <small className="tenant-purchase-prefill-note">{t('Unit and catalog prices fill automatically. Enter the new batch number and expiry for this delivery.')}</small>
   </section>)}
   <button type="button" disabled={lines.length>=50} onClick={()=>setLines(value=>[...value,newLine()])}>{t('Add purchase line')}</button>
   <div className="tenant-editor-grid"><label><span>{t('Purchase discount')}</span><input required inputMode="decimal" value={discount} onChange={event=>setDiscount(event.target.value)}/></label><label><span>{t('Note')}</span><input maxLength={2000} value={note} onChange={event=>setNote(event.target.value)}/></label></div>
   </fieldset>}
   {review&&<section className="tenant-purchase-review-screen" aria-label={t('Purchase review summary')}><div className="tenant-purchase-review-message" data-receives-stock={review.status==='completed'||undefined}><strong>{t(review.status==='completed'?'Receive stock in this branch':'Save as pending purchase')}</strong><span>{t(review.status==='completed'?'Confirming will add these batches to branch stock.':'No stock will be posted until this purchase is completed.')}</span></div><div className="tenant-purchase-review-facts"><div><small>{t('Supplier')}</small><strong>{supplierLabel||t('Selected supplier')}</strong></div><div><small>{t('Purchase status')}</small><strong>{t(review.status==='completed'?'Completed':'Pending')}</strong></div><div><small>{t('Medicines')}</small><strong>{review.purchaseItems.length}</strong></div></div><h3>{t('Delivery items')}</h3><div className="tenant-purchase-review-items">{review.purchaseItems.map((item,index)=><article key={item.medicineId+item.batchNumber}><div><strong>{lines[index]?.medicineName||t('Medicine')+' '+(index+1)}</strong><span>{t('Batch number')}: {item.batchNumber} · {t('Expiry date')}: {item.expiryDate.slice(0,10)}</span></div><div><span>{item.quantity} {item.unit} × BDT {item.price.toFixed(2)}</span><strong>BDT {(item.price*item.quantity-item.discountAmount).toFixed(2)}</strong></div></article>)}</div>{review.note&&<p className="tenant-purchase-review-note">{t('Note')}: {review.note}</p>}</section>}
   <footer className="tenant-purchase-footer">
    <div className="tenant-purchase-footer-details">
   {totals&&<section className="tenant-stock-summary" aria-label={t('Purchase totals')}><strong>{t('Subtotal')}: BDT {totals.subtotal.toFixed(2)}</strong><span>{t('Discount')}: BDT {totals.discount.toFixed(2)}</span><strong>{t('Net payable')}: BDT {totals.net.toFixed(2)}</strong><span>{t('Outstanding due')}: BDT {totals.net.toFixed(2)}</span></section>}
   <p>{t('This purchase is saved on credit. Supplier payment is recorded separately.')}</p>
    </div>
    <div className="tenant-purchase-footer-actions">{(review||step===2)&&<button type="button" disabled={saving||uncertain} onClick={()=>{if(review){attempt.current=null;setReview(null);}else setStep(1);setError('');}}>{t(review?'Back to edit':'Back to supplier')}</button>}<button type="submit" disabled={!allowed||saving}>{t(saving?'Saving…':uncertain?'Retry same save':review?'Confirm purchase':step===1?'Continue to medicines':'Review purchase')}</button></div>
   </footer>
  </form>
 </dialog>{quickSupplierOpen&&<SupplierQuickCreate context={context} onClose={closeQuickSupplier} onCreated={supplier=>{setSupplierId(supplier.id);setSupplierLabel(supplier.name);closeQuickSupplier();}}/>}</>;
}
function PurchaseLineEstimate({line,index,t}:{line:Line;index:number;t:(key:string)=>string}){
 const estimate=line.medicineId&&!line.prefillLoading&&!line.prefillError?purchaseLinePreview(line.quantity,line.price,line.discountAmount):null;
 return <div className="tenant-purchase-line-preview"><span>{t('Line total')} <small>({t('Quantity')} × {t('Unit cost')} − {t('Line discount')})</small></span><output aria-label={`${t('Line total')} ${index+1}`}>{estimate===null?'—':`BDT ${estimate.toFixed(2)}`}</output></div>;
}
