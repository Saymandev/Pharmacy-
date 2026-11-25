"use client";

import {useState} from 'react';
import {ArrowDownLeft,ArrowUpRight,ClipboardList,Truck} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import type {ShopContext} from './shop-contract';
import type {WorkspaceBranch} from './workspace-contract';
import {PurchaseEditor} from './purchase-editor';
import {PurchaseManager} from './purchase-manager';
import {SupplierManager} from './supplier-manager';

export function TenantPurchases({context,branch,writesEnabled,onOpenChange,detailId=null,onDetailChange}:{context:ShopContext;branch:WorkspaceBranch;writesEnabled:boolean;onOpenChange:(open:boolean)=>void;detailId?:string|null;onDetailChange?:(id:string|null)=>void}){
 const {t}=useLanguage(),[dialog,setDialog]=useState<'new'|'list'|'suppliers'|null>(null),[notice,setNotice]=useState('');
 function open(next:'new'|'list'|'suppliers'){setNotice('');setDialog(next);onOpenChange(true);}
 function close(){setDialog(null);onOpenChange(false);}
 const canRead=context.permissions.includes('purchase:read'),canCreate=writesEnabled&&context.permissions.includes('purchase:create');
 return <section className="tenant-purchase-hub" aria-label={t('Purchase management')}><div className="tenant-feature-cards">
  {canRead&&<button className="tenant-purchase-hub-card" onClick={()=>open('list')}><span className="tenant-purchase-hub-icon"><ClipboardList size={23}/></span><strong>{t('Branch purchases')}</strong><span>{t('Review purchase orders, returns and supplier payments.')}</span><ArrowUpRight className="tenant-purchase-hub-arrow" size={18}/></button>}
  {canCreate&&<button className="tenant-purchase-hub-card" onClick={()=>open('new')}><span className="tenant-purchase-hub-icon"><ArrowDownLeft size={23}/></span><strong>{t('New purchase')}</strong><span>{t('Receive medicines and stock into the selected branch.')}</span><ArrowUpRight className="tenant-purchase-hub-arrow" size={18}/></button>}
  {context.permissions.includes('supplier:read')&&<button className="tenant-purchase-hub-card" onClick={()=>open('suppliers')}><span className="tenant-purchase-hub-icon"><Truck size={23}/></span><strong>{t('Shop suppliers')}</strong><span>{t('Manage supplier profiles and purchase references.')}</span><ArrowUpRight className="tenant-purchase-hub-arrow" size={18}/></button>}
 </div>{notice&&<p role="status" className="tenant-save-notice">{t(notice)}</p>}
  {dialog==='new'&&<PurchaseEditor context={context} branch={branch} onClose={close} onSaved={reference=>{close();setNotice(`Purchase saved: ${reference}`);}}/>}
  {dialog==='list'&&<PurchaseManager context={context} branch={branch} writesEnabled={writesEnabled} detailId={detailId} onDetailChange={onDetailChange} onClose={()=>{onDetailChange?.(null);close();}}/>}
  {dialog==='suppliers'&&<SupplierManager context={context} writesEnabled={writesEnabled} onClose={close}/>}
 </section>;
}
