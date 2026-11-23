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
- Keep the pharmacy brand and tenant palette support. Use Super Admin Overview
  as the visual reference for the Super Admin pages. Adapt the Shop Dashboard
  reference after the Super Admin sequence.
  Deliver browser screenshots with the reference, rather than treating a list of
  CSS changes as proof of an attractive design.
- Keep business calculations, tenant isolation, permissions and safe retries.
  A UI control must not imply that an unimplemented backend feature exists.

## Execution order

The user's latest decision is to finish **Super Admin page by page**, then
**Shop workspace page by page**. On each page, complete design, agreed missing
functionality/API integration, theme, responsiveness and language together.

The authoritative ordered roster and per-page completion gate are maintained in
[the page delivery checklist](page-delivery-checklist.md). Shared component work
is part of the page being delivered, not a reason to jump between applications.
Global invoice/payment reconciliation belongs to the Super Admin Billing page;
it does not replace the current Overview or Shops redesign work.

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

Current implementation is tracked on the authoritative page checklist, including
the expanded owner transfer, expiry and invitation acceptance checks. Continue
through the Super Admin roster before beginning Shop Dashboard. Shared
server contracts for these workflows are dependencies of their first affected
page and are verified again at the Shop entry points.
