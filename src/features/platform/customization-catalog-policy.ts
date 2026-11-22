/** Platform customization is a catalog of approved, immutable preset versions.
 * Shop preferences are deliberately not used as platform authority. */
export const customizationKinds = ['theme', 'pos', 'receipt', 'report'] as const;
export type CustomizationKind = typeof customizationKinds[number];
export const variants = {
  theme: ['pharmacy', 'ocean', 'violet', 'slate'],
  pos: ['cards', 'list'],
  receipt: ['standard', 'compact'],
  report: ['standard', 'dense'],
} as const;
export type CatalogStatus = 'DRAFT'|'PUBLISHED'|'RETIRED';
export type CatalogVersion = {
  id:string;
  key:string;
  kind:CustomizationKind;
  name:string;
  version:number;
  revision:number;
  status:CatalogStatus;
  variant:string;
  audience:{kind:'ALL'|'DEDICATED';tenantIds:string[]};
  createdAt:string;
  publishedAt:string|null;
};
export type CatalogRead = {versions:CatalogVersion[]};
export type ShopCatalogRead = {tenantId:string;revision:number;assigned:{theme:string|null;pos:string|null;receipt:string|null;report:string|null}};
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).sort().join(',')===keys.sort().join(',');
const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(v);
const iso=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&/^\d{4}-\d\d-\d\dT/.test(v);
const reason=(v:unknown)=>typeof v==='string'&&v.trim().length>=5&&v.length<=1000;
const kind=(v:unknown):v is CustomizationKind=>customizationKinds.includes(v as CustomizationKind);
const version=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>0;
const audience=(v:unknown):v is CatalogVersion['audience']=>record(v)&&exact(v,['kind','tenantIds'])&&
  (v.kind==='ALL'||v.kind==='DEDICATED')&&Array.isArray(v.tenantIds)&&v.tenantIds.length<=100&&
  new Set(v.tenantIds).size===v.tenantIds.length&&v.tenantIds.every(id)&&
  (v.kind==='ALL'?v.tenantIds.length===0:v.tenantIds.length>0);
const variant=(k:CustomizationKind,v:unknown)=>typeof v==='string'&&(variants[k] as readonly string[]).includes(v);
export function validCatalogVersion(v:unknown):v is CatalogVersion{
  if(!record(v)||!exact(v,['id','key','kind','name','version','revision','status','variant','audience','createdAt','publishedAt']))return false;
  return id(v.id)&&typeof v.key==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.key)&&v.key.length<=80&&kind(v.kind)&&
    typeof v.name==='string'&&v.name.trim().length>0&&v.name.length<=100&&version(v.version)&&version(v.revision)&&
    ['DRAFT','PUBLISHED','RETIRED'].includes(String(v.status))&&variant(v.kind,v.variant)&&audience(v.audience)&&
    iso(v.createdAt)&&(v.publishedAt===null&&v.status==='DRAFT'||iso(v.publishedAt)&&v.status!=='DRAFT');
}
export function validCatalogRead(v:unknown):v is CatalogRead{return record(v)&&exact(v,['versions'])&&Array.isArray(v.versions)&&v.versions.length<=200&&v.versions.every(validCatalogVersion)&&new Set(v.versions.map((x:CatalogVersion)=>x.id)).size===v.versions.length;}
export function validShopCatalogRead(v:unknown,tenantId:string):v is ShopCatalogRead{
  if(!record(v)||!exact(v,['tenantId','revision','assigned'])||v.tenantId!==tenantId||!Number.isSafeInteger(v.revision)||Number(v.revision)<0||!record(v.assigned)||!exact(v.assigned,[...customizationKinds]))return false;
  const assigned=v.assigned as Record<string,unknown>;
  return customizationKinds.every(k=>assigned[k]===null||id(assigned[k]));
}
export function validCatalogCommand(path:string[],method:string,value:unknown):boolean{
  if(!record(value))return false;
  if(path.length===1&&path[0]==='customization-catalog'&&method==='POST'){
    if(!exact(value,['key','kind','name','variant','audience','reason'])||!kind(value.kind))return false;
    return typeof value.key==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.key)&&value.key.length<=80&&
      typeof value.name==='string'&&value.name.trim().length>0&&value.name.length<=100&&variant(value.kind,value.variant)&&audience(value.audience)&&reason(value.reason);
  }
  if(path.length===3&&path[0]==='customization-catalog'&&path[2]==='status'&&method==='POST')return id(path[1])&&exact(value,['revision','status','reason'])&&version(value.revision)&&['PUBLISHED','RETIRED'].includes(String(value.status))&&reason(value.reason);
  if(path.length===3&&path[0]==='shops'&&path[2]==='customization-catalog'&&method==='POST'){
    if(!id(path[1])||!exact(value,['revision','assigned','reason'])||!Number.isSafeInteger(value.revision)||Number(value.revision)<0||!reason(value.reason)||!record(value.assigned)||!exact(value.assigned,[...customizationKinds]))return false;
    return customizationKinds.every(k=>id((value.assigned as Record<string,unknown>)[k]));
  }
  return false;
}
