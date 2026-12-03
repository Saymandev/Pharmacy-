import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('research ZIP UI is mounted and uses preview before staging',()=>{
 const page=read('src/features/medicine-master/import-workspace.tsx');
 const ui=read('src/features/medicine-master/research-zip-workspace.tsx');
 const proxy=read('src/app/api/backend/platform/medicine-master/research-uploads/import/route.ts');
 assert.match(page,/<MedicineResearchZipWorkspace/);
 assert.match(ui,/Bangla Medicine Update/);assert.match(ui,/Clinical Research Import/);
 assert.match(ui,/sourceSha256',preview.sourceSha256/);
 assert.match(ui,/Save reviewed Bengali names/);assert.match(ui,/No approval or publication action/);
 assert.match(proxy,/isSameOriginRequest/);assert.match(proxy,/10\*1024\*1024/);assert.match(proxy,/pharmacy_access/);
});
