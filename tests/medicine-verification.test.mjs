import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const require=createRequire(import.meta.url);
const ts=require('typescript');
const read=relative=>readFileSync(resolve(process.cwd(),relative),'utf8');
const contract=read('src/features/medicine-master/verification-contract.ts');
const route=read('src/app/api/backend/platform/[[...path]]/route.ts');
const policy=read('src/lib/server/platform-policy.ts');
const workspace=read('src/features/medicine-master/verification-workspace.tsx');

function validators(){
  const js=ts.transpileModule(contract,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  new Function('module','exports',js)(module,module.exports);
  return module.exports;
}

test('price drafts need authentic reference, basis and review reason',()=>{
  const {validPriceDraft,validPriceDecision}=validators();
  const draft={amountBdt:'25.50',priceBasis:'PACK',packDescription:'Strip of 10',
    sourceType:'MANUFACTURER_LABEL',sourceReference:'Batch label at public source',
    effectiveDate:'2026-12-01',reason:'Source image inspected'};
  assert.equal(validPriceDraft(draft),true);
  assert.equal(validPriceDraft({...draft,amountBdt:'0'}),false);
  assert.equal(validPriceDraft({...draft,sourceReference:''}),false);
  assert.equal(validPriceDraft({...draft,priceBasis:'OTHER'}),false);
  assert.equal(validPriceDraft({...draft,extra:'no'}),false);
  assert.equal(validPriceDecision({decision:'ACCEPTED',revision:1,reason:'Source verified'}),true);
  assert.equal(validPriceDecision({decision:'ACCEPTED',revision:0,reason:'Source verified'}),false);
});

test('verification routes stay inside strict platform proxy',()=>{
  assert.match(policy,/medicineMasterRead/);
  assert.match(policy,/medicineMasterWrite/);
  assert.match(policy,/\['registry-check','prices'\]/);
  assert.match(route,/validPriceDraft\(value\)/);
  assert.match(route,/validPriceDecision\(value\)/);
  assert.match(workspace,/DGHS registry lookup/);
  assert.match(workspace,/No Shop MRP or POS price was changed/);
  assert.doesNotMatch(workspace,/fetch\(['"]https?:\/\//);
});


test('bulk price contract requires exact medicine identities and bounded evidence rows',()=>{
  const {validBulkPriceRequest}=validators();
  const row={masterRecordId:'DGDA-1',amountBdt:'25.50',priceBasis:'PACK',packDescription:'Strip of 10',sourceType:'MANUFACTURER_LABEL',sourceReference:'Manufacturer package evidence',effectiveDate:'2026-12-01',reason:'Source image inspected'};
  assert.equal(validBulkPriceRequest({mode:'preview',rows:[row]}),true);
  assert.equal(validBulkPriceRequest({mode:'import',rows:[{...row,masterRecordId:''}]}),false);
  assert.equal(validBulkPriceRequest({mode:'import',rows:[{...row,amountBdt:'0'}]}),false);
  assert.equal(validBulkPriceRequest({mode:'import',rows:Array(201).fill(row)}),false);
  assert.equal(validBulkPriceRequest({mode:'publish',rows:[row]}),false);
  assert.match(policy,/bulk-prices/);
  assert.match(route,/validBulkPriceRequest\(value\)/);
  assert.match(workspace,/BulkPriceImport/);
});
