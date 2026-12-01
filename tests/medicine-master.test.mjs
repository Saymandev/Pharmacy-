import test from 'node:test';
import assert from 'node:assert/strict';
import {canShowReviewedClinical,validMasterAccess,validMasterAccessRequestInput,validMasterAttachInput,validMasterAttachResult,validMasterDecision,validMasterPage,validMasterRecord,validMasterRequest} from '../src/features/medicine-master/contract.ts';
import {createWorkspaceClient} from '../src/features/shops/workspace-client.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {tenantWorkspaceTarget} from '../src/lib/server/tenant-workspace-policy.ts';

const base={id:'BD-DGDA-example',sourceDar:'100-0001-001',medicineSystem:'allopathic',brandName:'Example',genericName:'Example compound',manufacturer:'Example Co',strength:'10 mg',dosageForm:'Tablet',rightsStatus:'PENDING',clinicalReviewStatus:'PENDING',publicationStatus:'INTERNAL',approvedPackSizes:[],reviewedClinical:null};
const pagination={page:1,pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false};

test('unlicensed or unreviewed medicine data is never displayed as approved clinical information',()=>{
  assert.ok(validMasterRecord(base));
  assert.equal(canShowReviewedClinical(base),false);
  assert.equal(canShowReviewedClinical({...base,publicationStatus:'PUBLISHED',reviewedClinical:{dosage:'Example'}}),false);
  assert.equal(canShowReviewedClinical({...base,publicationStatus:'PUBLISHED',rightsStatus:'GRANTED',clinicalReviewStatus:'APPROVED',reviewedClinical:{dosage:'Example'}}),true);
  assert.equal(validMasterPage({data:[base],pagination},validMasterRecord),true);
  assert.equal(validMasterPage({data:[{...base,rightsStatus:'FAKE'}],pagination},validMasterRecord),false);
});
test('shop access status is server verified and never inferred from a local toggle',()=>{
  const record={status:'APPROVED',allowed:true,requestId:'access-a',requestedAt:'2026-12-01T00:00:00Z',reviewedAt:'2026-12-01T01:00:00Z'};
  assert.ok(validMasterAccess(record));
  assert.ok(validMasterAccess({...record,allowed:false}));
  assert.equal(validMasterAccess({...record,status:'PENDING',allowed:true}),false);
  assert.equal(validMasterAccess({...record,status:'NOT_REQUESTED',allowed:false,requestId:null,requestedAt:null,reviewedAt:null}),true);
  assert.ok(validMasterRequest({id:'r1',tenantId:'a',shopName:'A',status:'PENDING',reason:'Need reference data',requestedAt:'2026-12-01T00:00:00Z',reviewedAt:null,revision:1}));
});
test('shop request transport uses exact tenant proxy, idempotency key, and no caller-provided tenant header',async()=>{
  const calls=[];
  const fakeFetch=async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>({success:true,data:{status:'PENDING'}})};};
  const client=createWorkspaceClient('tenant-1',new AbortController().signal,fakeFetch);
  await client.medicineMasterRequest({reason:'Please activate the reference medicine library'},'save-key-1234567890abcd');
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/api/backend/tenant-workspace/tenant-1/pharmacy/medicine-master/access-requests');
  assert.equal(calls[0].init.method,'POST');
  assert.equal(calls[0].init.credentials,'same-origin');
  assert.equal(calls[0].init.headers['Idempotency-Key'],'save-key-1234567890abcd');
  assert.equal(calls[0].init.headers['X-Tenant-Id'],undefined);
  assert.throws(()=>client.medicineMasterRequest({reason:'x'},'short'),/reason/);
  client.dispose();
});
test('proxy allowlists expose only approved Medicine Master paths and validate command bodies',()=>{
  const platform={enabled:'true',writes:'true',base:'https://example.test/api/v1/platform'};
  const tenant={session:'true',workspace:'true',writes:'true',base:'https://example.test/api/v1/tenant'};
  assert.ok(platformTarget(['medicine-master','catalog'],'GET',platform));
  assert.ok(platformTarget(['medicine-master','access-requests'],'GET',platform));
  assert.ok(platformTarget(['medicine-master','access-requests','request-1','decision'],'POST',platform));
  assert.equal(platformTarget(['medicine-master','import'],'POST',platform),null);
  assert.equal(platformTarget(['medicine-master','access-requests','request-1','decision'],'POST',{...platform,writes:'false'}),null);
  assert.equal(platformTarget(['medicine-master','catalog'],'DELETE',platform),null);
  assert.ok(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','access'],'GET',tenant));
  assert.ok(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','catalog'],'GET',tenant));
  assert.ok(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','access-requests'],'POST',tenant));
  assert.equal(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','catalog'],'POST',tenant),null);
  assert.equal(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','access-requests'],'POST',{...tenant,writes:'false'}),null);
  assert.equal(validMasterAccessRequestInput({reason:'Need verified medicine reference access'}),true);
  assert.equal(validMasterAccessRequestInput({reason:'Need reference',tenantId:'another'}),false);
  assert.equal(validMasterDecision({decision:'APPROVED',revision:1,reason:'Verified request'}),true);
  assert.equal(validMasterDecision({decision:'APPROVED',revision:1,reason:'Verified request',skipChecks:true}),false);
});
test('purchase reference attachment requires explicit POST, valid master id, and a shop medicine UUID',async()=>{
  const tenant={session:'true',workspace:'true',writes:'true',base:'https://example.test/api/v1/tenant'};
  assert.ok(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','attach'],'POST',tenant));
  assert.equal(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','attach'],'GET',tenant),null);
  assert.equal(tenantWorkspaceTarget('shop-1',['pharmacy','medicine-master','attach'],'POST',{...tenant,writes:'false'}),null);
  assert.equal(validMasterAttachInput({masterId:'BD-DGDA-sample'}),true);
  assert.equal(validMasterAttachInput({masterId:'BD-DGDA-sample',tenantId:'other'}),false);
  assert.equal(validMasterAttachResult({medicineId:'e7361744-bb91-4f24-a8eb-6211c86b50d6',medicineName:'Example',created:true,sourceDar:'DAR-1'}),true);
  assert.equal(validMasterAttachResult({medicineId:'BD-DGDA-sample',medicineName:'Example',created:true,sourceDar:'DAR-1'}),false);
  const calls=[];
  const fakeFetch=async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>({success:true,data:{medicineId:'e7361744-bb91-4f24-a8eb-6211c86b50d6',medicineName:'Example',created:true,sourceDar:'DAR-1'}})};};
  const client=createWorkspaceClient('shop-1',new AbortController().signal,fakeFetch);
  await client.medicineMasterAttach('BD-DGDA-sample','save-key-1234567890abcd');
  assert.equal(calls[0].url,'/api/backend/tenant-workspace/shop-1/pharmacy/medicine-master/attach');
  assert.deepEqual(JSON.parse(calls[0].init.body),{masterId:'BD-DGDA-sample'});
  assert.equal(calls[0].init.headers['Idempotency-Key'],'save-key-1234567890abcd');
  assert.throws(()=>client.medicineMasterAttach('bad/id','save-key-1234567890abcd'),/Invalid approved/);
  client.dispose();
});
