import type {OwnerConsentAction} from './owner-change-consent-policy.ts';
import {validOwnerChangeId} from './owner-change-consent-policy.ts';
import {PlatformError} from './platform-client.ts';

export function createOwnerChangeConsentClient(signal:AbortSignal,fetcher:typeof fetch=fetch){const controller=new AbortController();let disposed=false;
 async function request(id:string,body?:OwnerConsentAction){if(!validOwnerChangeId(id))throw new PlatformError('Invalid request ID.',400);if(disposed||signal.aborted)throw new PlatformError('Session changed.',409);
  const r=await fetcher(`/api/backend/owner-change-consents/${encodeURIComponent(id)}${body?'/decision':''}`,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([controller.signal,signal])});const v=await r.json();if(disposed||signal.aborted)throw new PlatformError('Session changed.',409);if(!r.ok||v?.success!==true||!('data'in v))throw new PlatformError(typeof v?.message==='string'?v.message:'Consent response unavailable.',r.ok?502:r.status);return v.data as unknown;
 }
 return {preview:(id:string)=>request(id),decide:(id:string,body:OwnerConsentAction)=>request(id,body),dispose(){disposed=true;controller.abort();}};
}
