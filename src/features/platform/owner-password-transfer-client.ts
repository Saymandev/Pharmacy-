import {PlatformError} from './platform-client.ts';
import {validOwnerChangeId} from './owner-change-consent-policy.ts';
import {validOwnerTransferReceipt,type OwnerTransferReceipt} from './platform-policy.ts';
/** No optimistic execution: only a server-verified receipt counts as success. */
export async function executePasswordOwnerTransfer(target:string,requestId:string,candidate:string,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<OwnerTransferReceipt>{
 if(!validOwnerChangeId(target)||!validOwnerChangeId(requestId)||!validOwnerChangeId(candidate))throw new PlatformError('Invalid owner change.',400);
 if(signal.aborted)throw new PlatformError('Session changed.',409);
 const r=await fetcher(`/api/backend/platform/shops/${encodeURIComponent(target)}/owner-change-requests/${encodeURIComponent(requestId)}/execute`,{method:'POST',body:JSON.stringify({confirm:true}),headers:{'Content-Type':'application/json',Accept:'application/json','Idempotency-Key':crypto.randomUUID()},credentials:'same-origin',cache:'no-store',signal});
 const result=await r.json();if(signal.aborted)throw new PlatformError('Session changed.',409);
 if(!r.ok||result?.success!==true||!validOwnerTransferReceipt(result.data,target,requestId,candidate))throw new PlatformError(typeof result?.message==='string'?result.message:'Owner transfer receipt could not be verified.',r.ok?502:r.status);
 return result.data;
}
