# Pharmacy SaaS report reconciliation

The Reports page is a read-only view of completed invoices and dated ledger events. Never infer historical receipts from mutable invoice `paidAmount` or today's account balance. The reporting API is scoped to the authorized tenant and branch and uses an inclusive **Asia/Dhaka** calendar period with an `asOf` cutoff.

## Recognition rules

| Event | Sales / purchases | Collections | Account movements | Due at cutoff |
| --- | --- | --- | --- | --- |
| Sale completed | Recognized on `Sale.completedAt` | Only its actual received tender is counted | Received tender only | Unpaid part remains |
| Old invoice due collected today | **No new sale today** | `previousDayDue` on today's `Transaction.createdAt` | Money in today | Reduces old due |
| Sale return completed today | Return value on `SaleReturn.completedAt`, even for an older sale | **Not** a refund unless money actually leaves | Only actual cash/bank/MFS refund posts out | Credit reduces due first |
| Sale refund paid today | No second return value | `refunds` on today's transaction date | Money out today | Must not reduce due again |
| Customer advance applied | No new cash receipt | `advanceApplied` separately; exclude from net collections | Earlier advance receipt remains on its original date | Applied amount settles invoice |
| Supplier payment today for old purchase | No new purchase today | Not a **customer** collection | Money out today (`purchase`) | Reduces supplier due |
| Purchase return / supplier refund | Return value on completion date | Not a **customer** refund | Money in only when supplier pays (`purchase-return`) | Credit or refund reconciles supplier balance |
| Transfer between owned accounts | No revenue / expense | Not a customer collection | Matching out/in transfer legs | No invoice change |
| Operational finance reversal | Original posting stays in original period | No customer collection | Reversal on actual journal date | No invoice change |

## Deterministic sample scenarios

Use a fresh test branch, matching account/register, no unrelated events, and an empty date window. Do not use production customer money.

1. **Previous-day due:** Nov 25 complete sale BDT 100, collect BDT 40, leave BDT 60 due. On Nov 26 collect BDT 20. Nov 25 sales stay BDT 100; Nov 26 **new sales BDT 0**, `previousDayDue` **BDT 20**, `net collections` BDT 20, remaining customer due BDT 40, and a BDT 20 inward account movement on Nov 26. Re-fetch Nov 25: its historical paid/due remains 40/60.
2. **Return reduces due, no refund:** Complete BDT 30 return against that invoice on Nov 26. Remaining due decreases from BDT 40 to BDT 10; Nov 26 `sales.returns` increases by BDT 30, `collections.refunds` remains BDT 0, and no outbound account movement is created for that return.
3. **Actual refund on a paid sale:** Fully pay a separate BDT 100 sale on Nov 25. On Nov 26 complete a BDT 20 return and refund BDT 20 to an account. Nov 26 records sale return BDT 20, collection refund BDT 20, and one outward account movement. It must **not** subtract BDT 20 again from customer due.
4. **Advance:** Receive BDT 15 advance on Nov 25 and apply BDT 15 to a sale completed Nov 26. `advanceApplied` for Nov 26 is BDT 15, but `collections.net` does not increase again; the actual account credit remains on Nov 25.
5. **Purchase return and supplier refund:** Complete an older settled purchase return on Nov 26, refund BDT 10 from the supplier on Nov 26. Period purchases returns increase, and an inward `purchase-return` movement appears on Nov 26; **customer collections stay unchanged**.
6. **Transfer:** Move BDT 25 between two accounts on Nov 26. Movement report contains paired outward/inward transfer legs; net cash across those accounts is zero and operational income/expense must not change.

## Reconciliation invariants

- `sales.netAfterReturns = sales.net − sales.returns` (can be negative when prior-period invoices are returned).
- `collections.net = sameDay + previousDayDue − refunds` (not profit and not the drawer/account closing balance).
- Invoice `paidAtEnd + dueReductionAtEnd + dueAtEnd = net` as reconstructed at the selected cutoff; this deliberately keeps original settlement distinct from later cash refund.
- `outstandingAtEnd` includes dues from **all earlier recognized invoices**, not only invoices completed inside the selected report period.
- Pending drafts do not create completed sales. Completing an old draft recognizes its sale **on completion day**.
- Exported CSV/PDF/print datasets must cover all matching rows, not just the visible page; above 5,000 rows request narrower filters rather than truncating silently.
- Backend queries, branch grants, receipts, refunds and reversals must be tested with exact IDs and timestamps. A frontend-only fixture is **not** live ledger acceptance.

## Current interpretation to verify at deployment

The staged tenant reporting service uses the document's *business date* for original operational income/expense rows, and the journal date for reversals. The account-movement report is the source for **actual** dated money movement. In particular, a late backdated income/expense needs an explicit reconciliation decision; it should never be silently treated as a receipt on the backdated day. Validate this with the finance owner before claiming period-close accounting certification.

Backend reference: `hamoodtechit/pharmacy-pos-backend` tenant report service and native `scripts/tenant-report.cases.cjs`; frontend contract tests: `tests/tenant-reports.test.mjs` and `npm run test:tenant-reports`.
