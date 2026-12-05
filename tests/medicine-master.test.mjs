import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validIngredientReference,validManufacturerReference,canShowReviewedClinical,masterCatalogQuery,masterFilterDefaults,validMasterFilters,validMasterAccess,validMasterAccessRequestInput,validMasterAttachInput,validMasterAttachResult,validMasterDecision,validMasterPage,validMasterRecord,validMasterRequest} from '../src/features/medicine-master/contract.ts';
import {createWorkspaceClient} from '../src/features/shops/workspace-client.ts';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {tenantWorkspaceTarget} from '../src/lib/server/tenant-workspace-policy.ts';

const base={id:'BD-DGDA-example',sourceDar:'100-0001-001',medicineSystem:'allopathic',usageScope:'human',brandName:'Example',genericName:'Example compound',manufacturer:'Example Co',strength:'10 mg',dosageForm:'Tablet',rightsStatus:'PENDING',clinicalReviewStatus:'PENDING',publicationStatus:'INTERNAL',approvedPackSizes:[],reviewedClinical:null};
const pagination={page:1,pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false};

test('shop Medicine Reference View opens the shared details modal instead of expanding inside the table',()=>{
  const shop=readFileSync(new URL('../src/features/shops/medicine-master-access.tsx',import.meta.url),'utf8');
  const dialog=readFileSync(new URL('../src/features/medicine-master/master-record-dialog.tsx',import.meta.url),'utf8');
  assert.match(shop,/onClick=\{\(\)=>setSelected\(row\)\}/);
  assert.match(shop,/aria-haspopup="dialog"/);
  assert.match(shop,/<MasterRecordDialog record=\{selected\} onClose=/);
  assert.doesNotMatch(shop,/setExpanded|expanded===row\.id/);
  assert.match(dialog,/dialog\.showModal\(\)/);
  assert.match(dialog,/canShowReviewedClinical\(record\)/);
});

test('unlicensed or unreviewed medicine data is never displayed as approved clinical information',()=>{
  assert.ok(validMasterRecord(base));
  assert.equal(canShowReviewedClinical(base),false);
  assert.equal(canShowReviewedClinical({...base,publicationStatus:'PUBLISHED',reviewedClinical:{dosage:'Example'}}),false);
  assert.equal(canShowReviewedClinical({...base,publicationStatus:'PUBLISHED',rightsStatus:'GRANTED',clinicalReviewStatus:'APPROVED',reviewedClinical:{dosage:'Example'}}),true);
  assert.equal(validMasterPage({data:[base],pagination},validMasterRecord),true);
  assert.equal(validMasterPage({data:[{...base,rightsStatus:'FAKE'}],pagination},validMasterRecord),false);
  assert.equal(validMasterRecord({...base,usageScope:'unverified'}),false);
});
test('alphabet, full-text, field filters and sorting serialize safely for all three catalog UIs',async()=>{
  const filters={...masterFilterDefaults,letter:'A',letterField:'generic',name:'Amox',generic:'Amoxicillin',manufacturer:'ACI',
    strength:'500 mg',dosageForm:'Capsule',packSize:'10 capsules',clinical:'warnings',
    dar:'394-0001',medicineSystem:'allopathic',usageScope:'human',
    rightsStatus:'GRANTED',clinicalReviewStatus:'APPROVED',publicationStatus:'PUBLISHED',
    packs:'reviewed',sortBy:'manufacturer',sortOrder:'desc'};
  assert.equal(validMasterFilters(filters),true);
  const shop=new URLSearchParams(masterCatalogQuery(2,filters));
  assert.equal(shop.get('letter'),'A');
  assert.equal(shop.get('letterField'),'generic');
  assert.equal(shop.get('generic'),'Amoxicillin');
  assert.equal(shop.get('manufacturer'),'ACI');
  assert.equal(shop.get('usageScope'),'human');
  assert.equal(shop.get('packSize'),'10 capsules');
  assert.equal(shop.get('clinical'),'warnings');
  assert.equal(shop.get('sortOrder'),'desc');
  assert.equal(shop.get('rightsStatus'),null);
  const admin=new URLSearchParams(masterCatalogQuery(2,filters,true));
  assert.equal(admin.get('rightsStatus'),'GRANTED');
  assert.equal(admin.get('clinicalReviewStatus'),'APPROVED');
  assert.equal(admin.get('publicationStatus'),'PUBLISHED');
  assert.equal(admin.get('packs'),'reviewed');
  assert.equal(validMasterFilters({...filters,sortBy:'DROP TABLE'}),false);
  assert.equal(validMasterFilters({...filters,letter:'AA'}),false);
  assert.equal(validMasterFilters({...filters,letterField:'someSQL'}),false);
  assert.equal(validMasterFilters({...filters,usageScope:'veterinary'}),true);
  assert.throws(()=>masterCatalogQuery(1,{...filters,sortBy:'DELETE'}),/Invalid/);
  const calls=[];
  const client=createWorkspaceClient('shop-1',new AbortController().signal,async(url,init)=>{
    calls.push({url,init});return {ok:true,json:async()=>({success:true,data:{data:[],pagination}})};
  });
  await client.medicineMasterCatalog(2,filters);
  const q=new URL(calls[0].url,'https://example.test').searchParams;
  assert.equal(q.get('page'),'2');assert.equal(q.get('letter'),'A');assert.equal(q.get('generic'),'Amoxicillin');
  client.dispose();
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
  assert.equal(platformTarget(['medicine-master','import'],'POST',platform),'https://example.test/api/v1/platform/medicine-master/import');
  assert.equal(platformTarget(['medicine-master','import'],'POST',{...platform,writes:'false'}),null);
  assert.equal(platformTarget(['medicine-master','import'],'GET',platform),null);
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

test('unified medicine details expose only source-reviewed reference data, never staged clinical or shop POS prices',()=>{
  const verified={...base,registrationSnapshot:{state:'CONFIRMED',code:'100-0001-001--example',display:'Example',checkedAt:'2026-12-01T00:00:00Z',sourceSystem:'DGHS'},
    reviewedReferencePrices:[{evidenceId:'price-1',amountBdt:'12.00',priceBasis:'PACK',packDescription:'Strip of 10',sourceType:'MANUFACTURER_LABEL',effectiveDate:'2026-11-30',reviewedAt:'2026-12-01T00:00:00Z'}]};
  assert.equal(validMasterRecord(verified),true);
  assert.equal(validMasterRecord({...verified,registrationSnapshot:{...verified.registrationSnapshot,state:'UNAVAILABLE'}}),false);
  assert.equal(validMasterRecord({...verified,reviewedReferencePrices:[{...verified.reviewedReferencePrices[0],priceBasis:'WRONG'}]}),false);
  assert.equal(canShowReviewedClinical(verified),false);
  const modal=readFileSync(new URL('../src/features/medicine-master/master-record-dialog.tsx',import.meta.url),'utf8');
  const platform=readFileSync(new URL('../src/features/platform/medicine-master-workspace.tsx',import.meta.url),'utf8');
  const shop=readFileSync(new URL('../src/features/shops/medicine-master-access.tsx',import.meta.url),'utf8');
  assert.match(modal,/Pack size & reference price/);
  assert.match(modal,/DGDA \/ DGHS registration/);
  assert.match(modal,/References & sources/);
  assert.match(platform,/onOpenReview/);
  assert.match(shop,/Reference price/);
  assert.match(shop,/Historical amount · Unit\/pack unknown · Not MRP/);
  assert.doesNotMatch(modal,/Purchase cost.*=.*amountBdt/);
});


test('purchase lookup shows reviewed reference evidence without sending a price on attach',()=>{
  const picker=readFileSync(new URL('../src/features/shops/purchase-master-lookup.tsx',import.meta.url),'utf8');
  const modal=readFileSync(new URL('../src/features/medicine-master/master-record-dialog.tsx',import.meta.url),'utf8');
  assert.match(picker,/row\.reviewedReferencePrices\.map/);
  assert.match(picker,/price\.priceBasis/);
  assert.match(picker,/price\.effectiveDate/);
  assert.match(picker,/medicineMasterAttach\(row\.id,crypto\.randomUUID\(\)\)/);
  assert.match(modal,/No product-specific clinical reference available/);
  assert.doesNotMatch(modal,/Level 3 — Pharmacist Approval/);
  assert.match(modal,/canShowReviewedClinical\(record\)/);
});

test('historical amounts are separately validated and not accepted as verified unit/pack prices',()=>{
  const historical={evidenceId:'historical-1',amountBdt:'6.00',priceBasis:'UNKNOWN',sourceType:'DGDA_PRICE_OBSERVATION',observedDate:'2026-12-01',observationSource:'Reviewed source',reviewedAt:'2026-12-02T00:00:00Z'};
  assert.equal(validMasterRecord({...base,historicalReferencePrices:[historical]}),true);
  assert.equal(validMasterRecord({...base,historicalReferencePrices:[{...historical,priceBasis:'UNIT'}]}),false);
  assert.equal(validMasterRecord({...base,historicalReferencePrices:[{...historical,amountBdt:'0'}]}),false);
  assert.equal(validMasterRecord({...base,reviewedReferencePrices:[historical]}),false);
});

 test('Bengali synchronization is a specific write-gated tenant action',async()=>{
  const tenant={session:'true',workspace:'true',writes:'true',base:'https://example.test/api/v1/tenant'};
  const path=['pharmacy','medicine-master','sync-bangla'];
  assert.ok(tenantWorkspaceTarget('tenant-1',path,'POST',tenant));
  assert.equal(tenantWorkspaceTarget('tenant-1',path,'POST',{...tenant,writes:'false'}),null);
  assert.equal(tenantWorkspaceTarget('tenant-1',path,'GET',tenant),null);
  const calls=[];const client=createWorkspaceClient('tenant-1',new AbortController().signal,async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>({success:true,data:{updated:1,mayHaveMore:false}})};});
  await client.medicineMasterSyncBangla('save-key-1234567890abcd');
  assert.equal(calls[0].url,'/api/backend/tenant-workspace/tenant-1/pharmacy/medicine-master/sync-bangla');
  assert.deepEqual(JSON.parse(calls[0].init.body),{confirmed:true});client.dispose();
 });

test('manufacturer reference is independent of clinical approval and only permits exact safe product URLs',()=>{
 const ref={kind:'MANUFACTURER_REFERENCE',sourceName:'Square Pharmaceuticals PLC',url:'https://www.squarepharma.com.bd/product-details.php?pid=147',checkedDate:'2026-12-05',sections:[{key:'uses',en:'Fever and pain relief',bn:'জ্বর ও ব্যথা উপশম'}]};
 assert.equal(validManufacturerReference(ref),true);assert.equal(validMasterRecord({...base,manufacturerReference:ref}),true);assert.equal(canShowReviewedClinical({...base,manufacturerReference:ref}),false);
 for(const url of ['javascript:alert(1)','https://evil.test/product-details.php?pid=147','https://squarepharma.com.bd.evil.test/product-details.php?pid=147','https://www.squarepharma.com.bd/product-details.php?pid=147&next=evil','https://user@www.squarepharma.com.bd/product-details.php?pid=147'])assert.equal(validManufacturerReference({...ref,url}),false);
 const dialog=readFileSync(new URL('../src/features/medicine-master/master-record-dialog.tsx',import.meta.url),'utf8');assert.match(dialog,/section\[clinicalLanguage\]/);assert.match(dialog,/References & sources/);assert.match(dialog,/noopener noreferrer/);assert.doesNotMatch(dialog,/Level 2 — Clinical Source Verification/);
});

test('general ingredient links never count as clinical approval or a manufacturer match',()=>{
 const ref={kind:'INGREDIENT_REFERENCE',scope:'GENERAL_INGREDIENT_ONLY',sourceName:'MedlinePlus',genericName:base.genericName,checkedDate:'2026-12-05',url:'https://medlineplus.gov/druginfo/meds/a681004.html',summary:{en:'General information',bn:'সাধারণ তথ্য'}};
 assert.equal(validIngredientReference(ref),true);assert.equal(validMasterRecord({...base,ingredientReference:ref}),true);assert.equal(canShowReviewedClinical({...base,ingredientReference:ref}),false);
 assert.equal(validMasterRecord({...base,ingredientReference:{...ref,genericName:'Different ingredient'}}),false);
 assert.equal(validMasterRecord({...base,usageScope:'veterinary',ingredientReference:ref}),false);
 for(const url of ['javascript:alert(1)','https://medlineplus.gov.evil.test/druginfo/meds/a681004.html','https://medlineplus.gov/druginfo/meds/a681004.html?next=evil','https://medlineplus.gov/'])assert.equal(validIngredientReference({...ref,url}),false);
 const dialog=readFileSync(new URL('../src/features/medicine-master/master-record-dialog.tsx',import.meta.url),'utf8');assert.match(dialog,/General active-ingredient information/);assert.match(dialog,/not a verified local brand/);
});

test('free openFDA source link uses only exact DailyMed SPL set identifier',()=>{
 const url='https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=12345678-1234-1234-1234-123456789abc';
 const ref={kind:'INGREDIENT_REFERENCE',scope:'GENERAL_INGREDIENT_ONLY',sourceName:'openFDA / DailyMed',genericName:base.genericName,checkedDate:'2020-01-01',url,summary:{en:'Ingredient-level only',bn:'উপাদানের সাধারণ তথ্য'}};
 assert.equal(validIngredientReference(ref),true);
 assert.equal(validMasterRecord({...base,ingredientReference:ref}),true);
 assert.equal(canShowReviewedClinical({...base,ingredientReference:ref}),false);
 for(const bad of [url+'&next=evil',url+'#test',url.replace('dailymed.nlm.nih.gov','dailymed.nlm.nih.gov.evil.test'),url.replace('12345678-1234-1234-1234-123456789abc','invalid')])assert.equal(validIngredientReference({...ref,url:bad}),false);
});
