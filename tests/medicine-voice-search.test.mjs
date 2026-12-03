import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const voice=readFileSync(new URL('../src/features/medicine-master/medicine-voice-search.tsx',import.meta.url),'utf8');
const filters=readFileSync(new URL('../src/features/medicine-master/master-filter-bar.tsx',import.meta.url),'utf8');
test('voice search supports both languages and leaves search application to the operator',()=>{
 assert.match(voice,/bn-BD/);assert.match(voice,/en-US/);
 assert.match(voice,/webkitSpeechRecognition/);assert.match(voice,/isSecureContext/);
 assert.match(voice,/r\.abort\(\)/);assert.match(voice,/not-allowed/);
 assert.match(filters,/onText=\{text=>set\('search',text\)\}/);
 assert.match(filters,/onClick=\{\(\)=>onApply\(value\)\}/);
});
