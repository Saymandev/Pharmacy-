export type RegistryState='CONFIRMED'|'NEEDS_REVIEW'|'UNAVAILABLE';
export type PriceStatus='PENDING'|'ACCEPTED'|'REJECTED';
export type VerificationRecord={
  id:string;brandName:string;genericName:string|null;manufacturer:string;sourceDar:string;
  strength:string|null;dosageForm:string|null;usageScope:string;
  candidateCode:string|null;registryState:RegistryState|null;registryDisplay:string|null;checkedAt:string|null;
  priceEvidenceId:string|null;priceAmountBdt:string|null;priceBasis:'UNIT'|'PACK'|null;
  packDescription:string|null;priceSourceType:string|null;priceStatus:PriceStatus|null;priceEffectiveDate:string|null;
};
export type VerificationPage={data:VerificationRecord[];pagination:{page:number;pageSize:number;
  totalItems:number;totalPages:number;hasNextPage:boolean;hasPreviousPage:boolean}};
export type PriceEvidence={id:string;masterRecordId:string;amountBdt:string;priceBasis:'UNIT'|'PACK';
  packDescription:string;sourceType:string;sourceReference:string;effectiveDate:string;
  reviewStatus:PriceStatus;reviewNote:string|null;reviewedAt:string|null;revision:number;createdAt:string};
export type PriceEvidencePage={data:PriceEvidence[]};
export type PriceDraft={amountBdt:string;priceBasis:'UNIT'|'PACK';packDescription:string;
  sourceType:'DGDA_MRP_CERTIFICATE'|'MANUFACTURER_LABEL'|'MANUFACTURER_PRICE_LIST';
  sourceReference:string;effectiveDate:string;reason:string};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validVerificationPage(v:unknown):v is VerificationPage{
  return obj(v)&&Array.isArray(v.data)&&v.data.every((r:unknown)=>obj(r)&&typeof r.id==='string'&&
    typeof r.brandName==='string'&&typeof r.manufacturer==='string'&&typeof r.sourceDar==='string'&&
    (r.registryState===null||['CONFIRMED','NEEDS_REVIEW','UNAVAILABLE'].includes(String(r.registryState)))&&
    (r.priceStatus===null||['PENDING','ACCEPTED','REJECTED'].includes(String(r.priceStatus))))&&
    obj(v.pagination)&&Number.isInteger(v.pagination.totalItems)&&Number.isInteger(v.pagination.totalPages)&&
    typeof v.pagination.hasNextPage==='boolean';
}
export function validPriceEvidencePage(v:unknown):v is PriceEvidencePage{
  return obj(v)&&Array.isArray(v.data)&&v.data.every((r:unknown)=>obj(r)&&typeof r.id==='string'&&
    typeof r.amountBdt==='string'&&typeof r.sourceReference==='string'&&
    ['PENDING','ACCEPTED','REJECTED'].includes(String(r.reviewStatus))&&Number.isInteger(r.revision));
}
export function validPriceDraft(v:unknown):v is PriceDraft{
  if(!obj(v)||Object.keys(v).length!==7)return false;
  return typeof v.amountBdt==='string'&&/^\d{1,7}(?:\.\d{1,2})?$/.test(v.amountBdt)&&Number(v.amountBdt)>0&&
    ['UNIT','PACK'].includes(String(v.priceBasis))&&typeof v.packDescription==='string'&&
    v.packDescription===v.packDescription.trim()&&v.packDescription.length>=2&&v.packDescription.length<=120&&
    ['DGDA_MRP_CERTIFICATE','MANUFACTURER_LABEL','MANUFACTURER_PRICE_LIST'].includes(String(v.sourceType))&&
    typeof v.sourceReference==='string'&&v.sourceReference===v.sourceReference.trim()&&
    v.sourceReference.length>=8&&v.sourceReference.length<=1000&&
    typeof v.effectiveDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.effectiveDate)&&
    typeof v.reason==='string'&&v.reason===v.reason.trim()&&v.reason.length>=5&&v.reason.length<=1000;
}
export function validPriceDecision(v:unknown):v is {decision:'ACCEPTED'|'REJECTED';revision:number;reason:string}{
  return obj(v)&&Object.keys(v).length===3&&['ACCEPTED','REJECTED'].includes(String(v.decision))&&
    Number.isInteger(v.revision)&&Number(v.revision)>0&&typeof v.reason==='string'&&
    v.reason===v.reason.trim()&&v.reason.length>=5&&v.reason.length<=1000;
}
