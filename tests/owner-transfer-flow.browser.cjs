/* eslint @typescript-eslint/no-require-imports: "off" */
// Browser/BFF contract test using four isolated signed-in contexts and a fake upstream.
// This is not staging UAT: no real identity provider or production database is contacted.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const screenshotDir=path.resolve(__dirname,'../../outputs');
fs.mkdirSync(screenshotDir,{recursive:true});

async function listen(server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}
const createdAt = new Date(Date.now() - 60_000).toISOString();
const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
const shop = { id: 'shop-alpha', name: 'Owner Pharmacy', slug: 'owner-pharmacy', status: 'ACTIVE', isolationReady: true, createdAt, updatedAt: createdAt };
const requestId = 'transfer-request-1';
const tokens = {
  'creator-token': 'operator-a',
  'verifier-token': 'operator-b',
  'old-owner-token': 'owner-current',
  'new-owner-token': 'owner-proposed',
};
const capabilities = ['platform:shops:read', 'platform:audit:read', 'platform:shops:owner-change:read', 'platform:shops:owner-change:propose', 'platform:shops:owner-change:approve'];

(async () => {
  let app, browser, logs = '', state = null, proof = false, executionCount = 0;
  const consents = new Map(), traffic = [], errors = [];
  let selfService = null, platformInvite = null, platformRole = null;
  const scopedOperator={id:'scoped-operator',status:'ACTIVE',identityActive:true,capabilities:['platform:shops:read'],updatedAt:createdAt};
  const eligibleAdmin={id:'eligible-operator',status:'ACTIVE',identityActive:true,capabilities:['platform:shops:read'],updatedAt:createdAt,isGlobalAdmin:false};

  const upstream = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://upstream');
    const actor = tokens[(req.headers.authorization || '').replace(/^Bearer /, '')];
    let body = null;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (chunks.length) {
      try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch {}
    }
    traffic.push({ actor, path: url.pathname, method: req.method, body });
    const send = (status, data, message) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ success: status < 400, data, message }));
    };
    if (url.pathname.startsWith('/api/v1/platform-operator-registration/')) {
      if (body?.email !== platformInvite?.recipientEmail || body?.requestId !== platformInvite?.id) return send(403,null,'Registration unavailable.');
      return send(200,url.pathname.endsWith('/start')?{status:'CODE_SENT',expiresAt}:{requiresSignIn:true});
    }
    if (url.pathname==='/api/v1/auth/global-admin/'+eligibleAdmin.id) {
      if(actor!=='operator-a')return send(403,null,'Global Super Admin required');
      if(body.currentPassword!=='fixture-global-password')return send(401,null,'Invalid password');
      if(body.expectedUpdatedAt!==eligibleAdmin.updatedAt)return send(409,null,'Stale administrator');
      eligibleAdmin.isGlobalAdmin=body.appoint;
      eligibleAdmin.updatedAt=new Date().toISOString();
      return send(200,{operatorId:eligibleAdmin.id,isGlobalAdmin:body.appoint});
    }
    if (url.pathname==='/api/v1/platform/roles') {
      if (actor!=='operator-a')return send(403,null,'Operator management required');
      if(req.method==='GET')return send(200,platformRole?[platformRole]:[]);
      if(body.action==='create')platformRole={id:body.roleId,name:body.name,capabilities:body.capabilities,revision:1,retiredAt:null};
      if(body.action==='assign') {
        scopedOperator.platformRoleId=platformRole.id;
        scopedOperator.capabilities=platformRole.capabilities;
        return send(200,{operatorId:scopedOperator.id,platformRoleId:platformRole.id});
      }
      return send(200,platformRole);
    }
    if (url.pathname==='/api/v1/platform/operator-invitations') {
      if (actor!=='operator-a') return send(403,null,'Operator management required');
      if (req.method==='GET')return send(200,platformInvite?[platformInvite]:[]);
      platformInvite={id:body.id,recipientEmail:body.email,expiresAt,revokedAt:null,acceptedAt:null,capabilities:body.capabilities??platformRole.capabilities};
      return send(200,platformInvite);
    }
    if (url.pathname.startsWith('/api/v1/auth/operator-invitations/')) {
      if (actor!=='owner-proposed'||!url.pathname.endsWith('/'+platformInvite?.id))return send(404,null,'Invitation unavailable.');
      if (body.confirm)platformInvite.acceptedAt??=new Date().toISOString();
      return send(200,{id:platformInvite.id,capabilities:platformInvite.capabilities,accepted:!!platformInvite.acceptedAt});
    }
    if (url.pathname.startsWith('/api/v1/owner-self-service/registration/')) {
      if (!body || body.tenantId !== shop.id || body.requestId !== selfService?.requestId ||
        body.email !== 'recipient@example.test') return send(403, null, 'Registration unavailable.');
      if (url.pathname.endsWith('/start')) return send(200, {status:'CODE_SENT',expiresAt});
      if (body.code === '123456') return send(200, {requiresSignIn:true});
      return send(403, null, 'Verification code is invalid or expired');
    }
    if (url.pathname.startsWith('/api/v1/auth/owner-self-service/')) {
      if (!['owner-current', 'owner-proposed'].includes(actor)) return send(404, null, 'Transfer not found.');
      const [, , , , , tenantId, id] = url.pathname.split('/');
      if (tenantId !== shop.id) return send(404, null, 'Transfer not found.');
      if (body.action === 'issue' && actor === 'owner-current') {
        selfService ??= {requestId:id, tenantId, shopName:shop.name, recipientEmail:body.email, expiresAt, acceptedAt:null, cancelledAt:null, executedAt:null};
      }
      if (selfService?.requestId !== id) return send(404, null, 'Transfer not found.');
      if (body.action === 'accept' && actor === 'owner-proposed' && body.consent === true) selfService.acceptedAt ??= new Date().toISOString();
      if (body.action === 'confirm' && actor === 'owner-current' && selfService.acceptedAt && body.currentPassword === 'owner-test-password') selfService.executedAt ??= new Date().toISOString();
      return send(200, {...selfService, viewer:actor === 'owner-current' ? 'ISSUER' : 'RECIPIENT'});
    }
    const platform = url.pathname.startsWith('/api/v1/platform/');
    if (!actor) return send(401, null, 'Sign in');
    if (platform && !actor.startsWith('operator-')) return send(403, null, 'Platform operator required');
    if (url.pathname === '/api/v1/platform/session') return send(200, { operatorId: actor, userId: actor, isGlobalAdmin:actor==='operator-a', capabilities:actor==='operator-a'?[...capabilities,'platform:operators:read','platform:operators:manage']:capabilities });
    if (url.pathname === '/api/v1/platform/operators') return send(200,{items:[scopedOperator,eligibleAdmin],hasNext:false});
    if (url.pathname === '/api/v1/platform/shops') return send(200, { data: [shop], pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false } });
    if (url.pathname === '/api/v1/platform/shops/' + shop.id && req.method === 'GET') return send(200, shop);
    if (url.pathname === '/api/v1/platform/audit') return send(200, { data: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } });
    const directory = '/api/v1/platform/shops/' + shop.id + '/owner-change-requests';
    if (url.pathname === directory && req.method === 'GET') return send(200, { targetTenantId: shop.id, items: state ? [{ ...state, decisions: [] }] : [] });
    if (url.pathname === directory && req.method === 'POST') {
      if (actor !== 'operator-a') return send(403, null, 'Creator required');
      if (state) return send(409, null, 'Already proposed');
      state = {
        id: requestId, targetTenantId: shop.id, proposedUserId: body.proposedUserId,
        createdByOperatorId: actor, mode: 'NORMAL', status: 'AWAITING_CONSENT',
        reason: body.reason, expiresAt, createdAt, updatedAt: createdAt,
      };
      return send(201, { request: state });
    }
    if (url.pathname === directory + '/' + requestId + '/execute' && req.method === 'POST') {
      if (actor !== 'operator-b' || !proof || state?.status !== 'AWAITING_IDENTITY_PROOF' || body?.confirm !== true) return send(403, null, 'Independent verifier and proof required');
      executionCount++;
      state.status = 'EXECUTED';
      return send(200, { requestId, targetTenantId: shop.id, previousOwnerId: 'owner-current', currentOwnerId: 'owner-proposed', newMembershipId: 'new-member', revokedSessions: 2, status: 'EXECUTED' });
    }
    const consentRoute = '/api/v1/owner-change-consents/' + requestId;
    if (url.pathname === consentRoute && req.method === 'GET') {
      if (!state || !['owner-current', 'owner-proposed'].includes(actor)) return send(403, null, 'Owner account required');
      const request = {
        ...state, shopName: shop.name, currentOwnerId: 'owner-current',
        actor: actor === 'owner-current' ? 'CURRENT_OWNER' : 'PROPOSED_OWNER',
        shopStatus: shop.status, isolationReady: true,
        consents: [...consents.values()].map(c => ({ userId: c.userId, decision: c.decision, createdAt: c.createdAt })),
      };
      delete request.createdByOperatorId;
      return send(200, { request, canDecide: state.status === 'AWAITING_CONSENT' && !consents.has(actor) });
    }
    if (url.pathname === consentRoute + '/decision' && req.method === 'POST') {
      if (state?.status !== 'AWAITING_CONSENT' || !['owner-current', 'owner-proposed'].includes(actor) || consents.has(actor)) return send(403, null, 'Consent unavailable');
      const consent = { id: 'consent-' + actor, requestId, userId: actor, decision: body.decision, reason: body.reason, createdAt: new Date().toISOString() };
      consents.set(actor, consent);
      if (consents.size === 2) state.status = 'AWAITING_IDENTITY_PROOF';
      return send(200, { requestId, consent, status: state.status });
    }
    if (url.pathname === '/api/v1/auth/owner-transfers/' + requestId + '/password-confirm' && req.method === 'POST') {
      if (actor !== 'owner-current' || state?.status !== 'AWAITING_IDENTITY_PROOF' || body?.currentPassword !== 'owner-test-password' || body?.confirm !== true) return send(403, null, 'Password proof denied');
      proof = true;
      return send(200, { requestId, confirmed: true, expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() });
    }
    return send(404, null, 'Unknown test endpoint');
  });
  try {
    const upstreamPort = await listen(upstream);
    const probe = http.createServer();
    const port = await listen(probe);
    await new Promise(resolve => probe.close(resolve));
    const base = 'http://localhost:' + port;
    // Binding explicitly avoids sandbox-restricted os.networkInterfaces discovery.
    app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
      env: {
        ...process.env, PLATFORM_ADMIN_PREVIEW_ENABLED: 'true', PLATFORM_ADMIN_WRITES_ENABLED: 'true',
        OWNER_INVITATION_PREVIEW_ENABLED: 'true', OWNER_PASSWORD_TRANSFER_ENABLED: 'true',
        NEXT_PUBLIC_OWNER_PASSWORD_TRANSFER_ENABLED: 'true',
        PLATFORM_BACKEND_API_URL: 'http://127.0.0.1:' + upstreamPort + '/api/v1/platform',
        OWNER_INVITATION_BACKEND_API_URL: 'http://127.0.0.1:' + upstreamPort + '/api/v1/owner-invitations',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    app.stdout.on('data', chunk => { logs = (logs + chunk).slice(-6000); });
    app.stderr.on('data', chunk => { logs = (logs + chunk).slice(-6000); });
    let ready = false;
    for (let n = 0; n < 90; n++) {
      try { if ((await fetch(base + '/owner-change', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    assert.ok(ready, logs);
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_BROWSER_PATH ? { executablePath: process.env.PLAYWRIGHT_BROWSER_PATH } : {}) });
    async function context(token, userId) {
      const cx = await browser.newContext();
      await cx.addCookies([{ name: 'pharmacy_access', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
      await cx.route('**/api/backend/auth/me', route => route.fulfill({
        json: { success: true, data: { id: userId, fullName: userId, role: { name: 'Super Admin', permissions: [{ key: '*' }] } } },
      }));
      return cx;
    }
    const creator = await context('creator-token', 'operator-a');
    const verifier = await context('verifier-token', 'operator-b');
    const current = await context('old-owner-token', 'owner-current');
    const proposed = await context('new-owner-token', 'owner-proposed');
    const capture = page => page.on('pageerror', err => errors.push(err.message));

    const adminA = await creator.newPage(); capture(adminA);
    await adminA.goto(base + '/platform');
    await adminA.getByRole('navigation', { name: 'Platform navigation' }).getByRole('button', { name: 'Shops', exact: true }).click();
    await adminA.getByRole('button', { name: 'Open shop Owner Pharmacy', exact: true }).click();
    const reviewA = adminA.getByRole('region', { name: 'Owner transfer and recovery review' });
    await reviewA.getByRole('button', { name: 'Create owner change request' }).click();
    const proposal = adminA.getByRole('form', { name: 'Review owner change request' });
    await proposal.getByLabel('Proposed account ID').fill('owner-proposed');
    await proposal.getByLabel('Reason', { exact: true }).fill('Owner requested a verified handover');
    await proposal.getByRole('checkbox').check();
    await proposal.getByRole('button', { name: 'Save review record' }).click();
    await reviewA.getByText('AWAITING_CONSENT', { exact: true }).waitFor();
    assert.equal(state?.createdByOperatorId, 'operator-a');

    async function approveOwner(cx, actor) {
      const page = await cx.newPage(); capture(page);
      await page.goto(base + '/owner-change#request=' + requestId);
      const section = page.getByRole('region', { name: 'Owner change consent details' });
      await section.getByText(actor === 'owner-current' ? 'CURRENT_OWNER' : 'PROPOSED_OWNER', { exact: true }).waitFor();
      assert.ok(!page.url().includes('#request='));
      await section.getByLabel('Consent reason').fill('I consent to the proposed owner handover');
      await section.getByRole('checkbox').check();
      await section.getByRole('button', { name: 'Record my decision' }).click();
      await section.getByText('This request is closed, expired or already answered by your account.').waitFor();
      return page;
    }
    const candidatePage = await approveOwner(proposed, 'owner-proposed');
    assert.equal(state.status, 'AWAITING_CONSENT');
    const ownerPage = await approveOwner(current, 'owner-current');
    assert.equal(state.status, 'AWAITING_IDENTITY_PROOF');
    await ownerPage.getByRole('button', { name: 'Reload consent request' }).click();
    await ownerPage.getByRole('heading', { name: 'Confirm ownership transfer with your password' }).waitFor();
    await candidatePage.getByRole('button', { name: 'Reload consent request' }).click();
    assert.equal(await candidatePage.getByRole('heading', { name: 'Confirm ownership transfer with your password' }).count(), 0);
    const passwordPath = base + '/api/backend/owner-password-confirm/' + requestId;
    assert.equal((await proposed.request.post(passwordPath, { headers: { Origin: base }, data: { currentPassword: 'owner-test-password', confirm: true } })).status(), 403);
    assert.equal((await current.request.post(passwordPath, { headers: { Origin: 'https://foreign.example' }, data: { currentPassword: 'owner-test-password', confirm: true } })).status(), 403);
    await ownerPage.getByLabel('Current password').fill('owner-test-password');
    await ownerPage.getByRole('checkbox').check();
    await ownerPage.getByRole('button', { name: 'Confirm password' }).click();
    await ownerPage.getByText(/Password verified\. Ask an independent authorized Super Admin/).waitFor();
    assert.equal(proof, true);

    const execute = base + '/api/backend/platform/shops/' + shop.id + '/owner-change-requests/' + requestId + '/execute';
    const headers = { Origin: base, 'Idempotency-Key': 'owner-transfer-test-key-2026' };
    assert.equal((await creator.request.post(execute, { headers, data: { confirm: true } })).status(), 403);
    const adminB = await verifier.newPage(); capture(adminB);
    await adminB.goto(base + '/platform');
    await adminB.getByRole('navigation', { name: 'Platform navigation' }).getByRole('button', { name: 'Shops', exact: true }).click();
    await adminB.getByRole('button', { name: 'Open shop Owner Pharmacy', exact: true }).click();
    const reviewB = adminB.getByRole('region', { name: 'Owner transfer and recovery review' });
    await reviewB.getByRole('button', { name: 'Finalize verified owner transfer' }).click();
    const finalForm = adminB.getByRole('form', { name: 'Finalize owner transfer' });
    await finalForm.getByRole('checkbox').check();
    await finalForm.getByRole('button', { name: 'Execute transfer' }).click();
    await reviewB.getByText('EXECUTED', { exact: true }).waitFor();
    assert.equal(executionCount, 1);
    assert.equal(state.status, 'EXECUTED');
    assert.equal(traffic.filter(entry => entry.path.endsWith('/password-confirm')).every(entry => entry.actor !== 'operator-a' && entry.actor !== 'operator-b'), true);
    assert.ok(traffic.filter(entry => entry.path.endsWith('/execute')).every(entry => JSON.stringify(entry.body) === '{"confirm":true}'));
    const issuer = await current.newPage(); capture(issuer);
    await issuer.goto(base + '/owner-self-service?shop=' + shop.id);
    await issuer.getByLabel('Recipient email').fill('recipient@example.test');
    await issuer.getByRole('button', {name:'Create transfer invitation'}).click();
    await issuer.getByText('Awaiting recipient consent', {exact:true}).waitFor();
    const invitation = issuer.url();
    assert.ok(invitation.includes('request='));
    const guest = await browser.newContext({viewport:{width:390,height:844}});
    await guest.route('**/api/backend/auth/me', route => route.fulfill({status:401,json:{success:false}}));
    const registration = await guest.newPage(); capture(registration);
    await registration.goto(invitation);
    await registration.getByRole('button',{name:'Create your account'}).click();
    await registration.getByLabel('Invited email').fill('recipient@example.test');
    await registration.getByRole('button',{name:'Send verification code'}).click();
    await registration.getByText('Verification code sent to your email.',{exact:true}).waitFor();
    await registration.getByLabel('Verification code').fill('123456');
    await registration.getByLabel('Full name').fill('New Pharmacy Owner');
    await registration.getByLabel('Username',{exact:true}).fill('new-owner');
    await registration.getByLabel('Password',{exact:true}).fill('test-registration-password');
    await registration.screenshot({path:path.join(screenshotDir,'owner-transfer-registration-mobile.png')});
    await registration.getByRole('button',{name:'Create account',exact:true}).click();
    await registration.getByText('Account created. Sign in to accept the transfer.',{exact:true}).waitFor();
    await registration.getByRole('button',{name:'Back to sign in'}).click();
    await registration.getByLabel('Username or email').waitFor();
    assert.equal(registration.url(),invitation);
    const outsider = await creator.newPage(); capture(outsider);
    await outsider.goto(invitation);
    await outsider.getByRole('alert').filter({hasText:'Transfer not found.'}).waitFor();
    const receiver = await proposed.newPage(); capture(receiver);
    await receiver.setViewportSize({width:390,height:844});
    await receiver.goto(invitation);
    await receiver.getByText('Awaiting recipient consent', {exact:true}).waitFor();
    await receiver.getByRole('checkbox').check();
    await receiver.getByRole('button', {name:'Accept ownership invitation'}).click();
    await receiver.getByText('Recipient accepted', {exact:true}).waitFor();
    await issuer.getByRole('button', {name:'Check transfer status'}).click();
    await issuer.getByLabel('Current password').fill('owner-test-password');
    await issuer.getByRole('button', {name:'Confirm ownership transfer'}).click();
    await issuer.getByText('Transfer complete', {exact:true}).waitFor();
    await receiver.getByRole('button', {name:'Check transfer status'}).click();
    await receiver.getByText('Transfer complete', {exact:true}).waitFor();
    await receiver.screenshot({path:path.join(screenshotDir,'owner-self-service-mobile.png')});
    await receiver.addInitScript(() => {
      localStorage.setItem('pharmacy.language', 'bn');
      localStorage.setItem('pharmacy.theme', 'dark');
    });
    await receiver.setViewportSize({width:320,height:720});
    await receiver.reload();
    await receiver.getByRole('heading', {name:'শপ ওনার ট্রান্সফার'}).waitFor();
    await receiver.getByText('ওনার ট্রান্সফার হয়েছে', {exact:true}).waitFor();
    assert.equal(await receiver.locator('html').getAttribute('data-theme'),'dark');
    assert.equal(await receiver.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),true);
    await receiver.screenshot({path:path.join(screenshotDir,'owner-self-service-bn-dark.png')});
    assert.equal(traffic.filter(entry=>entry.path.includes('/owner-self-service/') && entry.body?.action==='confirm').length,1);
    await adminA.getByRole('button',{name:'Platform access',exact:true}).click();
    await adminA.getByRole('button',{name:'Create platform role',exact:true}).click();
    const roleEditor=adminA.getByRole('dialog',{name:'Create platform role'});
    await roleEditor.getByLabel('Role name').fill('Shop reviewer');
    await roleEditor.getByRole('checkbox',{name:'platform:shops:read',exact:true}).check();
    await roleEditor.getByLabel('Reason',{exact:true}).fill('Create the support reader role');
    await roleEditor.getByRole('button',{name:'Confirm',exact:true}).click();
    await adminA.getByRole('region',{name:'Platform roles',exact:true}).getByText('Shop reviewer',{exact:true}).waitFor();
    await adminA.getByRole('listitem').filter({hasText:'scoped-operator'}).getByRole('button',{name:'Assign platform role',exact:true}).click();
    const assignment=adminA.getByRole('dialog',{name:'Assign platform role'});
    await assignment.getByLabel('Platform role',{exact:true}).selectOption({label:'Shop reviewer'});
    await assignment.getByLabel('Reason',{exact:true}).fill('Assign scoped operator role');
    await assignment.screenshot({path:path.join(screenshotDir,'platform-role-assignment.png')});
    await assignment.getByRole('button',{name:'Confirm',exact:true}).click();
    await adminA.getByRole('button',{name:'Change platform role',exact:true}).waitFor();
    await adminA.getByRole('button',{name:'Invite platform user',exact:true}).click();
    const platformInviteDialog=adminA.getByRole('dialog',{name:'Invite platform user'});
    await platformInviteDialog.getByLabel('Recipient email').fill('platform-recipient@example.test');
    await platformInviteDialog.getByLabel('Reason',{exact:true}).fill('Invite platform account');
    await platformInviteDialog.getByLabel('Platform role',{exact:true}).selectOption({label:'Shop reviewer'});
    await platformInviteDialog.getByRole('button',{name:'Create invitation link'}).click();
    const platformLink=adminA.getByLabel('Platform invitation link');
    await platformLink.waitFor();
    const inviteUrl=await platformLink.inputValue();
    const platformSignup=await guest.newPage();capture(platformSignup);
    await platformSignup.goto(inviteUrl);
    await platformSignup.getByRole('button',{name:'Create your account'}).click();
    await platformSignup.getByLabel('Invited email').fill('platform-recipient@example.test');
    await platformSignup.getByRole('button',{name:'Send verification code'}).click();
    await platformSignup.getByText('Verification code sent to your email.',{exact:true}).waitFor();
    await platformSignup.getByLabel('Verification code').fill('123456');
    await platformSignup.getByLabel('Full name').fill('Platform Recipient');
    await platformSignup.getByLabel('Username',{exact:true}).fill('platform-recipient');
    await platformSignup.getByLabel('Password',{exact:true}).fill('local-registration-password');
    await platformSignup.getByRole('button',{name:'Create account',exact:true}).click();
    await platformSignup.getByText('Account created. Sign in to accept your invitation.',{exact:true}).waitFor();
    await outsider.goto(inviteUrl);
    await outsider.getByRole('alert').filter({hasText:'Invitation unavailable.'}).waitFor();
    const platformRecipient=await proposed.newPage();capture(platformRecipient);
    await platformRecipient.addInitScript(()=>{localStorage.setItem('pharmacy.language','en');});
    await platformRecipient.setViewportSize({width:390,height:844});
    await platformRecipient.goto(inviteUrl);
    await platformRecipient.getByRole('heading',{name:'Review platform access'}).waitFor();
    await platformRecipient.getByRole('button',{name:'Accept invitation',exact:true}).click();
    await platformRecipient.getByRole('heading',{name:'Invitation accepted',exact:true}).waitFor();
    assert.ok(platformInvite.acceptedAt);
    await platformRecipient.screenshot({path:path.join(screenshotDir,'platform-invitation-mobile.png')});
    const eligibleRow=adminA.getByRole('listitem').filter({hasText:'eligible-operator'});
    await eligibleRow.getByRole('button',{name:'Appoint Global Super Admin',exact:true}).click();
    const appointment=adminA.getByRole('dialog',{name:'Appoint Global Super Admin'});
    await appointment.getByLabel('Reason',{exact:true}).fill('Appoint verified platform administrator');
    await appointment.getByLabel('Current password',{exact:true}).fill('invalid-fixture-password');
    await appointment.getByRole('checkbox').check();
    await appointment.getByRole('button',{name:'Confirm',exact:true}).click();
    await appointment.getByRole('alert').filter({hasText:'Check your current password'}).waitFor();
    assert.equal(await appointment.getByLabel('Current password',{exact:true}).inputValue(),'');
    await appointment.getByLabel('Current password',{exact:true}).fill('fixture-global-password');
    await appointment.getByRole('button',{name:'Confirm',exact:true}).click();
    await eligibleRow.getByText('Global Super Admin',{exact:true}).waitFor();
    await eligibleRow.getByRole('button',{name:'Remove Global Super Admin access',exact:true}).click();
    const removal=adminA.getByRole('dialog',{name:'Remove Global Super Admin access'});
    await removal.screenshot({path:path.join(screenshotDir,'global-admin-dialog.png')});
    await removal.getByLabel('Reason',{exact:true}).fill('End temporary platform administrator appointment');
    await removal.getByLabel('Current password',{exact:true}).fill('fixture-global-password');
    await removal.getByRole('checkbox').check();
    await removal.getByRole('button',{name:'Confirm',exact:true}).click();
    await eligibleRow.getByRole('button',{name:'Appoint Global Super Admin',exact:true}).waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS four-account desktop flow: creator proposes, both owners consent, current owner confirms password, creator blocked, independent operator finalizes through real Next UI/BFF.');
  } catch (err) { console.error(logs); throw err; }
  finally {
    if (browser) await browser.close();
    if (app && app.exitCode === null) {
      if (process.platform === 'win32') {
        try { execFileSync('taskkill', ['/pid', String(app.pid), '/t', '/f'], { stdio: 'ignore' }); } catch {}
      } else app.kill('SIGTERM');
    }
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
