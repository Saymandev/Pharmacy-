# Shop Owner navigation and dashboard audit — 2026-11-22

## Failure analysis

The legacy `/dashboard` renders a complete business overview, but is bound to the legacy session and branch API. SaaS sign-in routes through `/workspace` to `/shops` and its tenant-scoped BFF. Mounting the legacy dashboard there would bypass the shop-specific report transport and expose the wrong data scope. The previous SaaS implementation instead introduced a superficial dashboard (branch/seat counts) followed by **every module on one page**, with sidebar anchors that only scrolled. Shop selection was also repeated above and below that workspace.

## Updated user journey

1. Authentication still validates the account and resolves platform vs shop membership.
2. A shop choice is recalled per user across sign-ins **only as a hint**. The current membership and workspace bootstrap must be verified by the backend before anything opens.
3. When a shop is verified, its switcher lives in the top bar. The membership list stays closed until the user chooses it.
4. The first workspace view is a real dashboard. Its reports and inventory totals use the tenant/branch-scoped BFF with strict response validation and no legacy global API fallback.
5. The sidebar changes the active view; it does not scroll through one huge page. The mobile menu opens and closes independently.

## Original design restoration (follow-up)

The first replacement dashboard was functionally scoped but did **not** restore the customer's pre-SaaS visual design. The next revision uses the existing legacy `AppShell`/ `Overview` visual system as the exact layout reference, without mounting its legacy session or business APIs:

- Full-height branded pharmacy sidebar, collapsible on desktop and toggled from the top bar on small screens, with the original navigation row styles and footer.
- Original sticky top bar, breadcrumb, language/theme controls, account/profile dropdown, and a compact verified current-shop switcher.
- Original Dashboard greeting and branch/date chips, four KPI cards, quick action row, seven daily sales/purchase bar columns, inventory pulse, and the cash-style bottom card.
- SaaS-only modules remain distinct sidebar views and continue to use tenant-scoped BFF permissions, contracts and transactional dialogs.
- The seven-day columns query and validate one daily tenant report each; no aggregate-week figure is falsely spread across individual days.
- The old Low Stock count cannot be trusted without a scoped backend threshold contract: show the verified Out of Stock count instead. The bottom cash-shaped card displays verified Net Collections, not a fabricated all-registers cash balance.

## Module audit

| Area | Before | After | Notes |
| --- | --- | --- | --- |
| Dashboard | Branch, seat, quick-link placeholders | Verified daily sales, purchases, collections, dues; seven-day sales/purchases comparison; inventory counts and expiry watch | Missing permission and API failure are explicit, not zero-valued stand-ins |
| Shop selection | Full list and selected banner persisted around workspace | Compact current-shop switcher, verified remembered choice | No authorization stored in browser |
| Navigation | In-page anchors | One active module at a time | Permission and subscription gates retained |
| Catalog, Inventory, Stock history | Combined inline tabs far down page | Independent sidebar entries with matching starting tab | Existing search, filters, details and write dialogs retained |
| Purchases & suppliers | Buttons buried below catalog | Purchase view with actions for purchase history, new purchase and suppliers | Existing purchase/return/payment flows retained |
| POS, Sales, Customers, Register | Launch buttons inside giant home page | Dedicated workspace views with existing guarded workflows | Transaction dialogs remain intact to preserve draft/retry safety |
| Reports, HR, Team, Billing, Media | Unstructured shortcuts inside home page | Dedicated permission-scoped entries | Existing detailed workflows retained |
| Theme & templates | Visible under every dashboard | Settings only | Publication/version history preserved |
| Responsive navigation | Stacked anchor menu | Scrollable vertical sidebar on desktop; toggle on small screens | Keyboard/ARIA-current controls |

## Boundaries and follow-up candidates

- The old non-SaaS `/dashboard` has a daily seven-day graph and legacy stock-low alerts. The SaaS BFF currently exposes strictly scoped pharmacy summary and paged inventory endpoints, **not** equivalent validated daily graph, cost-of-goods/profit or low-stock-alert series. The new SaaS dashboard uses the available accurate data and does not label purchases as profit. A backend contract is needed for an exact daily graph, profit and low-stock KPI.
- POS, customer, sales, finance, HR and other transaction-heavy modules currently retain their existing modal workflows inside dedicated module views. Rebuilding those transaction forms as fully inline pages requires a separate interaction and keyboard/focus regression pass.
- The old non-SaaS application shell remains on its legacy routes. No tenant-scoped dashboard path calls those routes.

## Verification

- TypeScript/production build, ESLint, and all 262 unit tests completed locally.
- Mandatory CI now covers Shop Owner customization as well as dashboard report, catalog, POS and sales navigation browser flows. See its actual status before merging or deploying.
- The local dynamic-port Chromium integration runner cannot start in this execution sandbox; do not count its timeout as a pass.

