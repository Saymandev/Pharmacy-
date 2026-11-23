/* eslint @typescript-eslint/no-require-imports: "off" */
const {directoryAction}=require('./platform-ui.helpers.cjs');
const assert=require('node:assert/strict'),path=require('node:path');
module.exports=()=>{const shop={id:'owner-shop',name:'Owner Pharmacy',slug:'owner-pharmacy',status:'PROVISIONING',isolationReady:false,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'},saved=new Map();let id='77777777-7777-4777-8777-777777777777',token=id+'.'+'a'.repeat(43),invitation=null,receipt=null,issues=0,accepts=0,wrong=true;return {
 rows:()=>[shop],handle(req,res,url,body,key,readOnly){const send=(status,data,message)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({success:status<400,data,message}));return true;};
  if(url.pathname.startsWith('/api/v1/initial-owner-registration/')){
   if(body?.token!==token||body?.email!=='new-owner@example.test'||invitation?.status!=='PENDING')return send(403,null,'Registration unavailable.');
   if(url.pathname.endsWith('/start'))return send(200,{status:'CODE_SENT',expiresAt:invitation.expiresAt});
   return body.code==='123456'?send(200,{requiresSignIn:true}):send(403,null,'Verification code is invalid or expired');
  }
  if(url.pathname.startsWith('/api/v1/owner-invitations/')){if(wrong||invitation?.status==='REVOKED')return send(403,null,'Invitation is not available for this account');if(body.token!==token)return send(403,null,'Invitation is not available for this account');if(url.pathname.endsWith('/accept')){if(receipt)return send(200,receipt);accepts++;invitation={...invitation,status:'ACCEPTED',acceptedAt:new Date().toISOString(),acceptedUserId:'u'};receipt={invitationId:id,targetTenantId:shop.id,shopName:shop.name,ownerName:'Requested Owner',status:'ACCEPTED',expiresAt:invitation.expiresAt,acceptedAt:invitation.acceptedAt};return send(503,null,'Acceptance response lost after commit');}return send(200,receipt??{invitationId:id,targetTenantId:shop.id,shopName:shop.name,ownerName:'Requested Owner',status:'PENDING',expiresAt:invitation.expiresAt,acceptedAt:null});}
  if(url.pathname===`/api/v1/platform/shops/${shop.id}`)return send(200,shop);
  if(url.pathname===`/api/v1/platform/shops/${shop.id}/owner-invitations`){if(readOnly)return send(403,null,'Platform operator access required');if(req.method==='POST'){if(saved.has(key))return send(201,saved.get(key));issues++;if(issues===2){id='88888888-8888-4888-8888-888888888888';token=id+'.'+'b'.repeat(43);}const now=new Date();invitation={id,targetTenantId:shop.id,status:'PENDING',createdAt:now.toISOString(),expiresAt:new Date(now.getTime()+86400000).toISOString(),acceptedAt:null,acceptedUserId:null};const response={invitation,token};saved.set(key,structuredClone(response));return send(503,null,'Invitation response lost after commit');}return send(200,{targetTenantId:shop.id,items:invitation?[invitation]:[]});}
  if(url.pathname===`/api/v1/platform/shops/${shop.id}/owner-invitations/${id}/revoke`){
   if(readOnly)return send(403,null,'Platform operator access required');
   if(saved.has(key))return send(200,saved.get(key));
   invitation={...invitation,status:'REVOKED'};
   saved.set(key,{invitation});
   return send(503,null,'Revocation response lost after commit');
  }
  if(url.pathname.endsWith('/audit')&&url.searchParams.get('targetTenantId')===shop.id)return send(200,{data:invitation?[{id:'audit-invite',operatorId:'operator',targetTenantId:shop.id,action:'OWNER_INVITE',reason:'Owner requested invitation',beforeStatus:'PENDING_SETUP',afterStatus:'INVITED',createdAt:invitation.createdAt}]:[],pagination:{page:1,pageSize:20,totalItems:invitation?1:0,totalPages:invitation?1:0,hasNextPage:false,hasPreviousPage:false}});return false;
 },async verify(page,context,requests,errors,readOnly){
  await page.getByRole('button',{name:'Open shop Owner Pharmacy',exact:true}).click();const section=page.getByRole('region',{name:'Owner invitations',exact:true});await section.getByRole('button',{name:'Create owner invitation',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Create owner invitation',exact:true});await dialog.getByRole('textbox',{name:'Invitation reason',exact:true}).fill('Owner requested invitation');await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Create invitation link',exact:true}).click();await dialog.getByRole('button',{name:'Retry same request',exact:true}).waitFor();assert.ok(await dialog.getByRole('button',{name:'Cancel',exact:true}).isDisabled());await page.keyboard.press('Escape');await dialog.waitFor();await dialog.getByRole('button',{name:'Retry same request',exact:true}).click();const input=section.getByRole('textbox',{name:'Owner invitation link',exact:true});await input.waitFor();let link=await input.inputValue();assert.ok(link.includes('#token='));assert.ok(!new URL(link).search);assert.equal(issues,1);await page.getByRole('region',{name:'Platform audit',exact:true}).getByText('Owner requested invitation',{exact:true}).waitFor();
  await section.getByText('Delivery pending. Copy this private link and send it to the invited owner.',{exact:true}).waitFor();
  await section.getByRole('button',{name:'Revoke owner invitation',exact:true}).click();
  const revocation=page.getByRole('dialog',{name:'Revoke owner invitation',exact:true});
  await revocation.getByRole('textbox',{name:'Invitation reason',exact:true}).fill('Withdraw previous invitation');
  await revocation.getByRole('button',{name:'Confirm',exact:true}).click();
  await revocation.getByRole('button',{name:'Retry same request',exact:true}).click();
  await section.getByText('REVOKED',{exact:true}).waitFor();
  await input.waitFor({state:'hidden'});
  const revocations=requests.filter(r=>r.path.endsWith('/revoke'));
  assert.equal(revocations.length,2);assert.equal(revocations[0].key,revocations[1].key);assert.deepEqual(revocations[0].body,revocations[1].body);
  await section.getByRole('button',{name:'Create owner invitation',exact:true}).click();
  await dialog.getByRole('textbox',{name:'Invitation reason',exact:true}).fill('New invitation after revocation');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button',{name:'Create invitation link',exact:true}).click();
  await dialog.getByRole('button',{name:'Retry same request',exact:true}).click();
  await input.waitFor();assert.notEqual(await input.inputValue(),link);link=await input.inputValue();
  const guest=await context.browser().newContext({viewport:{width:390,height:844}});
  await guest.route('**/api/backend/auth/me',route=>route.fulfill({status:401,json:{success:false}}));
  const signup=await guest.newPage();signup.on('pageerror',error=>errors.push(error.message));
  await signup.goto(link);
  await signup.getByRole('button',{name:'Create your account'}).click();
  assert.ok(!signup.url().includes('#token='));
  await signup.getByLabel('Invited email').fill('new-owner@example.test');
  await signup.getByRole('button',{name:'Send verification code'}).click();
  await signup.getByText('Verification code sent to your email.',{exact:true}).waitFor();
  await signup.getByLabel('Verification code').fill('123456');
  await signup.getByLabel('Full name').fill('Initial Pharmacy Owner');
  await signup.getByLabel('Username',{exact:true}).fill('initial-owner');
  await signup.getByLabel('Password',{exact:true}).fill('fixture-registration-password');
  await signup.screenshot({path:path.resolve('../outputs/initial-owner-signup-mobile.png')});
  await signup.getByRole('button',{name:'Create account',exact:true}).click();
  await signup.getByText('Account created. Sign in to accept your invitation.',{exact:true}).waitFor();
  await signup.getByRole('button',{name:'Back to sign in'}).click();
  await signup.getByLabel('Username or email').waitFor();
  const signupWrites=requests.filter(r=>r.path.startsWith('/api/v1/initial-owner-registration/'));
  assert.equal(signupWrites.length,2);
  assert.ok(signupWrites.every(r=>!r.path.includes(token)&&!r.headers.authorization));
  await guest.close();
  const owner=await context.newPage();owner.on('pageerror',e=>errors.push(e.message));await owner.goto(link);await owner.getByRole('alert').filter({hasText:'Invitation is not available for this account'}).waitFor();assert.ok(!owner.url().includes(token));assert.equal(await owner.getByRole('heading',{name:'Owner Pharmacy',exact:true}).count(),0);wrong=false;await owner.getByRole('button',{name:'Reload invitation',exact:true}).click();await owner.getByRole('heading',{name:'Owner Pharmacy',exact:true}).waitFor();assert.ok(await owner.getByRole('button',{name:'Accept invitation',exact:true}).isDisabled());await owner.getByRole('checkbox').check();await owner.setViewportSize({width:390,height:844});await owner.screenshot({path:path.resolve('../outputs/owner-invitation-mobile.png')});assert.ok(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await owner.getByRole('button',{name:'Accept invitation',exact:true}).click();await owner.getByRole('button',{name:'Retry same request',exact:true}).waitFor();assert.ok(await owner.getByRole('button',{name:'Sign out',exact:true}).isDisabled());await owner.getByRole('button',{name:'Retry same request',exact:true}).click();await owner.getByRole('heading',{name:'Invitation accepted',exact:true}).waitFor();assert.equal(accepts,1);await owner.getByText('Your acceptance is recorded. Shop access starts after branch setup and subscription activation.',{exact:true}).waitFor();
  const reopen=await context.newPage();await reopen.goto(link);await reopen.getByRole('heading',{name:'Invitation accepted',exact:true}).waitFor();assert.equal(accepts,1);await page.bringToFront();await section.getByRole('button',{name:'Reload invitations',exact:true}).click();await section.getByText('ACCEPTED',{exact:true}).waitFor();assert.equal(await section.getByRole('textbox',{name:'Owner invitation link',exact:true}).count(),0);assert.equal(await section.getByRole('button',{name:'Create owner invitation',exact:true}).count(),0);
  const writes=requests.filter(r=>r.path.endsWith('/owner-invitations')&&r.method==='POST');assert.equal(writes.length,4);assert.equal(writes[0].key,writes[1].key);assert.deepEqual(writes[0].body,writes[1].body);const acceptsRequests=requests.filter(r=>r.path.endsWith('/owner-invitations/accept'));assert.equal(acceptsRequests.length,2);assert.deepEqual(acceptsRequests[0].body,acceptsRequests[1].body);assert.ok(requests.every(r=>!r.path.includes(token)&&!r.headers['x-tenant-id']));readOnly();await directoryAction(page,'Recheck access');await page.getByRole('button',{name:'Open shop Owner Pharmacy',exact:true}).click();assert.equal(await page.getByRole('region',{name:'Owner invitations',exact:true}).count(),0);assert.deepEqual(errors,[]);console.log('PASS owner invitations actual Next BFF: operator issue retry, token only in fragment/body, wrong account denied, explicit consent, acceptance retry once, receipt reopening, no activation, metadata refresh and revoked UI capability.');
 }};};
