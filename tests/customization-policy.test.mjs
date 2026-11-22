import test from 'node:test';import assert from 'node:assert/strict';import {validCustomizationBody,validCustomizationResponse,validEligibleCustomization,approvedCustomization} from '../src/features/shops/customization-policy.ts';
import {tenantWorkspaceTarget} from '../src/lib/server/tenant-workspace-policy.ts';
const snapshot={version:2,publishedAt:'2026-11-15T00:00:00Z',theme:{palette:'ocean',font:'system',density:'compact'},templates:{pos:'cards',receipt:'standard',report:'dense'}};
test('customization rejects executable values, forged fields and malformed or repeated version history',()=>{
 assert.ok(validCustomizationBody({revision:1,theme:snapshot.theme,templates:snapshot.templates}));assert.ok(validCustomizationResponse({revision:1,configs:{current:snapshot,history:[]}}));
 for(const value of [{revision:1,theme:{...snapshot.theme,css:'evil'},templates:snapshot.templates},{revision:1,theme:{...snapshot.theme,palette:'url(evil)'},templates:snapshot.templates},{revision:1,tenantId:'foreign'}])assert.equal(validCustomizationBody(value),false);
 for(const configs of [{current:snapshot,history:[snapshot]},{current:{...snapshot,publishedAt:'invalid'},history:[]},{current:snapshot,history:[{...snapshot,version:3}]}])assert.equal(validCustomizationResponse({revision:1,configs}),false);
});
test('owner only sees published audience-approved presets and rejects tampered eligibility',()=>{
 const item=(variant)=>({id:`catalog-${variant}`,name:variant,version:1,variant});
 const eligible={controlled:true,options:{theme:[item('pharmacy'),item('ocean')],pos:[item('cards')],receipt:[item('standard')],report:[item('dense')]}};
 assert.ok(validEligibleCustomization(eligible));
 assert.equal(approvedCustomization(eligible,'theme','ocean'),true);
 assert.equal(approvedCustomization(eligible,'theme','slate'),false);
 assert.equal(approvedCustomization(eligible,'receipt','compact'),false);
 assert.equal(approvedCustomization(null,'receipt','compact'),true); // prior-backend rollout fallback
 for(const bad of [{...eligible,tenantId:'other'},{...eligible,options:{...eligible.options,theme:[{...item('ocean'),css:'evil'}]}},{...eligible,options:{...eligible.options,pos:[item('cards'),item('cards')]}},{controlled:false,options:eligible.options}]){
  assert.equal(validEligibleCustomization(bad),false);
 }
});
test('tenant BFF permits only read-only eligibility, with no platform override routes',()=>{
 const config={session:'true',workspace:'true',writes:'true',base:'https://backend.test/api/v1'};
 assert.ok(tenantWorkspaceTarget('tenant-a',['settings','customization','eligible'],'GET',config));
 assert.equal(tenantWorkspaceTarget('tenant-a',['settings','customization','eligible'],'PATCH',config),null);
 assert.equal(tenantWorkspaceTarget('tenant-a',['settings','customization','eligible'],'POST',config),null);
});
