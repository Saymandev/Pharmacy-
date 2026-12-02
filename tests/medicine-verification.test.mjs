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


test('registry batch is bounded, excludes already reviewed and non-human entries, and stops on outage',async()=>{
  const source=read('src/features/medicine-master/registry-batch.ts');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  new Function('module','exports',js)(module,module.exports);
  const {registryBatchCandidates,runRegistryBatch}=module.exports;
  const make=i=>({id:String(i),brandName:'Test '+i,usageScope:'human',candidateCode:'123-001-001--test',registryState:null});
  const rows=[{...make(20),usageScope:'veterinary'},{...make(21),registryState:'CONFIRMED'},{...make(22),candidateCode:null},...Array.from({length:8},(_,i)=>make(i))];
  assert.equal(registryBatchCandidates(rows).length,5);
  assert.equal(registryBatchCandidates(rows)[0].id,'0');
  let calls=0,pauses=0;
  const results=await runRegistryBatch(rows,async()=>({registryState:++calls===2?'UNAVAILABLE':'CONFIRMED'}),async()=>{pauses++;},()=>{});
  assert.equal(calls,2);assert.equal(pauses,1);assert.equal(results[1].state,'UNAVAILABLE');
  assert.match(workspace,/Check up to 5 registry candidates/);
});


test('price comparison uses explicit identical unit count and integer paisa rounding',()=>{
  const source=read('src/features/medicine-master/price-basis-calculator.ts');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  new Function('module','exports',js)(module,module.exports);
  const {calculatePackComparison}=module.exports;
  assert.deepEqual(calculatePackComparison('6.25','UNIT','10'),{unit:'6.25',pack:'62.50',unitRounded:false});
  assert.deepEqual(calculatePackComparison('100','PACK','30'),{unit:'3.33',pack:'100.00',unitRounded:true});
  assert.deepEqual(calculatePackComparison('1.01','PACK','2'),{unit:'0.51',pack:'1.01',unitRounded:true});
  for(const count of ['','0','-1','1.5','10001','10 ml'])assert.equal(calculatePackComparison('12','PACK',count),null);
  assert.equal(calculatePackComparison('0','PACK','10'),null);
  assert.equal(calculatePackComparison('1.999','PACK','10'),null);
  assert.equal(calculatePackComparison('9999999','UNIT','10'),null);
  assert.match(workspace,/calculatePackComparison\(draft\.amountBdt,draft\.priceBasis,packQuantity\)/);
  assert.match(workspace,/original source amount and basis are saved/);
});


test('observations require an actual collection date and cannot include an effective date',()=>{
  const {validPriceDraft,validBulkPriceRequest}=validators();
  const row={amountBdt:'210.00',priceBasis:'UNIT',packDescription:'50 ml in Bottle',sourceType:'DGDA_PRICE_OBSERVATION',sourceReference:'BDPolicyLab source URL',effectiveDate:null,observedDate:'2026-10-09',reason:'Exact medicine identity match; pending review'};
  assert.equal(validPriceDraft(row),true);
  assert.equal(validPriceDraft({...row,effectiveDate:'2026-10-09'}),false);
  assert.equal(validPriceDraft({...row,observedDate:null}),false);
  assert.equal(validPriceDraft({...row,observedDate:'2026-02-30'}),false);
  assert.equal(validPriceDraft({...row,sourceType:'MANUFACTURER_LABEL'}),false);
  assert.equal(validBulkPriceRequest({mode:'preview',rows:[{...row,masterRecordId:'BD-DGDA-a'}]}),true);
  assert.match(read('src/features/medicine-master/bulk-price-file.ts'),/legacyColumns/);
  assert.match(workspace,/Observed date/);
});


test('bulk evidence preview accepts realistic 200-row payloads without relaxing other platform commands',async()=>{
  const source=read('src/lib/server/platform-command-body.ts');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function('module','exports',js)(mod,mod.exports);
  const {platformCommandByteLimit,readBoundedCommand}=mod.exports;
  const path=['medicine-master','verification','bulk-prices'];
  const limit=platformCommandByteLimit(path);
  const rows=Array.from({length:200},(_,i)=>({masterRecordId:'BD-DGDA-'+i,amountBdt:'25.50',priceBasis:'PACK',packDescription:'Strip of 10',sourceType:'DGDA_PRICE_OBSERVATION',sourceReference:'Source observation '+ 'x'.repeat(400),effectiveDate:null,observedDate:'2026-12-01',reason:'Cross-source evidence pending review '+ 'y'.repeat(300)}));
  const request={mode:'preview',rows};
  assert.equal(validators().validBulkPriceRequest(request),true);
  const body=JSON.stringify(request);
  assert.ok(Buffer.byteLength(body)>8192);
  assert.equal(limit,1048576);
  assert.equal(await readBoundedCommand(new Request('https://example.test',{method:'POST',body}),limit),body);
  assert.equal(await readBoundedCommand(new Request('https://example.test',{method:'POST',body:'x'.repeat(limit+1)}),limit),null);
  assert.equal(platformCommandByteLimit(['shops']),8192);
  assert.equal(platformCommandByteLimit(['medicine-master','verification','bulk-prices','extra']),8192);
  assert.equal(platformCommandByteLimit(['operations','shops','announcements']),32768);
  assert.equal(await readBoundedCommand(new Request('https://example.test',{method:'POST',body}),8192),null);
  assert.match(route,/readBoundedCommand\(request,limit\)/);
  assert.match(route,/status:413/);
  assert.match(route,/Invalid price evidence CSV/);
});


test('one full medicine dataset file can stage only matched evidence in bounded batches',()=>{
  const source=read('src/features/medicine-master/bulk-price-file.ts');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function('module','exports','require',js)(mod,mod.exports,name=>{assert.equal(name,'./verification-contract');return validators();});
  const {parsePriceFile,PRICE_BATCH_SIZE,MAX_PRICE_FILE_ROWS,MAX_PRICE_FILE_BYTES,emptyBulkResult,mergeBatchReport}=mod.exports;
  const quote=v=>'"'+String(v).replace(/"/g,'""')+'"';
  const csv=rows=>rows.map(row=>row.map(quote).join(',')).join('\r\n');
  const evidence={amountBdt:'25.50',priceBasis:'PACK',packDescription:'Strip of 10',sourceType:'DGDA_PRICE_OBSERVATION',sourceReference:'Historical dataset observation',observedDate:'2026-12-01',reason:'Matched evidence pending review'};
  const header=['brand name','masterRecordId','matchingStatus','importStatus','crossSourcePendingPricesJSON'];
  const data=Array.from({length:21714},(_,i)=>i<2296?['Medicine '+i,'BD-DGDA-'+i,'EXACT_UNIQUE','PENDING_EVIDENCE_CANDIDATES',JSON.stringify([evidence])]:['Medicine '+i,'','UNMATCHED','MASTER_MATCH_REQUIRED','[]']);
  const result=parsePriceFile(csv([header,...data]));
  assert.equal(result.sourceRows,21714);
  assert.equal(result.skipped,19418);
  assert.equal(result.rows.length,2296);
  assert.equal(result.rows[0].effectiveDate,null);
  assert.equal(result.rows[0].observedDate,evidence.observedDate);
  assert.ok(MAX_PRICE_FILE_ROWS>=21714&&MAX_PRICE_FILE_BYTES>=15114620);
  assert.ok(PRICE_BATCH_SIZE<=200);
  const validatorsResult=validators();
  for(let i=0;i<result.rows.length;i+=PRICE_BATCH_SIZE)assert.equal(validatorsResult.validBulkPriceRequest({mode:'preview',rows:result.rows.slice(i,i+PRICE_BATCH_SIZE)}),true);
  assert.throws(()=>parsePriceFile(csv([header,['Unknown','','EXACT_UNIQUE','PENDING_EVIDENCE_CANDIDATES',JSON.stringify([evidence])]])),/Invalid price evidence/);
  const simpleHeader=['masterRecordId','amountBdt','priceBasis','packDescription','sourceType','sourceReference','effectiveDate','observedDate','reason'];
  const single=i=>['BD-DGDA-'+i,evidence.amountBdt,evidence.priceBasis,evidence.packDescription,evidence.sourceType,evidence.sourceReference,'',evidence.observedDate,evidence.reason];
  const simple=parsePriceFile(csv([simpleHeader,...Array.from({length:201},(_,i)=>single(i)),single(0)]));
  assert.equal(simple.rows.length,201);
  assert.equal(simple.duplicates,1);
  let aggregate=emptyBulkResult('preview');
  for(let offset=0;offset<simple.rows.length;offset+=PRICE_BATCH_SIZE){
    const batch=simple.rows.slice(offset,offset+PRICE_BATCH_SIZE);
    aggregate=mergeBatchReport(aggregate,{...emptyBulkResult('preview'),total:batch.length,ready:batch.length,rows:batch.map((r,i)=>({row:i+2,masterRecordId:r.masterRecordId,medicine:null,amountBdt:r.amountBdt,priceBasis:r.priceBasis,packDescription:r.packDescription,state:'READY',message:'Ready'}))},offset,batch);
  }
  assert.equal(aggregate.total,201);
  assert.equal(aggregate.rows.at(-1).row,202);
  assert.equal(aggregate.ready,201);
  const importer=read('src/features/medicine-master/bulk-price-import.tsx');
  assert.match(importer,/offset\+=PRICE_BATCH_SIZE/);
  assert.match(importer,/!complete/);
  assert.match(importer,/Preview the same file again/);
});


test('unknown basis historical evidence is bulk-only and is not accepted as a normal verified price',()=>{
  const {validBulkPriceRequest,validPriceDraft,validBulkPriceResult}=validators();
  const row={masterRecordId:'BD-DGDA-123',amountBdt:'6.00',priceBasis:'UNKNOWN',packDescription:'Unit/pack unknown in source',sourceType:'DGDA_PRICE_OBSERVATION',sourceReference:'Historical snapshot downloaded 2026-12-01',effectiveDate:null,observedDate:'2026-12-01',reason:'Historical amount only; original date and basis unknown'};
  assert.equal(validBulkPriceRequest({mode:'preview',rows:[row]}),true);
  assert.equal(validBulkPriceRequest({mode:'import',rows:[row]}),true);
  assert.equal(validBulkPriceRequest({mode:'preview',rows:[{...row,packDescription:'Strip of 10'}]}),false);
  assert.equal(validBulkPriceRequest({mode:'preview',rows:[{...row,sourceType:'MANUFACTURER_LABEL',effectiveDate:'2026-12-01',observedDate:null}]}),false);
  const {masterRecordId,...draft}=row;
  assert.equal(validPriceDraft(draft),false);
  assert.equal(validBulkPriceResult({mode:'preview',total:1,inserted:0,ready:1,duplicates:0,invalid:0,shopPriceChanged:false,rows:[{row:2,masterRecordId,medicine:null,amountBdt:'6.00',priceBasis:'UNKNOWN',packDescription:row.packDescription,state:'READY',message:'Pending'}]}),true);
  assert.match(workspace,/item\.priceBasis==='UNKNOWN'/);
  const source=read('src/features/medicine-master/bulk-price-file.ts');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function('module','exports','require',js)(mod,mod.exports,name=>{assert.equal(name,'./verification-contract');return validators();});
  const csvHeader='masterRecordId,amountBdt,priceBasis,packDescription,sourceType,sourceReference,effectiveDate,observedDate,reason';
  const csv=csvHeader+'\n'+Array.from({length:20699},(_,i)=>['BD-DGDA-'+i,row.amountBdt,row.priceBasis,row.packDescription,row.sourceType,row.sourceReference,'',row.observedDate,row.reason].join(',')).join('\n');
  assert.equal(mod.exports.parsePriceFile(csv).rows.length,20699);
});
