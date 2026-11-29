import test from "node:test";
import assert from "node:assert/strict";
import {
  validBillingBody,
  validBillingView,
  renewalSettlementAvailableAt,
} from "../src/features/platform/billing-policy.ts";
import { platformTarget } from "../src/lib/server/platform-policy.ts";
import {validBillingPlanApproval} from "../src/features/shops/billing-portal-policy.ts";
test("billing BFF has explicit write gates and rejects amount/state/tenant forgery", () => {
  const path = ["shops", "a", "billing", "payments"],
    body = {
      amount: "100.00",
      currency: "BDT",
      method: "BANK",
      reference: "TRANSFER-123",
      receivedAt: "2026-11-16T00:00:00Z",
      reason: "Verified bank deposit",
    };
  assert.ok(validBillingBody(path, body));
  for (const v of [
    { ...body, state: "VERIFIED" },
    { ...body, targetTenantId: "b" },
    { ...body, amount: "1e3" },
    { ...body, amount: "-1" },
    { ...body, currency: "USD" },
  ])
    assert.equal(validBillingBody(path, v), false);
  const env = {
    enabled: "true",
    writes: "true",
    base: "http://127.0.0.1:5000/api/v1/platform",
  };
  assert.ok(platformTarget(path, "POST", env));
  assert.ok(platformTarget(["shops", "a", "billing"], "GET", env));
  assert.equal(platformTarget(path, "POST", { ...env, writes: "false" }), null);
  assert.equal(
    platformTarget(["shops", "a", "billing", "webhook"], "POST", env),
    null,
  );
});
test("atomic plan approval has explicit BFF allowlist and strict command shape", () => {
  const path=["shops","a","billing-requests","request-1","approve-plan"];
  const env={enabled:"true",writes:"true",base:"http://127.0.0.1:5000/api/v1/platform"};
  const body={requestRevision:1,subscriptionRevision:2,response:"Approved at next renewal"};
  assert.ok(platformTarget(path,"POST",env));
  assert.equal(platformTarget(path,"POST",{...env,writes:"false"}),null);
  assert.equal(platformTarget([...path,"extra"],"POST",env),null);
  assert.equal(platformTarget(["shops","a","billing-requests","request-1","settle"],"POST",env),null);
  assert.equal(validBillingPlanApproval(body),true);
  for(const invalid of [
    {...body,planVersionId:"foreign"},
    {...body,requestRevision:0},
    {...body,subscriptionRevision:"2"},
    {...body,response:"no"},
    {...body,response:"x".repeat(1001)},
    {...body,paid:true},
  ])assert.equal(validBillingPlanApproval(invalid),false);
});
test("billing view rejects foreign records and impossible balances", () => {
  const v = {
    targetTenantId: "a",
    currency: "BDT",
    merchantConfigured: true,
    subscriptionRevision: 1,
    historyWindow: 50,
    invoices: [],
    payments: [],
    entries: [],
    credits: [],
    eligiblePlans: [],
  };
  assert.ok(validBillingView(v, "a"));
  assert.equal(validBillingView(v, "b"), false);
  assert.equal(
    validBillingView(
      {
        ...v,
        entries: [
          {
            id: "entry",
            targetTenantId: "b",
            currency: "BDT",
            amountMinor: 100,
            kind: "VERIFY",
            reason: "Reviewed",
          },
        ],
      },
      "a",
    ),
    false,
  );
});
test("billing view accepts only unique, valid pending add-ons for invoice selection", () => {
  const base = {
    targetTenantId: "a", currency: "BDT", merchantConfigured: true,
    subscriptionRevision: 1, historyWindow: 50, invoices: [], payments: [],
    entries: [], credits: [], eligiblePlans: [],
  };
  const grant = { id: "grant-1", snapshot: { name: "Extra branch", price: "150.00" } };
  assert.equal(validBillingView({ ...base, pendingAddons: [grant] }, "a"), true);
  for (const pendingAddons of [
    [grant, grant],
    [{ ...grant, id: "../foreign" }],
    [{ ...grant, snapshot: { ...grant.snapshot, price: "1e4" } }],
    [{ ...grant, snapshot: { ...grant.snapshot, name: "  " } }],
    [{ ...grant, snapshot: null }],
    { id: "grant-1" },
  ])
    assert.equal(validBillingView({ ...base, pendingAddons }, "a"), false);
});

test("paid renewal settlement availability follows invoiced service boundary", () => {
  const periodStart = "2026-12-22T06:17:32.000Z";
  const row = { purpose: "RENEWAL", state: "PAID", settled: false, snapshot: { periodStart } };
  const before = Date.parse("2026-11-29T00:00:00.000Z");
  const date = renewalSettlementAvailableAt(row, before);
  assert.equal(date?.toISOString(), periodStart);
  assert.equal(new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }).format(date), "22 Dec 2026");
  assert.equal(renewalSettlementAvailableAt(row, Date.parse(periodStart)), null);
  assert.equal(renewalSettlementAvailableAt({ ...row, purpose: "CURRENT" }, before), null);
  assert.equal(renewalSettlementAvailableAt({ ...row, settled: true }, before), null);
  assert.equal(renewalSettlementAvailableAt({ ...row, state: "ISSUED" }, before), null);
  assert.equal(renewalSettlementAvailableAt({ ...row, snapshot: { periodStart: "not-a-date" } }, before), null);
});
