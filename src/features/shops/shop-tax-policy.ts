export type ShopTaxConfigs={taxName:string;taxPercentage:number;isTaxInclusive:boolean;taxRegistrationNumber:string};
export type ShopTaxSettings={name:'tax';revision:number;configs:ShopTaxConfigs};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const money=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100&&Math.abs(Math.round(v*100)-v*100)<1e-7;

export function validShopTaxConfigs(v:unknown):v is ShopTaxConfigs{
 return record(v)&&Object.keys(v).length===4&&Object.keys(v).every(k=>['taxName','taxPercentage','isTaxInclusive','taxRegistrationNumber'].includes(k))&&
  typeof v.taxName==='string'&&v.taxName.trim().length>0&&v.taxName.trim().length<=50&&
  money(v.taxPercentage)&&typeof v.isTaxInclusive==='boolean'&&typeof v.taxRegistrationNumber==='string'&&v.taxRegistrationNumber.trim().length<=100;
}
export function validShopTaxSettings(v:unknown):v is ShopTaxSettings{
 return record(v)&&v.name==='tax'&&Number.isInteger(v.revision)&&Number(v.revision)>=0&&Number(v.revision)<=2147483646&&validShopTaxConfigs(v.configs);
}
export function validShopTaxSave(v:unknown):v is {revision:number;configs:ShopTaxConfigs}{
 return record(v)&&Object.keys(v).length===2&&Object.keys(v).every(k=>['revision','configs'].includes(k))&&Number.isInteger(v.revision)&&Number(v.revision)>=0&&Number(v.revision)<=2147483646&&validShopTaxConfigs(v.configs)&&!(v.configs as ShopTaxConfigs).isTaxInclusive;
}
export function validPosTaxDefaults(v:unknown):v is {tax:ShopTaxConfigs}{
 return record(v)&&validShopTaxConfigs(v.tax);
}
