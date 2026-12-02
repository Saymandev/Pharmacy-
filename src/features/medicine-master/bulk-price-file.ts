import {validBulkPriceRequest,type BulkPriceRow,type BulkPriceResult} from './verification-contract';
export const MAX_PRICE_FILE_ROWS=50000;
export const MAX_PRICE_FILE_BYTES=64*1024*1024;
export const PRICE_BATCH_SIZE=100;
const legacyColumns=['masterRecordId','amountBdt','priceBasis','packDescription','sourceType','sourceReference','effectiveDate','reason'] as const;
export const columns=['masterRecordId','amountBdt','priceBasis','packDescription','sourceType','sourceReference','effectiveDate','observedDate','reason'] as const;
function readCsv(text:string):string[][]{
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false,closed=false;
  const push=()=>{row.push(cell);cell='';closed=false;};
  const end=()=>{push();if(row.some(v=>v.trim()))rows.push(row);row=[];};
  const s=text.replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(quoted){if(ch==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=ch;continue;}
    if(ch==='"'){if(cell||closed)throw Error('Invalid CSV quotation.');quoted=true;}
    else if(ch===',')push();
    else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&s[i+1]==='\n')i++;end();}
    else {if(closed)throw Error('Invalid characters after quoted CSV field.');cell+=ch;}
  }
  if(quoted)throw Error('Unclosed CSV quotation.');
  if(cell||row.length||closed)end();
  return rows;
}

export type PriceFile={rows:BulkPriceRow[];sourceRows:number;skipped:number;duplicates:number;dataset:boolean};
function fingerprint(r:BulkPriceRow){return JSON.stringify([r.masterRecordId,Number(r.amountBdt),r.priceBasis,r.packDescription.trim().toLowerCase(),r.sourceType,r.sourceReference,r.effectiveDate??null,r.observedDate??null]);}
export function parsePriceFile(text:string):PriceFile{
  const [header,...lines]=readCsv(text);
  if(!header||!lines.length)throw Error('CSV is empty.');
  if(lines.length>MAX_PRICE_FILE_ROWS)throw Error('Maximum 50,000 data rows per file.');
  const names=header.map(c=>c.trim());
  if(new Set(names).size!==names.length)throw Error('Duplicate CSV headers.');
  const required=['masterRecordId','matchingStatus','importStatus','crossSourcePendingPricesJSON'];
  const dataset=required.every(c=>names.includes(c));
  const active=names.length===legacyColumns.length?legacyColumns:columns;
  if(!dataset&&(names.length!==active.length||active.some((c,i)=>names[i]!==c)))throw Error('Use the price CSV template or the full matched medicine dataset.');
  const rows:BulkPriceRow[]=[];const seen=new Set<string>();let skipped=0,duplicates=0;
  function add(value:unknown,row:number){
    const req={mode:'preview',rows:[value]};
    if(!validBulkPriceRequest(req)){
      const candidate=value as Partial<BulkPriceRow>|null;
      if(candidate?.priceBasis==='UNKNOWN'&&candidate.sourceType!=='DGDA_PRICE_OBSERVATION')
        throw Error('Invalid priceBasis at CSV data row '+row+': UNKNOWN requires DGDA_PRICE_OBSERVATION.');
      if(candidate&&!['UNIT','PACK','UNKNOWN'].includes(String(candidate.priceBasis)))
        throw Error('Invalid priceBasis at CSV data row '+row+': expected UNIT, PACK or historical UNKNOWN.');
      throw Error('Invalid price evidence at CSV data row '+row+'. Check master ID, source date, amount and pack.');
    }
    const entry=req.rows[0];const key=fingerprint(entry);
    if(seen.has(key)){duplicates++;return;}
    seen.add(key);rows.push(entry);
    if(rows.length>MAX_PRICE_FILE_ROWS)throw Error('Maximum 50,000 price observations per file.');
  }
  for(const [i,line] of lines.entries()){
    if(line.length!==names.length)throw Error('Invalid column count at data row '+(i+1));
    const row=Object.fromEntries(names.map((name,j)=>[name,line[j].trim()]));
    if(dataset){
      if(row.importStatus!=='PENDING_EVIDENCE_CANDIDATES'||!['EXACT_UNIQUE','FORMAT_EQUIVALENT_UNIQUE'].includes(row.matchingStatus)){skipped++;continue;}
      let observations:unknown;
      try{observations=JSON.parse(row.crossSourcePendingPricesJSON);}catch{throw Error('Invalid candidate JSON at data row '+(i+1));}
      if(!Array.isArray(observations)||!observations.length)throw Error('Missing price candidate at data row '+(i+1));
      for(const p of observations){
        if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid candidate at data row '+(i+1));
        // Bind the explicit matched catalog ID; never infer an identity or source date.
        add({...p,masterRecordId:row.masterRecordId,effectiveDate:p.effectiveDate??null,observedDate:p.observedDate??null},i+1);
      }
    }else{
      if(!row.amountBdt){skipped++;continue;}
      add({...row,effectiveDate:row.effectiveDate||null,...('observedDate' in row?{observedDate:row.observedDate||null}:{})},i+1);
    }
  }
  if(!rows.length)throw Error('No importable price evidence found. Unmatched or unreviewed source rows cannot be imported.');
  return {rows,sourceRows:lines.length,skipped,duplicates,dataset};
}
export function parseBulkPriceCsv(text:string):BulkPriceRow[]{return parsePriceFile(text).rows;}
export function emptyBulkResult(mode:'preview'|'import'):BulkPriceResult{
  return {mode,total:0,inserted:0,ready:0,duplicates:0,invalid:0,rows:[],shopPriceChanged:false};
}
export function mergeBatchReport(previous:BulkPriceResult,next:BulkPriceResult,offset:number,batch:BulkPriceRow[]):BulkPriceResult{
  if(previous.mode!==next.mode||next.total!==batch.length||next.rows.some((r,i)=>r.row!==i+2||r.masterRecordId!==batch[i].masterRecordId))throw Error('Batch response does not match requested rows.');
  return {mode:next.mode,total:previous.total+next.total,inserted:previous.inserted+next.inserted,ready:previous.ready+next.ready,duplicates:previous.duplicates+next.duplicates,invalid:previous.invalid+next.invalid,shopPriceChanged:false,rows:[...previous.rows,...next.rows.map(r=>({...r,row:r.row+offset}))]};
}
