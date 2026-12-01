import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {platformTarget} from '../src/lib/server/platform-policy.ts';
import {validClinicalTriage,validClinicalDetail,validClinicalPage,validClinicalReport} from '../src/features/medicine-master/clinical-contract.ts';

const enabled={enabled:'true',writes:'true',base:'https://backend.example.test/api/v1/platform'};
const clinicalFields={uses:'Example label only',dosage:'',sideEffects:'',warnings:'',
  contraindications:'',drugInteractions:'',pregnancyAndLactation:'',storage:''};
const draft={id:'entry-1',genericName:'Example',genericKey:'EXAMPLE',setId:'12345678-1234-1234-1234-123456789abc',
  sourceSha256:'a'.repeat(64),reviewStatus:'PENDING',reviewNote:null,reviewedAt:null,
  revision:1,createdAt:'2026-12-01T00:00:00.000Z',updatedAt:'2026-12-01T00:00:00.000Z',
  payload:{label:{brand:'Reference brand'},provenance:{dailyMedVerified:true},clinical:clinicalFields}};
const pagination={page:1,pageSize:20,totalItems:1,totalPages:1,hasNextPage:false,hasPreviousPage:false};

test('Super Admin routes allow clinical review, with no tenant access paths',()=>{
  assert.ok(platformTarget(['medicine-master','clinical-drafts'],'GET',enabled));
  assert.ok(platformTarget(['medicine-master','clinical-drafts','export'],'GET',enabled));
  assert.ok(platformTarget(['medicine-master','clinical-drafts','entry-1'],'GET',enabled));
  assert.ok(platformTarget(['medicine-master','clinical-drafts','import'],'POST',enabled));
  assert.ok(platformTarget(['medicine-master','clinical-drafts','entry-1','decision'],'POST',enabled));
  assert.equal(platformTarget(['medicine-master','clinical-drafts','entry-1','approve'],'POST',enabled),null);
  assert.equal(platformTarget(['medicine-master','clinical-drafts','entry-1','publish'],'POST',enabled),null);
  assert.equal(platformTarget(['medicine-master','clinical-drafts','entry-1','decision'],'POST',{...enabled,writes:'false'}),null);
  assert.equal(platformTarget(['medicine-master','clinical-drafts','import'],'POST',{...enabled,writes:'false'}),null);
});

test('clinical validation prohibits approval and requires complete draft identity',()=>{
  assert.ok(validClinicalPage({data:[draft],pagination}));
  assert.ok(validClinicalDetail(draft));
  assert.equal(validClinicalDetail({...draft,payload:{...draft.payload,clinical:{...clinicalFields,uses:undefined}}}),false);
  assert.ok(validClinicalTriage({decision:'FLAGGED',revision:1,reason:'Check dose details'}));
  assert.ok(validClinicalTriage({decision:'PENDING',revision:2,reason:'Recheck original source'}));
  assert.equal(validClinicalTriage({decision:'APPROVED',revision:1,reason:'Looks fine'}),false);
  assert.equal(validClinicalTriage({decision:'REJECTED',revision:1,reason:'No'}),false);
  assert.ok(validClinicalReport({mode:'preview',processedGenerics:25,submitted:17,valid:17,duplicates:0,
    catalogMatched:12,catalogUnmatched:5,alreadyImported:0,newCandidates:17,inserted:0,shopPublished:0,
    sourceSha256:'0'.repeat(64)}));
});

test('clinical review UI keeps unapproved content separate from Shop and POS',()=>{
  const ui=readFileSync(new URL('../src/features/medicine-master/clinical-workspace.tsx',import.meta.url),'utf8');
  const admin=readFileSync(new URL('../src/features/platform/medicine-master-workspace.tsx',import.meta.url),'utf8');
  const proxy=readFileSync(new URL('../src/app/api/backend/platform/[[...path]]/route.ts',import.meta.url),'utf8');
  assert.match(admin,/<MedicineClinicalWorkspace canManage=/);
  assert.match(ui,/Clinical approval/);
  assert.match(ui,/not pharmacist approval/);
  assert.match(ui,/clinical-drafts\/export/);
  assert.match(proxy,/validClinicalTriage/);
  assert.doesNotMatch(ui,/medicineMasterAttach|purchaseOrder|stockQuantity/);
});
