# Pharmacy POS + Purchase — approved UI/UX specification

Approved by the shop owner on 2026-11-30. Design direction: blend POS mockups 1 (clean light cashier), 2 (compact dark list) and 3 (smart payment), plus all three Purchase mockups (list, medicine picker, payment/receive). The mockups are concepts; business calculations, tax and ledger values must come from validated application state.

## POS — cashier-first screen

- Preserve the familiar two-column layout. Desktop: ~65% catalog left, persistent current sale/cart right (~35%). On narrow screens, the cart becomes an accessible slide-over with a sticky item-count and total bar.
- Default shop cashier focus mode/fullscreen experience, with accessible exit. Do not replace or drop the existing POS workspace, active filters, barcode flow, scanner, customer lookup, calculator or hold/resume.
- Search by medicine name, generic, strength and exact barcode. Keep input focused after successful add/scan and after receipt close. Keyboard navigation supports search, selection and checkout.
- Card and compact list views share the same state; persist the user's view preference. Show stock, branch-relevant batch availability, price and an unambiguous `In Cart × N` label. Details are available without accidentally adding a product. Never sell unavailable/expired stock. Support choosing another valid batch.
- Keep cart visible on desktop, with quantity steppers, batch selector, removal/undo and item-wise discount. Discount must support percentage and fixed amount after future policy/test updates. Show Subtotal, Item Discount, Sale Discount, VAT and Grand Total; VAT is sourced from settings and not freely edited on POS.
- Primary fast path: `Quick Cash Checkout` preselects the branch/user preferred Cash account and exact outstanding amount, then allows a final review/Complete Sale. A true one-step sale can only be enabled after explicit product/permission/reconciliation tests.
- Full checkout: Cash, bank/card, MFS, split, customer due and pending drafts. Positive money movements require an active valid account. Store user+branch+payment-method preferred account, verify it still exists/is active, and allow Change. No cross-branch preference leakage.
- A zero-opening-balance register can receive sales. Registered customer is required for due sale; walk-in requires full payment. Save Pending does not move stock or money.
- After successful Complete Sale: persist exactly once, generate the correct branded receipt and request print; closing/canceling the print dialog MUST NOT cancel the saved sale. Return to a clean POS with search focused and reprint available from sales history. Do not clear an unsaved cart on network failure.

## Purchase — three approved screens

1. **List workbench**: compact sortable table on desktop and cards on mobile. PO, date, supplier, item count, total, paid, supplier due, stock status, payment status and actions. Search PO/supplier/note; filter by date/supplier/status and export. Never confuse `Received` (stock) with `Paid` (money).
2. **Medicine selection**: supplier/branch/reference context above a split pane. Search medicine/generic/barcode on left, selected editable batch lines on right. Search results show `Add`, `Added × N` or `Add batch`. Same medicine can have multiple distinct batches; same medicine + same batch should be edited/merged rather than silently duplicated. Auto-fill Unit, Purchase Cost, Selling Price and MRP; require valid Batch, Expiry and positive quantity. Keep search focus and show confirmation/undo.
3. **Review & receive**: final item/amount validation, then `Pay Later`, `Partial` or `Pay Full` settlement. Paid Now = ৳0 shows Supplier Due and requires no payment account or register. Pay Later + Receive Stock records payable stock without cash movement. Positive Paid Now reveals and validates account/method, with preferred account and Change option. `Save Pending` never adds stock; `Receive Stock` adds stock once.

## Accounting invariants (P0)

- Receiving purchased goods is NOT a cash payment. Post inventory and supplier payable separately from account outflow.
- On purchase creation, cash-register expense changes only by actual cash paid at that event, not by full PO total or gross amount before discount.
- Pending purchase -> Received must never increment register cash expense again if money was already posted.
- Subsequent supplier payment creates one money-out ledger entry and reduces supplier due by that amount. No negative available cash unless an authorized overdraft policy explicitly allows it.
- Enforce tenant/branch/account ownership server-side. Handle retries idempotently and test reports reconciliation.

## Acceptance checks

- Add one medicine, add it again, add another valid batch; badges and totals remain correct in card/list/mobile modes.
- Cash sale 1 × Paracetamol 500mg @ ৳10: Complete Sale -> auto-print -> Print/Cancel -> empty POS/search focus. Sales receipt, stock and finance reconcile.
- Changing payment method selects the correct saved account for this user and branch, without silently switching to a different payment method/account.
- Purchase total ৳5,000 / paid ৳0: Receive Stock -> supplier due ৳5,000; account and cash register unchanged.
- Purchase total ৳5,000 / paid ৳2,000: supplier due ৳3,000, account outflow ৳2,000 exactly once; receiving pending PO doesn't duplicate expense.
- Validate required batch/expiry, inactive account, insufficient funds, branch switch, failed request/retry, cash register closed with cash payment, dark/light contrast, keyboard focus and responsive layouts.

## Implementation status

Initial PRs are deliberately drafts and must not be merged/deployed until typecheck, CI, financial integration and live UAT pass.
- Frontend PR #79: selection badges, per-branch account preferences, quick cash checkout prefill, zero-paid purchase front-end handling.
- Backend PR #36: credit purchase receive without register and remove purchase-receive expense double count.
- Still to deliver: full Purchase table/list redesign, sticky selected-item editor, detailed Pay Later/Partial/Full presets, persistent desktop cart and polished responsive dark/light screens.
