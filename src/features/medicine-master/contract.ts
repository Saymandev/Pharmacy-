export type MasterAccessStatus = 'NOT_REQUESTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED';
export type MasterReviewStatus = 'PENDING' | 'APPROVED';

export type MasterAccess = {
  status: MasterAccessStatus;
  allowed: boolean;
  requestId: string | null;
  requestedAt: string | null;
  reviewedAt: string | null;
};

export type MasterReferencePrice = {
  evidenceId:string;amountBdt:string;priceBasis:'UNIT'|'PACK';packDescription:string;
  sourceType:string;effectiveDate:string|null;observedDate?:string|null;observationSource?:string|null;reviewedAt:string;
};
export type HistoricalReferencePrice = {
  evidenceId:string;amountBdt:string;priceBasis:'UNKNOWN';sourceType:'DGDA_PRICE_OBSERVATION';
  observedDate:string;observationSource:string;reviewedAt:string;
};
export type MasterRegistrationSnapshot = {
  state:'CONFIRMED';code:string;display:string|null;checkedAt:string;sourceSystem:string;
};

export type ManufacturerReference = {
  kind:'MANUFACTURER_REFERENCE';sourceName:string;url:string;checkedDate:string;
  sections:Array<{key:string;en:string;bn:string}>;packDescription?:string|null;
};
export function safeManufacturerUrl(value:unknown):value is string{
  if(typeof value!=='string')return false;
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['www.squarepharma.com.bd','squarepharma.com.bd','www.inceptapharma.com','inceptapharma.com'].includes(u.hostname)&&u.pathname==='/product-details.php'&&/^\?pid=\d+$/.test(u.search)&&!u.hash;}catch{return false;}
}
export type IngredientReference={
 kind:'INGREDIENT_REFERENCE';scope:'GENERAL_INGREDIENT_ONLY';sourceName:string;url:string;checkedDate:string;genericName:string;summary:{en:string;bn:string};
};
export function validIngredientReference(v:unknown):v is IngredientReference{
 if(!object(v)||v.kind!=='INGREDIENT_REFERENCE'||v.scope!=='GENERAL_INGREDIENT_ONLY'||typeof v.sourceName!=='string'||v.sourceName.length>200||typeof v.genericName!=='string'||v.genericName.length>200||typeof v.checkedDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.checkedDate)||!object(v.summary)||typeof v.summary.en!=='string'||typeof v.summary.bn!=='string'||v.summary.en.length>500||v.summary.bn.length>500||typeof v.url!=='string')return false;
 try{const u=new URL(v.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&((u.hostname==='medlineplus.gov'&&!u.search&&/^\/druginfo\/meds\/a\d{6}\.html$/.test(u.pathname))||(u.hostname==='dailymed.nlm.nih.gov'&&u.pathname==='/dailymed/drugInfo.cfm'&&/^\?setid=[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(u.search)));}catch{return false;}
}
export type MasterRecord = {
  ingredientReference?:IngredientReference|null;
  manufacturerReference?:ManufacturerReference|null;
  id: string;
  sourceDar: string;
  medicineSystem: string;
  usageScope:'human'|'veterinary'|'unknown'|'unspecified';
  brandName: string;
  genericName: string | null;
  manufacturer: string;
  strength: string | null;
  dosageForm: string | null;
  rightsStatus: 'PENDING' | 'GRANTED';
  clinicalReviewStatus: MasterReviewStatus;
  publicationStatus: 'INTERNAL' | 'PUBLISHED';
  approvedPackSizes: string[];
  localizedNames?: Partial<Record<'brandName'|'genericName'|'manufacturer'|'strength'|'dosageForm',string>> & {aliases?:string[]};
  registrationSnapshot?: MasterRegistrationSnapshot|null;
  reviewedReferencePrices?: MasterReferencePrice[];
  historicalReferencePrices?: HistoricalReferencePrice[];
  reviewedClinical: null | {
    uses?: string;
    dosage?: string;
    sideEffects?: string;
    warnings?: string;
    contraindications?: string;
  };
};

export type MasterAccessRequest = {
  id: string;
  tenantId: string;
  shopName: string;
  status: Exclude<MasterAccessStatus, 'NOT_REQUESTED'>;
  reason: string;
  requestedAt: string;
  reviewedAt: string | null;
  revision: number;
};

export type MasterPage<T> = {
  data: T[];
  approximateSearch?: boolean;
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean };
};
export type MasterFilters = {
  search:string;name:string;dar:string;letter:string;letterField:string;generic:string;manufacturer:string;strength:string;dosageForm:string;
  packSize:string;clinical:string;medicineSystem:string;usageScope:string;rightsStatus:string;clinicalReviewStatus:string;publicationStatus:string;
  packs:string;sortBy:string;sortOrder:string;
};
export const masterFilterDefaults:MasterFilters={
  search:'',name:'',dar:'',letter:'',letterField:'brand',generic:'',manufacturer:'',strength:'',dosageForm:'',
  packSize:'',clinical:'',medicineSystem:'',usageScope:'',rightsStatus:'',clinicalReviewStatus:'',publicationStatus:'',
  packs:'',sortBy:'brand',sortOrder:'asc',
};
const systems=['','allopathic','ayurvedic','herbal','homeopathic_biochemic','unani'];
const letters=['',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ','0-9'];
const sortFields=['brand','generic','manufacturer','strength','dosageForm','dar','medicineSystem','usageScope'];
export function validMasterFilters(value:unknown):value is MasterFilters {
  if(!object(value)||Object.keys(value).length!==Object.keys(masterFilterDefaults).length)return false;
  if(!(['search','name','dar','generic','manufacturer','strength','dosageForm','packSize','clinical']as const).every(k=>typeof value[k]==='string'
    &&value[k].length<=120))return false;
  return letters.includes(String(value.letter))&&['brand','generic','manufacturer'].includes(String(value.letterField))
    &&systems.includes(String(value.medicineSystem))
    &&['','human','veterinary','unknown','unspecified'].includes(String(value.usageScope))
    &&['','PENDING','GRANTED'].includes(String(value.rightsStatus))
    &&['','PENDING','APPROVED'].includes(String(value.clinicalReviewStatus))
    &&['','INTERNAL','PUBLISHED'].includes(String(value.publicationStatus))
    &&['','reviewed','pending'].includes(String(value.packs))
    &&sortFields.includes(String(value.sortBy))&&['asc','desc'].includes(String(value.sortOrder));
}
export function masterCatalogQuery(page:number,filters:MasterFilters,admin=false):string {
  if(!Number.isInteger(page)||page<1||page>1000000||!validMasterFilters(filters))throw new Error('Invalid Medicine Master filters.');
  const query=new URLSearchParams({page:String(page),limit:'20'});
  const allowed=['search','name','dar','letter','letterField','generic','manufacturer','strength','dosageForm','packSize','clinical',
    'medicineSystem','usageScope','sortBy','sortOrder',
    ...(admin?['rightsStatus','clinicalReviewStatus','publicationStatus','packs']:[])] as (keyof MasterFilters)[];
  for(const key of allowed){const value=filters[key].trim();if(value&&!(key==='sortBy'&&value==='brand')&&!(key==='sortOrder'&&value==='asc')&&!(key==='letterField'&&value==='brand'))query.set(key,value);}
  return query.toString();
}
export type MasterAttachResult = { medicineId: string; medicineName: string; created: boolean; sourceDar: string };

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const dateOrNull = (v: unknown) => v === null || typeof v === 'string';
export function validMasterAccess(value: unknown): value is MasterAccess {
  return object(value) && ['NOT_REQUESTED', 'PENDING', 'APPROVED', 'REJECTED', 'REVOKED'].includes(String(value.status))
    && typeof value.allowed === 'boolean' && (!value.allowed || value.status === 'APPROVED')
    && dateOrNull(value.requestId) && dateOrNull(value.requestedAt) && dateOrNull(value.reviewedAt);
}
export function validManufacturerReference(value:unknown):value is ManufacturerReference{
 return object(value)&&value.kind==='MANUFACTURER_REFERENCE'&&typeof value.sourceName==='string'&&value.sourceName.length<=200&&safeManufacturerUrl(value.url)&&typeof value.checkedDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.checkedDate)&&(value.packDescription===undefined||value.packDescription===null||typeof value.packDescription==='string'&&value.packDescription.length<=200)&&Array.isArray(value.sections)&&value.sections.length>=1&&value.sections.length<=10&&value.sections.every(v=>object(v)&&['uses','dosage','sideEffects','warnings','contraindications','interactions'].includes(String(v.key))&&typeof v.en==='string'&&v.en.length<=1000&&typeof v.bn==='string'&&v.bn.length<=1000);
}
export function validMasterRecord(value: unknown): value is MasterRecord {
  return object(value) && typeof value.id === 'string' && !!value.id
    && typeof value.brandName === 'string' && typeof value.sourceDar === 'string'
    && typeof value.medicineSystem === 'string'
    && ['human','veterinary','unknown','unspecified'].includes(String(value.usageScope))
    && typeof value.manufacturer === 'string'
    && (typeof value.genericName === 'string' || value.genericName === null)
    && (typeof value.strength === 'string' || value.strength === null)
    && (typeof value.dosageForm === 'string' || value.dosageForm === null)
    && ['PENDING', 'GRANTED'].includes(String(value.rightsStatus))
    && ['PENDING', 'APPROVED'].includes(String(value.clinicalReviewStatus))
    && ['INTERNAL', 'PUBLISHED'].includes(String(value.publicationStatus))
    && Array.isArray(value.approvedPackSizes) && value.approvedPackSizes.every(v => typeof v === 'string')
    && (value.localizedNames===undefined||object(value.localizedNames)&&Object.entries(value.localizedNames).every(([key,v])=>key==='aliases'?Array.isArray(v)&&v.every(a=>typeof a==='string'):['brandName','genericName','manufacturer','strength','dosageForm'].includes(key)&&typeof v==='string'))
    && (value.ingredientReference===undefined||value.ingredientReference===null||validIngredientReference(value.ingredientReference)&&typeof value.genericName==='string'&&value.ingredientReference.genericName===value.genericName&&value.usageScope==='human'&&value.medicineSystem==='allopathic')
    && (value.manufacturerReference===undefined||value.manufacturerReference===null||validManufacturerReference(value.manufacturerReference))
    && (value.reviewedClinical === null || object(value.reviewedClinical))
    && (value.registrationSnapshot===undefined||value.registrationSnapshot===null||
      object(value.registrationSnapshot)&&value.registrationSnapshot.state==='CONFIRMED'&&
      typeof value.registrationSnapshot.code==='string'&&
      (typeof value.registrationSnapshot.display==='string'||value.registrationSnapshot.display===null)&&
      typeof value.registrationSnapshot.checkedAt==='string'&&typeof value.registrationSnapshot.sourceSystem==='string')
    && (value.historicalReferencePrices===undefined||Array.isArray(value.historicalReferencePrices)&&
      value.historicalReferencePrices.every((p:unknown)=>object(p)&&typeof p.evidenceId==='string'&&
        typeof p.amountBdt==='string'&&/^\d{1,8}(?:\.\d{1,2})?$/.test(p.amountBdt)&&Number(p.amountBdt)>0&&
        p.priceBasis==='UNKNOWN'&&p.sourceType==='DGDA_PRICE_OBSERVATION'&&typeof p.observedDate==='string'&&
        typeof p.observationSource==='string'&&typeof p.reviewedAt==='string'))
    && (value.reviewedReferencePrices===undefined||Array.isArray(value.reviewedReferencePrices)&&
      value.reviewedReferencePrices.every((p:unknown)=>object(p)&&typeof p.evidenceId==='string'&&
        typeof p.amountBdt==='string'&&['UNIT','PACK'].includes(String(p.priceBasis))&&
        typeof p.packDescription==='string'&&typeof p.sourceType==='string'&&
        (p.sourceType==='DGDA_PRICE_OBSERVATION'?p.effectiveDate===null&&typeof p.observedDate==='string':typeof p.effectiveDate==='string'&&p.observedDate==null)&&
        (p.observationSource==null||typeof p.observationSource==='string')&&typeof p.reviewedAt==='string'));
}
export function validMasterRequest(value: unknown): value is MasterAccessRequest {
  return object(value) && typeof value.id === 'string' && typeof value.tenantId === 'string'
    && typeof value.shopName === 'string' && typeof value.reason === 'string'
    && ['PENDING', 'APPROVED', 'REJECTED', 'REVOKED'].includes(String(value.status))
    && typeof value.requestedAt === 'string' && dateOrNull(value.reviewedAt)
    && Number.isInteger(value.revision) && Number(value.revision) >= 1;
}
export function validMasterPage<T>(value: unknown, record: (value: unknown) => value is T): value is MasterPage<T> {
  return object(value) && Array.isArray(value.data) && value.data.every(record)
    && (value.approximateSearch===undefined||typeof value.approximateSearch==='boolean')
    && object(value.pagination) && Number.isInteger(value.pagination.page) && Number(value.pagination.page) >= 1
    && Number.isInteger(value.pagination.pageSize) && Number(value.pagination.pageSize) > 0
    && Number.isInteger(value.pagination.totalPages) && Number(value.pagination.totalPages) >= 0
    && Number.isInteger(value.pagination.totalItems) && Number(value.pagination.totalItems) >= 0
    && typeof value.pagination.hasNextPage === 'boolean' && typeof value.pagination.hasPreviousPage === 'boolean';
}
export function canShowReviewedClinical(record: MasterRecord): boolean {
  return record.publicationStatus === 'PUBLISHED' && record.rightsStatus === 'GRANTED'
    && record.clinicalReviewStatus === 'APPROVED' && record.reviewedClinical !== null;
}
export function validMasterDecision(value: unknown): value is {decision:'APPROVED'|'REJECTED'|'REVOKED';revision:number;reason:string} {
  return object(value) && Object.keys(value).length===3
    && ['APPROVED','REJECTED','REVOKED'].includes(String(value.decision))
    && Number.isInteger(value.revision) && Number(value.revision)>0
    && typeof value.reason==='string' && value.reason===value.reason.trim()
    && value.reason.length>=5 && value.reason.length<=1000;
}
export function validMasterAccessRequestInput(value:unknown):value is {reason:string} {
  return object(value) && Object.keys(value).length===1
    && typeof value.reason==='string' && value.reason===value.reason.trim()
    && value.reason.length>=10 && value.reason.length<=1000;
}
export function validMasterAttachInput(value:unknown):value is {masterId:string} {
  return object(value) && Object.keys(value).length===1
    && typeof value.masterId==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value.masterId);
}
export function validMasterAttachResult(value:unknown):value is MasterAttachResult {
  return object(value) && typeof value.medicineId==='string'
    && /^[0-9a-f-]{36}$/i.test(value.medicineId)
    && typeof value.medicineName==='string' && value.medicineName.length>0
    && typeof value.created==='boolean' && typeof value.sourceDar==='string';
}
