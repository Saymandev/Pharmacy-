export type MasterAccessStatus = 'NOT_REQUESTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED';
export type MasterReviewStatus = 'PENDING' | 'APPROVED';

export type MasterAccess = {
  status: MasterAccessStatus;
  allowed: boolean;
  requestId: string | null;
  requestedAt: string | null;
  reviewedAt: string | null;
};

export type MasterRecord = {
  id: string;
  sourceDar: string;
  medicineSystem: string;
  brandName: string;
  genericName: string | null;
  manufacturer: string;
  strength: string | null;
  dosageForm: string | null;
  rightsStatus: 'PENDING' | 'GRANTED';
  clinicalReviewStatus: MasterReviewStatus;
  publicationStatus: 'INTERNAL' | 'PUBLISHED';
  approvedPackSizes: string[];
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
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean };
};
export type MasterAttachResult = { medicineId: string; medicineName: string; created: boolean; sourceDar: string };

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const dateOrNull = (v: unknown) => v === null || typeof v === 'string';
export function validMasterAccess(value: unknown): value is MasterAccess {
  return object(value) && ['NOT_REQUESTED', 'PENDING', 'APPROVED', 'REJECTED', 'REVOKED'].includes(String(value.status))
    && typeof value.allowed === 'boolean' && (!value.allowed || value.status === 'APPROVED')
    && dateOrNull(value.requestId) && dateOrNull(value.requestedAt) && dateOrNull(value.reviewedAt);
}
export function validMasterRecord(value: unknown): value is MasterRecord {
  return object(value) && typeof value.id === 'string' && !!value.id
    && typeof value.brandName === 'string' && typeof value.sourceDar === 'string'
    && typeof value.medicineSystem === 'string' && typeof value.manufacturer === 'string'
    && (typeof value.genericName === 'string' || value.genericName === null)
    && (typeof value.strength === 'string' || value.strength === null)
    && (typeof value.dosageForm === 'string' || value.dosageForm === null)
    && ['PENDING', 'GRANTED'].includes(String(value.rightsStatus))
    && ['PENDING', 'APPROVED'].includes(String(value.clinicalReviewStatus))
    && ['INTERNAL', 'PUBLISHED'].includes(String(value.publicationStatus))
    && Array.isArray(value.approvedPackSizes) && value.approvedPackSizes.every(v => typeof v === 'string')
    && (value.reviewedClinical === null || object(value.reviewedClinical));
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
