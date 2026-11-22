# SaaS UI and feature review — 22 November 2026

Execution order and visual completion criteria have been superseded by
[the delivery plan](saas-delivery-plan.md) following the user's design review.
The implementation and test evidence below does not establish full redesign
acceptance.

Pulled backend `be70b54` and frontend `c87f08c` from their main branches before
making this change. This review supersedes the implementation-status columns in
the 19 November baseline, without closing the agreed SaaS-018–029 requirements.

## Delivered in this change

- A shared SaaS presentation layer for platform and shop surfaces, using existing
  theme/palette tokens. Compact dashboard metrics, distinct accents, readable
  text, consistent buttons, form labels, tabs, tables, popovers and dialog frames.
  No global brand override or external font dependency.
- Platform overview has a verified attention panel for provisioning, subscription
  recovery and owner billing requests. Counts come from the complete authorized
  overview response. Its links open the appropriate management section; these
  links do not themselves make a billing or security change.
- Subscription health has a proportional state strip with readable counts.
  Both dashboards expose chart values in an expandable semantic table for
  keyboard, touch and assistive technology, rather than relying on hover titles.
- Shop quick actions include sales/dues and an inventory link. Financial metrics
  retain cents. Negative net sales/purchases after returns are drawn below a zero
  line. The outstanding-due label now correctly covers **all branch invoices**,
  matching the backend's `outstandingAtEnd`, rather than claiming today's only.
- Billing has a new cross-shop request inbox: server search, status/type filters,
  Open/Under review shortcuts, complete pagination, explicit loading/error/empty
  states, and links to the correct existing shop billing controls. Mobile tables
  become cards. A request resolution is not payment verification or settlement.
- The directory's browser contract rejects unexpected private payloads and stale,
  duplicate or malformed records. The endpoint independently requires active
  platform billing-read and shop-read permissions and rejects tenant headers.

## Current coverage and remaining work

| Area | Implemented in current code | Still open |
| --- | --- | --- |
| Platform shell/overview | Responsive vertical navigation, collapsed/drawer modes, account menu, capability-controlled sections, real summary and attention counts | Release acceptance on hosted accounts |
| Shop lifecycle/profile | Intake, owner invitation/provision/activation, suspend/resume, display-name/contact history, owner-access and consented owner-transfer workflows | Archive/export/retention workflow and release UAT |
| Commercial agreements | Public/dedicated immutable versions, plan editor, global subscriptions, change/cancel/renew/extension, paid settlement controls | Global invoice/payment/credit/refund reconciliation directories; configurable currencies beyond current BDT contract |
| Billing requests | Global inbox plus existing per-shop proof, quote and review controls | Consolidated invoice/payment workspaces; request selection still opens shop-level billing before an individual review |
| Add-ons | Catalog APIs and per-shop grant/usage/effective limits | Fully dedicated catalog navigation/editor rather than selecting a shop first |
| Platform operators/support | Explicit operator capabilities and restricted platform database role | Operator management screens/APIs and time-limited, revocable, audited support grants |
| Theme/templates | Platform versioned catalog/eligibility, shop publish/restore, presets and tenant palette consumption; backend enforcement now exists | Full historical receipt/PDF compatibility and deployment acceptance; arbitrary visual template designer is not implemented |
| Notifications/operations | Tenant notifications and owner-transfer notice/realtime workflows | Platform billing/expiry delivery outbox, failed-job/reconciliation monitoring |
| Gateway | Provider-neutral/sandbox foundations and manual billing | Actual configured provider wiring, signed-event sandbox and operational acceptance |
| Shop workspace | Dashboard and permission/subscription-gated catalog, inventory/history, POS, purchases, customers, sales, register, reports, HR, team, billing, media, settings | Page-by-page visual/keyboard UAT; some transaction workflows still use dialogs and must be checked individually |

This is a substantial UI and inbox delivery, **not a claim that all SaaS features
or every transaction modal is finished**. Follow-up order: invoice/payment
directories and reconciliation; operator/support management; operational outbox;
remaining module-specific UI and full release UAT. Reuse the existing requirement
IDs, and update completion only with evidence for the specific requirement.

## Verification and rollout

Use `npm test`, `npx tsc --noEmit`, scoped ESLint, production `npm run build`, and
the actual Next BFF browser runners:

- `node tests/run-platform-console-browser.cjs`
- `node tests/run-billing-request-directory-browser.cjs`
- `node tests/run-tenant-reports-browser.cjs`
- `node tests/run-billing-browser.cjs`
- `node tests/run-subscription-directory-browser.cjs`

Backend: build followed by `node scripts/run-platform-admin-tests.cjs`, which uses
disposable native PostgreSQL and the real restricted platform role. Fixture data
and screenshots are local synthetic data, not evidence of hosted-account UAT.
Actual commands/results are recorded with the delivery; a listed command alone
does not establish a pass.

Completed locally: 264/264 frontend unit tests, TypeScript, scoped source/test
ESLint and production Next build; 173/173 native PostgreSQL platform/isolation
tests and backend Prisma/TypeScript build. Actual Next BFF browser runs passed for
the console/plan dialog, global billing inbox, owner dashboard/report exports,
manual billing settlement/retries and global subscriptions. Captures cover
desktop, 390px mobile, light/dark and Bangla states. The dashboard regression also
checks signed negative-return bars, exact cents, accessible chart rows and that
KPI amounts escape the legacy blanket 13px paragraph rule.
The console and billing inbox also passed against `next start` using the final
production build. Shop sidebar settings now has a single entry instead of the
duplicated management/footer buttons. Hosted account UAT remains outstanding.

The expanded native suite initially exceeded its unchanged 120-second parent
deadline. Only its freshly created disposable PostgreSQL cluster now disables
durability disk flushes; the full suite subsequently passed in 53 seconds.
Application databases and deployment durability settings were not changed.

Deploy backend before frontend for the new global endpoint. This change adds no
schema migration, capability or environment flag. Previously pulled owner-transfer
and customization changes retain their own rollout requirements. Do not reset or
reseed the database, and do not reset credentials for these UI changes.
