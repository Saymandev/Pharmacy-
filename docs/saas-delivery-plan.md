# SaaS delivery plan

Updated: 22 November 2026. This is the execution order following the user's
correction that UI work has not met the requested design standard. It supersedes
the follow-up order in `saas-ui-feature-review-20261122.md`. Continue using the
existing SaaS-018–029 feature requirements; do not create duplicate requirements.

## Honest starting point

The previous delivery added dashboard styling, chart accessibility and a global
billing-request inbox. Those code and local test results remain valid. They do
not establish completion or user acceptance of the full redesign. Full UI
redesign, hosted acceptance and several platform features remain open.

## Product decisions

- Resolve the authorized shop and branch after authentication. Reuse a valid
  remembered/home branch; an explicit choice is needed when no valid branch is
  available. Do not describe the current code as forcing a branch choice on every
  sign-in.
- Dashboard displays the current branch as information, not as another picker.
  Branch changes belong in **Settings only**. Remove the clickable sidebar branch
  switcher and repeated page toolbar change actions. Preserve a clear initial
  branch-selection recovery path for users without a valid branch.
- Keep compact page headings and toolbars. Preserve room for actual working data
  on laptop screens. One primary action per workflow, explicit secondary/danger
  actions, predictable close/back behaviour, and no redundant confirmation step.
- Keep the pharmacy brand and tenant palette support. Use the first two real
  dashboard implementations as the visual reference for the remaining pages.
  Deliver browser screenshots with the reference, rather than treating a list of
  CSS changes as proof of an attractive design.
- Keep business calculations, tenant isolation, permissions and safe retries.
  A UI control must not imply that an unimplemented backend feature exists.

## Execution order

| Order | Work package | Concrete scope | Completion evidence | Status |
| --- | --- | --- | --- | --- |
| 1 | Navigation and design foundation | Settings-only branch change; compact shell; actual reusable button variants, field/label/error layouts, custom select/action menu, filter popover, modal/drawer and table patterns. Inventory existing equivalents before adding another component. | Branch selection/recovery and Settings change work; no repeated selectors; representative form/filter/modal/table demonstrated in desktop/mobile and both themes. | Planned; existing styling is partial |
| 2 | Super Admin redesign | Finish Overview first, then Shops/detail, Plans/editor, Subscriptions, Billing inbox/existing billing controls, Add-ons, Themes/templates and Audit, one section at a time. Include all dialogs, actions, filters, empty/error/loading states and Banglish copy. | Each section has an explicit before/after browser capture and functional/permission checks; no raw implementation names or giant stacked forms. | Partial; full visual acceptance open |
| 3 | Shop dashboard and modules | Finish Dashboard with the same design standard, then POS/cart/checkout/receipt, catalog/inventory/purchases/suppliers, sales/customers/register/reports, team/HR/settings/media. Record missing navigation/API coverage as feature work. | Branch-correct real workflows, keyboard use and small laptop/mobile layouts. Clearly identify unavailable data rather than inserting fake totals. | Partial; page-by-page audit open |
| 4 | Global billing and reconciliation | Cross-shop invoices, verified/pending/rejected/reversed payments, allocations, unapplied funds, credits/refunds and reconciliation queues. Reuse authoritative ledger calculations and existing guarded commands. | Partial payment, overpayment, prior balances, rejection/reversal/refund and duplicate retry reconcile across directory, detail and ledger. | Request inbox delivered; other directories open |
| 5 | Remaining platform features | Operator/capability management, timed audited support access, lifecycle archive/export/retention, platform notification delivery and operations; remaining theme/receipt compatibility. Configure gateway integration only against a selected provider and stated requirements. | Track API, UI, authorization, audit, tests and deployment acceptance separately against existing requirement IDs. | Mixed foundation; listed product gaps open |
| 6 | Release verification | Combined platform and shop workflows on the deployed versions, responsive/theme/language/keyboard checks, print/PDF and accounting/isolation regression. | Local checks plus recorded hosted UAT; resolve failures before marking affected requirements complete. | Open |

## How work will be tracked

For each page or feature, keep: current problem, intended layout/behaviour,
backend/API dependency, acceptance criteria, status, verification evidence and
commit. Use **Planned → In progress → Locally verified → Deployed/UAT verified**.
Do not mark everything complete because an endpoint exists or a build passes.

Finish a bounded work package before switching to the next. If a backend gap
blocks that package, implement and verify that dependency within the same package
or record the exact blocker. Do not silently replace UI work with another billing
feature. Publish tested code to main and provide the actual commit; deployment is
performed by the user. No repeated confirmation is required for routine work
already authorized in this conversation.

The immediate next implementation is **package 1**, followed by the actual
Super Admin Overview and Shop Dashboard design reference. Global invoice/payment
reconciliation is not the immediate next task.
