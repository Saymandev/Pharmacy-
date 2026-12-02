export type ClinicalSourceCheck={state:'MATCHED'|'NEEDS_REVIEW'|'UNAVAILABLE';reason:string;checkedAt:string};
export type ClinicalReviewStatus='PENDING'|'FLAGGED'|'REJECTED';
export type ClinicalSections={
  uses:string;dosage:string;sideEffects:string;warnings:string;contraindications:string;
  drugInteractions:string;pregnancyAndLactation:string;storage:string;
};
export type ClinicalDraftSummary={
  id:string;genericName:string;genericKey:string;setId:string;sourceSha256:string;
  reviewStatus:ClinicalReviewStatus;reviewNote:string|null;reviewedAt:string|null;
  revision:number;createdAt:string;updatedAt:string;sourceCheck?:ClinicalSourceCheck|null;
  payload:{label:{brand?:string|null;manufacturer?:string|null;effectiveDate?:string|null;
    productType?:string|null};provenance:{dailyMedVerified?:boolean;fdaLabelUrl?:string;dailyMedSplUrl?:string}};
};
export type ClinicalDraftDetail=Omit<ClinicalDraftSummary,'payload'>&{
  payload:ClinicalDraftSummary['payload']&{clinical:ClinicalSections};
};
export type ClinicalImportReport={
  mode:string;processedGenerics:number;submitted:number;valid:number;duplicates:number;
  catalogMatched:number;catalogUnmatched:number;alreadyImported:number;
  newCandidates:number;sourceSha256:string;inserted:number;shopPublished:number;
};
export type ClinicalPage={
  data:ClinicalDraftSummary[];
  pagination:{page:number;pageSize:number;totalItems:number;totalPages:number;
    hasNextPage:boolean;hasPreviousPage:boolean};
};

const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const status=(v:unknown):v is ClinicalReviewStatus=>['PENDING','FLAGGED','REJECTED'].includes(String(v));
export function validClinicalSourceRequest(value:unknown):value is {revision:number}{
  return object(value)&&Object.keys(value).length===1&&Number.isInteger(value.revision)&&Number(value.revision)>0;
}
export function validClinicalSourceCheck(value:unknown):value is ClinicalSourceCheck{
  return object(value)&&['MATCHED','NEEDS_REVIEW','UNAVAILABLE'].includes(String(value.state))
    &&typeof value.reason==='string'&&typeof value.checkedAt==='string';
}
export function validClinicalTriage(value:unknown):value is {
  decision:ClinicalReviewStatus;revision:number;reason:string
}{
  return object(value)&&Object.keys(value).length===3&&status(value.decision)
    &&Number.isInteger(value.revision)&&Number(value.revision)>0
    &&typeof value.reason==='string'&&value.reason===value.reason.trim()
    &&value.reason.length>=5&&value.reason.length<=1000;
}
export function validClinicalSummary(value:unknown):value is ClinicalDraftSummary{
  return object(value)&&typeof value.id==='string'&&!!value.id
    &&typeof value.genericName==='string'&&typeof value.setId==='string'
    &&typeof value.sourceSha256==='string'&&status(value.reviewStatus)
    &&(value.sourceCheck==null||validClinicalSourceCheck(value.sourceCheck))
    &&(value.reviewNote===null||typeof value.reviewNote==='string')
    &&(value.reviewedAt===null||typeof value.reviewedAt==='string')
    &&Number.isInteger(value.revision)&&Number(value.revision)>0
    &&typeof value.createdAt==='string'&&object(value.payload)
    &&object(value.payload.label)&&object(value.payload.provenance);
}
export function validClinicalPage(value:unknown):value is ClinicalPage{
  return object(value)&&Array.isArray(value.data)&&value.data.every(validClinicalSummary)
    &&object(value.pagination)&&Number.isInteger(value.pagination.page)
    &&Number.isInteger(value.pagination.totalItems)&&Number.isInteger(value.pagination.totalPages)
    &&typeof value.pagination.hasNextPage==='boolean'
    &&typeof value.pagination.hasPreviousPage==='boolean';
}
export function validClinicalDetail(value:unknown):value is ClinicalDraftDetail{
  if(!validClinicalSummary(value))return false;
  const clinical=(value.payload as Record<string,unknown>).clinical;
  if(!object(clinical))return false;
  return ['uses','dosage','sideEffects','warnings','contraindications','drugInteractions',
    'pregnancyAndLactation','storage'].every(key=>typeof clinical[key]==='string');
}
export function validClinicalReport(value:unknown):value is ClinicalImportReport{
  return object(value)&&typeof value.mode==='string'&&
    ['processedGenerics','submitted','valid','duplicates','catalogMatched','catalogUnmatched',
      'alreadyImported','newCandidates','inserted','shopPublished'].every(key=>Number.isInteger(value[key])&&Number(value[key])>=0)
    &&typeof value.sourceSha256==='string'&&/^[a-f0-9]{64}$/.test(value.sourceSha256);
}
