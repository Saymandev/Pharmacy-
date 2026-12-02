import type {VerificationRecord} from './verification-contract';
export const MAX_REGISTRY_BATCH=5;
type BatchRecord=Pick<VerificationRecord,'id'|'brandName'|'usageScope'|'candidateCode'|'registryState'>;
export type RegistryBatchResult={id:string;brandName:string;state:'CONFIRMED'|'NEEDS_REVIEW'|'UNAVAILABLE'|'ERROR';message?:string};
export function registryBatchCandidates<T extends BatchRecord>(records:T[]):T[]{
  return records.filter(r=>r.usageScope==='human'&&!!r.candidateCode&&(r.registryState===null||r.registryState==='UNAVAILABLE')).slice(0,MAX_REGISTRY_BATCH);
}
export async function runRegistryBatch<T extends BatchRecord>(records:T[],check:(record:T)=>Promise<{registryState:string}>,pause:()=>Promise<void>,onResult:(result:RegistryBatchResult)=>void){
  const results:RegistryBatchResult[]=[];
  for(const record of registryBatchCandidates(records)){
    let result:RegistryBatchResult;
    try{
      const response=await check(record);
      const state=response.registryState;
      if(state!=='CONFIRMED'&&state!=='NEEDS_REVIEW'&&state!=='UNAVAILABLE')throw new Error('Unexpected registry response.');
      result={id:record.id,brandName:record.brandName,state};
    }catch(error){
      result={id:record.id,brandName:record.brandName,state:'ERROR',message:error instanceof Error?error.message:'Lookup failed.'};
    }
    results.push(result);onResult(result);
    // Stop on source unavailability or request failure instead of repeatedly hitting an inaccessible service.
    if(result.state==='UNAVAILABLE'||result.state==='ERROR')break;
    if(results.length<MAX_REGISTRY_BATCH)await pause();
  }
  return results;
}
