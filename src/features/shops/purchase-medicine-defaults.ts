import {purchaseCents} from './purchase-policy.ts';

export type PurchaseMedicineDefaults={unit:string;price:string;salePrice:string;mrp:string};

// Batch number, expiry and quantity belong to the NEW delivery, not the catalog item.
// Only reusable catalog values should be copied into a new purchase line.
export function purchaseMedicineDefaults(value:unknown,tenantId:string,medicineId:string):PurchaseMedicineDefaults{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Medicine details could not be loaded. Select the medicine again.');
 const medicine=value as Record<string,unknown>;
 if(medicine.id!==medicineId||medicine.tenantId!==tenantId||medicine.isActive!==true||typeof medicine.unit!=='string'||!medicine.unit.trim()||medicine.unit.length>50)throw new Error('Selected medicine is unavailable or belongs to another shop.');
 const price=(field:'purchasePrice'|'salePrice'|'mrp')=>{
  const raw=medicine[field];
  if(typeof raw!=='number'&&typeof raw!=='string'||String(raw).trim()==='')throw new Error('Medicine prices are missing. Review the catalog item.');
  const amount=Number(raw);
  try{purchaseCents(amount);}catch{throw new Error('Medicine prices are invalid. Review the catalog item.');}
  return amount.toFixed(2);
 };
 return {unit:medicine.unit.trim(),price:price('purchasePrice'),salePrice:price('salePrice'),mrp:price('mrp')};
}
