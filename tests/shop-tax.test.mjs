import test from 'node:test';
import assert from 'node:assert/strict';
import {validShopTaxConfigs,validShopTaxSave,validShopTaxSettings,validPosTaxDefaults} from '../src/features/shops/shop-tax-policy.ts';
import {tenantWorkspaceTarget} from '../src/lib/server/tenant-workspace-policy.ts';
import {createWorkspaceClient} from '../src/features/shops/workspace-client.ts';

const configs={taxName:'VAT',taxPercentage:7.5,isTaxInclusive:false,taxRegistrationNumber:'BIN-123'};
const settings={name:'tax',revision:2,configs};
const env={session:'true',workspace:'true',base:'https://api.test/api/v1',writes:'true'};

test('tax responses, revisions and 2-decimal rates are verified; inclusive checkout is not silently allowed',()=>{
 assert.ok(validShopTaxSettings(settings));assert.ok(validShopTaxConfigs(configs));assert.ok(validPosTaxDefaults({tax:configs}));
 assert.ok(validShopTaxSave({revision:2,configs}));
 for(const bad of [{...configs,taxPercentage:101},{...configs,taxPercentage:-1},{...configs,taxPercentage:1.234},{...configs,taxPercentage:'10'},{...configs,taxName:''},{...configs,tenantId:'other'},{...configs,isTaxInclusive:'false'}])assert.equal(validShopTaxConfigs(bad),false);
 assert.equal(validShopTaxSave({revision:2,configs:{...configs,isTaxInclusive:true}}),false);
 assert.equal(validShopTaxSave({revision:2,configs,tenantId:'other'}),false);
 assert.equal(validShopTaxSettings({...settings,revision:-1}),false);
 assert.equal(validShopTaxSettings({...settings,name:'general'}),false);
});

test('tax BFF routes allow only narrow reads and revisioned writes',()=>{
 assert.ok(tenantWorkspaceTarget('shop',['settings','tax'],'GET',env));
 assert.ok(tenantWorkspaceTarget('shop',['settings','pos'],'GET',{...env,writes:'false'}));
 assert.ok(tenantWorkspaceTarget('shop',['settings','tax'],'PATCH',env));
 for(const path of [['settings'],['settings','finance'],['settings','general'],['settings','tax','secret'],['settings','pos','secret']])assert.equal(tenantWorkspaceTarget('shop',path,'GET',env),null);
 for(const method of ['POST','DELETE','PUT'])assert.equal(tenantWorkspaceTarget('shop',['settings','tax'],method,env),null);
 assert.equal(tenantWorkspaceTarget('shop',['settings','tax'],'PATCH',{...env,writes:'false'}),null);
 assert.equal(tenantWorkspaceTarget('shop',['settings','pos'],'PATCH',env),null);
});

test('tax transport uses tenant-scoped BFF and explicit revision/key',async()=>{
 const calls=[];const client=createWorkspaceClient('shop',new AbortController().signal,async(url,options)=>{calls.push({url,options});return Response.json({success:true,data:settings});});
 await client.shopTax();await client.posTaxDefaults('00000000-0000-4000-8000-000000000001');await client.saveShopTax({revision:2,configs},'1234567890abcdef');
 assert.deepEqual(calls.map(c=>[c.url,c.options.method]),[
  ['/api/backend/tenant-workspace/shop/settings/tax','GET'],
  ['/api/backend/tenant-workspace/shop/settings/pos?branchId=00000000-0000-4000-8000-000000000001','GET'],
  ['/api/backend/tenant-workspace/shop/settings/tax','PATCH'],
 ]);
 assert.equal(calls[2].options.headers['Idempotency-Key'],'1234567890abcdef');
 assert.deepEqual(JSON.parse(calls[2].options.body),{revision:2,configs});
 assert.throws(()=>client.saveShopTax({revision:2,configs},'bad'));
 client.dispose();
});
