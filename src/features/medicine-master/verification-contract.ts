export type RegistryState='CONFIRMED'|'NEEDS_REVIEW'|'UNAVAILABLE';
export type PriceStatus='PENDING'|'ACCEPTED'|'REJECTED'|'HISTORICAL_ACCEPTED';
export type VerificationRecord={
  id:string;brandName:string;genericName:string|null;manufacturer:string;sourceDar:string;
  strength:string|null;dosageForm:string|null;usageScope:string;
  candidateCode:string|null;registryState:RegistryState|null;registryDisplay:string|null;checkedAt:string|null;
  priceEvidenceId:string|null;priceAmountBdt:string|null;priceBasis:'UNIT'|'PACK'|'UNKNOWN'|null;
  packDescription:string|null;priceSourceType:string|null;priceStatus:PriceStatus|null;priceEffectiveDate:string|null;priceObservedDate?:string|null;
};
export type VerificationPage={data:VerificationRecord[];pagination:{page:number;pageSize:number;
  totalItems:number;totalPages:number;hasNextPage:boolean;hasPreviousPage:boolean}};
export type PriceEvidence={id:string;masterRecordId:string;amountBdt:string;priceBasis:'UNIT'|'PACK'|'UNKNOWN';
  packDescription:string;sourceType:string;sourceReference:string;effectiveDate:string|null;observedDate?:string|null;
  reviewStatus:PriceStatus;reviewNote:string|null;reviewedAt:string|null;revision:number;createdAt:string;historicalRightsReference?:string|null};
export type PriceEvidencePage={data:PriceEvidence[]};
export type PriceDraft={amountBdt:string;priceBasis:'UNIT'|'PACK'|'UNKNOWN';packDescription:string;
  sourceType:'DGDA_MRP_CERTIFICATE'|'MANUFACTURER_LABEL'|'MANUFACTURER_PRICE_LIST'|'DGDA_PRICE_OBSERVATION';
  sourceReference:string;effectiveDate:string|null;observedDate?:string|null;reason:string};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validVerificationPage(v:unknown):v is VerificationPage{
  return obj(v)&&Array.isArray(v.data)&&v.data.every((r:unknown)=>obj(r)&&typeof r.id==='string'&&
    typeof r.brandName==='string'&&typeof r.manufacturer==='string'&&typeof r.sourceDar==='string'&&
    (r.registryState===null||['CONFIRMED','NEEDS_REVIEW','UNAVAILABLE'].includes(String(r.registryState)))&&
    (r.priceStatus===null||['PENDING','ACCEPTED','REJECTED','HISTORICAL_ACCEPTED'].includes(String(r.priceStatus))))&&
    obj(v.pagination)&&Number.isInteger(v.pagination.totalItems)&&Number.isInteger(v.pagination.totalPages)&&
    typeof v.pagination.hasNextPage==='boolean';
}
export function validPriceEvidencePage(v:unknown):v is PriceEvidencePage{
  return obj(v)&&Array.isArray(v.data)&&v.data.every((r:unknown)=>obj(r)&&typeof r.id==='string'&&
    typeof r.amountBdt==='string'&&typeof r.sourceReference==='string'&&
    ['PENDING','ACCEPTED','REJECTED','HISTORICAL_ACCEPTED'].includes(String(r.reviewStatus))&&Number.isInteger(r.revision));
}
export function validPriceDraft(v:unknown):v is PriceDraft{
  if(!obj(v)||Object.keys(v).some(k=>!['amountBdt','priceBasis','packDescription','sourceType','sourceReference','effectiveDate','observedDate','reason'].includes(k)))return false;
  const observation=v.sourceType==='DGDA_PRICE_OBSERVATION';
  const date=observation?v.observedDate:v.effectiveDate;
  const otherDate=observation?v.effectiveDate:v.observedDate;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||otherDate!=null)return false;
  const parsed=new Date(date+'T00:00:00Z');
  if(!Number.isFinite(parsed.valueOf())||parsed.toISOString().slice(0,10)!==date||date>new Date(Date.now()+21600000).toISOString().slice(0,10))return false;
  return typeof v.amountBdt==='string'&&/^\d{1,7}(?:\.\d{1,2})?$/.test(v.amountBdt)&&Number(v.amountBdt)>0&&
    (['UNIT','PACK'].includes(String(v.priceBasis))||(observation&&v.priceBasis==='UNKNOWN'))&&typeof v.packDescription==='string'&&
    v.packDescription===v.packDescription.trim()&&v.packDescription.length>=2&&v.packDescription.length<=120&&
    ['DGDA_MRP_CERTIFICATE','MANUFACTURER_LABEL','MANUFACTURER_PRICE_LIST','DGDA_PRICE_OBSERVATION'].includes(String(v.sourceType))&&
    typeof v.sourceReference==='string'&&v.sourceReference===v.sourceReference.trim()&&
    v.sourceReference.length>=8&&v.sourceReference.length<=1000&&
    typeof v.reason==='string'&&v.reason===v.reason.trim()&&v.reason.length>=5&&v.reason.length<=1000;
}
export function validPriceDecision(v:unknown):v is {decision:'ACCEPTED'|'REJECTED'|'HISTORICAL_ACCEPTED';revision:number;reason:string;rightsReference?:string}{
  return obj(v)&&Object.keys(v).every(k=>['decision','revision','reason','rightsReference'].includes(k))&&
    (v.decision==='HISTORICAL_ACCEPTED'?Object.keys(v).length===4&&typeof v.rightsReference==='string'&&v.rightsReference===v.rightsReference.trim()&&v.rightsReference.length>=8&&v.rightsReference.length<=1000:Object.keys(v).length===3&&['ACCEPTED','REJECTED'].includes(String(v.decision)))&&
    Number.isInteger(v.revision)&&Number(v.revision)>0&&typeof v.reason==='string'&&
    v.reason===v.reason.trim()&&v.reason.length>=5&&v.reason.length<=1000;
}

export type BulkPriceRow=PriceDraft&{masterRecordId:string};
export type BulkPriceRequest={mode:'preview'|'import';rows:BulkPriceRow[]};
export type BulkPriceResult={mode:'preview'|'import';total:number;inserted:number;ready:number;duplicates:number;invalid:number;shopPriceChanged:false;rows:{row:number;masterRecordId:string;medicine:{id:string;brandName:string;manufacturer:string;strength:string|null;dosageForm:string|null}|null;amountBdt:string;priceBasis:'UNIT'|'PACK'|'UNKNOWN';packDescription:string;state:'INVALID'|'DUPLICATE'|'READY'|'IMPORTED';message:string}[]};
export function validBulkPriceRequest(v:unknown):v is BulkPriceRequest{
  return obj(v)&&Object.keys(v).length===2&&['preview','import'].includes(String(v.mode))&&Array.isArray(v.rows)&&v.rows.length>=1&&v.rows.length<=200&&v.rows.every((row:unknown)=>{
    if(!obj(row)||typeof row.masterRecordId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(row.masterRecordId))return false;
    const {masterRecordId,...price}=row;return !!masterRecordId&&validPriceDraft(price);
  });
}
export function validBulkPriceResult(v:unknown):v is BulkPriceResult{
  return obj(v)&&v.shopPriceChanged===false&&['preview','import'].includes(String(v.mode))&&
    ['total','inserted','ready','duplicates','invalid'].every(k=>Number.isInteger(v[k])&&Number(v[k])>=0)&&Array.isArray(v.rows)&&v.rows.length===v.total&&
    v.rows.every((r:unknown)=>obj(r)&&Number.isInteger(r.row)&&typeof r.masterRecordId==='string'&&typeof r.message==='string'&&typeof r.amountBdt==='string'&&typeof r.packDescription==='string'&&['UNIT','PACK','UNKNOWN'].includes(String(r.priceBasis))&&['INVALID','DUPLICATE','READY','IMPORTED'].includes(String(r.state))&&(r.medicine===null||obj(r.medicine)&&typeof r.medicine.brandName==='string'&&typeof r.medicine.manufacturer==='string'));
}
