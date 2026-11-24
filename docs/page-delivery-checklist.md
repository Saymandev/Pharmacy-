# Page-by-page delivery checklist

Order agreed with the user: **finish Super Admin pages first; then Shop pages**.
Each page includes its own UI, agreed missing backend/API functionality, dialogs,
table/actions, filters, keyboard use, theme, responsive layout and language. Do
not postpone these to an undefined final polish stage or mark all pages complete
because shared CSS changed. Existing SaaS-018–029 requirements remain the feature
source; this checklist tracks delivery, not a duplicate requirements project.

Status meanings: Planned → In progress → Locally verified → Deployed/UAT verified.
User deployment and hosted verification are separate from local fixture evidence.

## Super Admin

| Order | Page/workspace | Included workflows | Status |
| --- | --- | --- | --- |
| 1 | Overview | Real totals, date/number localization, trend, actionable filtered drilldowns, pending queues, renewal/security states, add-shop entry, loading/empty/error/denied states | Locally verified; hosted UAT pending — [evidence](overview-page-verification.md) |
| 2 | Shops directory & detail | Search/status/pagination, focused detail sections, onboarding, contact/name, invitation/provision/activation, owner access/transfer, security controls and all related dialogs | Locally verified; hosted UAT pending — [evidence](shops-page-verification.md) |
| 3 | Plans & dedicated agreements | Catalog, draft/edit/clone, eligible shops, module/limit controls, preview/publish/retire and all confirmations | Locally verified through Next BFF; hosted UAT pending — [evidence](plans-page-verification.md) |
| 4 | Subscriptions | Directory, status/expiry filters, snapshot/history, assignment/change/renew/cancel/extend and guarded settlement links | Locally verified; hosted UAT pending — [evidence](subscriptions-page-verification.md) |
| 5 | Billing & reconciliation | Finish inbox; global invoice/payment/credit/refund/allocation queues, proof review, documents and authoritative reconciliation | Locally verified; hosted UAT pending — [evidence](billing-page-verification.md) |
| 6 | Add-ons & usage | Dedicated catalog/version workflow, shop grant/usage/limit detail and safe actions | Locally verified; hosted UAT pending — [evidence](addons-page-verification.md) |
| 7 | Themes & templates | Platform catalog, audience/eligibility, versions, preview/publish/retire and shop compatibility | Locally verified; hosted UAT pending — [evidence](themes-page-verification.md) |
| 8 | Security activity | Global audit browsing/filtering, readable events and shop drilldowns | Locally verified; hosted UAT pending — [evidence](security-page-verification.md) |
| 9 | Platform access & support | Operator/capability lifecycle; platform user invitations and named roles; Global Super Admin lifecycle; timed, revocable and audited support grants | Locally verified; hosted UAT pending. Operators can inspect and recheck their permissions, including explicit Notifications read/manage status. The Chromium/Next BFF Notifications fixture verifies read-only queue access and missing manage status. The read-only operator directory lists operator IDs, access status and capabilities behind `platform:operators:read`. Scoped operator disable/re-enable uses a reason, fresh directory version, exact retry and atomic audit. Scoped permission editing shares the version and replay guards and records before/after permissions. Operators can delegate only capabilities they hold, excluding operator management. Authorized managers can add a scoped operator using an existing verified SaaS username and an audited permission selection. Shop detail includes timed and revocable read-only setup diagnostics with shop/operator binding and grant/view/revoke audits. Platform user invitations, reusable roles and Global Super Admin appointment have local API, database and browser evidence. Hosted operator management and support access UAT are pending. |
| 10 | Notifications & operations | Delivery/outbox, expiry/billing notices, targeted announcements and failure/recovery visibility | Locally verified; hosted UAT pending. Reminder and invitation outboxes and operations UI integrated and locally tested. Hosted queue read access has been observed. The UI reports whether automatic email delivery is enabled. Invoice-issued and invoice-settled notices use the same deduplicated outbox and show up in delivery history. Hosted email delivery and full expiry lifecycle verification remain open. |

### Shop announcements

Notifications & operations supports **Send announcement** for operators with
operations management and enabled platform writes. Preview and confirm all
active shops or a searched selection. The server resolves administrative
contacts, counts skipped shops and checks the same recipient snapshot at
confirmation. Exact retry queues one message per eligible shop. The existing
email worker and delivery history handle sending, retry and cancellation when
a shop or its contact changes. Sending requires configured platform email.

Hosted rollout applies `20261124_zzz_platform_announcements_expand`, then
`prisma/rollout/platform-announcements.sql` after the billing-notices rollout.
It reuses the existing platform email configuration. Locally verified with
PostgreSQL/API, a captured sender and the Chromium preview/queue flow. Hosted
email delivery remains pending.

### Platform user and role management

Complete the existing Platform access work package with these acceptance checks:

- **Invite platform user** from Super Admin using name, email and role. Support
  existing verified identities and verified signup with user-set credentials.
  Track pending delivery, resend, expiry, revoke and acceptance. Bind acceptance
  to the intended email, apply the current authorized role exactly once, and
  audit the invitation and resulting access.
  **Locally verified implementation:** Platform access managers can issue and
  revoke a 48-hour invitation. A verified existing account may sign in, or the
  recipient may verify their email and register using the existing member
  verification sender. The recipient reviews the scoped permissions and
  explicitly accepts. Signup grants no platform access. Acceptance rechecks
  current issuer permissions, records one audit event and excludes
  `platform:operators:manage` from invite grants. Automatic delivery uses the invitation outbox when configured. Manual link sharing remains available. Role assignment and Global Super Admin appointment are verified below.
  Hosted rollout requires ordered expansion
  `20261123_zzzzzzzzz_platform_operator_invitation_expand`, then
  `prisma/rollout/platform-operator-invitation.sql` after operator creation and
  identity rollouts. Apply `prisma/rollout/platform-operator-registration.sql`
  after member registration to enable signup with the existing sender.
  Hosted acceptance and email delivery are pending.
- **Create reusable platform roles**, assign, edit and retire them from Platform
  access. Show effective permissions. Recheck delegation on the server and
  propagate changes or revocation to existing access and in-flight invitations.
  Preserve scoped operator grants during rollout and prevent cross-tenant access.
  **Locally verified implementation:** Authorized managers can create, edit,
  assign, remove and retire named scoped roles in Platform access. Assigning a
  role replaces that operator's permissions. Permission edits update attached
  operators atomically and invalidate pending invitations bound to the changed
  permission set. Recipients must review a new invitation before accepting new
  permissions. Retiring a role clears its assigned permissions and revokes
  pending invitations. Unassigned operators retain their direct grants during
  rollout. The permission view shows the current effective grants.
  PostgreSQL/API checks cover role assignment, direct edit rejection, scoped
  invitation acceptance, revision propagation, invalidation and retirement.
  The Chromium fixture exercises role creation, assignment and invitation
  review through the Next BFF. For hosted rollout apply
  `20261124_platform_roles_expand` then `prisma/rollout/platform-roles.sql`
  after operator capabilities and invitation rollouts. Hosted UAT is pending.
- **Global Super Admin** is an explicit platform role with a separate, audited
  appointment flow. Protect the last active administrator. Reconcile verified
  existing administrators safely and do not infer global authority from a shop
  role label or automatically upgrade scoped operators. New platform features
  must not require per-user SQL grants for this role.
  **Locally verified implementation:** A marked Global Super Admin can appoint
  another active, verified platform operator from Platform access with their
  current password, a reason and the current directory version. A bound
  reusable role must be removed before appointment. Removal restores the
  operator’s direct permissions from before appointment. The database protects
  the last active administrator from operator disable, removal or account
  deactivation. Native PostgreSQL and identity HTTP tests cover scoped actor
  denial, password confirmation, stale records, capability restoration and audit.
  Chromium covers appointment and removal through the real Next BFF.
  For hosted rollout apply `20261124_z_global_super_admin_expand`, then
  `prisma/rollout/global-super-admin.sql` after roles and identity rollouts.
  Bootstrap the first administrator once by setting
  `SAAS_BOOTSTRAP_GLOBAL_OPERATOR_ID` to the reviewed existing verified
  operator ID when running `npm run migration:run` from the backend image.
  Remove the one-time value after bootstrap. Subsequent migration runs sync
  the full capability catalog only for explicitly marked administrators.
  Hosted bootstrap and appointment UAT are pending.
- Complete local API, database and browser checks before reporting code done.
  Track hosted UAT separately. Deliver alongside billing notices, expiry
  enforcement, owner self-service transfer and invitation work before moving to
  the Shop Dashboard page sequence.

Provider-specific automatic payment work requires an identified provider and
merchant configuration. Do not invent that configuration or represent the
existing manual-payment flow as a live gateway integration.

## Shop workspace — after Super Admin

Complete and verify one page at a time in the order below. Audit its existing
workflows and API first, implement missing backend behavior, then polish the
page's layout, buttons, filters and feedback. Verify English and Banglish,
light and dark themes, and compact desktop and touch layouts. Close each page
with local API/database and browser evidence, a production build, checklist
status and tested pushes as needed. Track hosted UAT separately.


Shop page acceptance checks:

- Finish missing workflows and supporting APIs, including theme and language
  behavior. Check English and Banglish labels, validation, warnings and empty,
  loading, error and permission states in both light and dark themes.
- Use a compact, responsive layout with a clear primary action and grouped
  secondary actions. Check inputs for labels, keyboard focus, sizing and
  validation feedback across desktop and mobile.
- Keep dialogs inside the viewport with reachable controls and internal scrolling
  where needed. Anchor filter popups to their trigger, keep them inside the
  viewport and verify outside-click, Escape, close control and nested selects.

| Order | Page/workspace | Included workflows | Status |
| --- | --- | --- | --- |
| 1 | Dashboard & navigation | Same design standard, verified branch context, useful quick actions, accurate metrics/chart; working branch display and changes only in Settings, with valid initial-selection recovery; top bar retains shop switcher and Profile with one Theme and Language control each in Profile | Locally verified for navigation, Settings-only branch controls, branch-scoped Low stock and subscription status; hosted UAT pending |
| 2 | POS | Keep Card grid and compact List view without table headers. Show name, stock, price and Add, with distinct item backgrounds in both themes. Fit the full browser viewport with Cart, Checkout and Exit visible and no outer horizontal overflow. Explain cart discard in a focused confirmation with clear keep/discard actions. Place anchored Filters beside search. Audit keyboard search, cart/batch/quantity, checkout/payment/discount/VAT, hold/resume, receipts and duplicate-safe retry. | Locally verified for catalog views, filters, keyboard cart, checkout, retry, receipt and pending sale completion; hosted UAT pending |
| 3 | Medicine catalog & masters | Search/filter/actions, add/edit/import and catalog-setting forms | Locally verified through Chromium and the Next BFF for anchored filters, reference search, add/edit, import and bulk prices; hosted UAT pending |
| 4 | Inventory & stock history | Branch stock, batch adjustments, transfer/history/filter and related forms | Locally verified through Chromium and the Next BFF for opening stock, adjustments, transfer, movement history, scoped filters and mobile dark layout; hosted UAT pending |
| 5 | Purchases & suppliers | Purchase/receive/pay, returns/refunds, supplier search/profile/forms and history | Locally verified through Chromium and the Next BFF for purchase/receive, supplier payment, returns/refunds, anchored filters and mobile layouts; hosted UAT pending |
| 6 | Sales & customers | Invoice details, prior dues, payment collection, returns, customer/advance ledger and receipts | Locally verified through Chromium and the Next BFF for sales, customers, pending completion, sale returns and mobile themes; hosted UAT pending |
| 7 | Finance & register | Accounts, ledger in/out, income/expense, register open/review/close and scoped balances; record any agreed missing SaaS navigation/API coverage | Locally verified. Chromium verified cash register, scoped ledger and balances, expense posting, account create/deactivate, manual transfer and withdrawal. PostgreSQL verified posting, account replay and account movements. Hosted UAT pending. |
| 8 | Reports | All agreed datasets, date/branch/search/filter, prior-dues accounting, CSV/PDF/print and empty/failure states | Locally verified through Chromium and the Next BFF for the summary, six datasets, report-only branch changes, prior dues, CSV/PDF/print requests and mobile light/dark. Hosted UAT pending. |
| 9 | Team & HR | Actions, user/role/permission/invitation forms, setup/duty/attendance/leave workflows and all dialogs | Locally verified through Chromium and the Next BFF for role/member permissions, staff invitations, HR records, attendance, anchored filters and mobile dark/Banglish. Hosted UAT pending. |
| 10 | Communication, media & settings | Notifications and socket behaviour, media empty/upload states, shop preferences, single branch-change location, theme/template publish/restore and remaining agreed settings | Locally verified in Chromium and the Next BFF for durable inbox/read state, socket refresh, private media, Settings branch controls, publish/restore, billing proofs and delegated access. Hosted UAT pending. |

## Ownership, expiry and invitations within the existing work packages

These acceptance checks extend SaaS-019, SaaS-021, SaaS-025, SaaS-026 and SaaS-029.
They also apply to the existing Shop Team invitation work. Earlier locally
verified rows refer to the behavior tested at the time.

| Where to deliver | Verified baseline and remaining work |
| --- | --- |
| Shops, Platform access & support, Shop Team/Settings | Shop Settings opens an owner-to-owner transfer for an existing verified recipient. The holder of the exact invited account signs in and accepts, then the current owner reauthenticates to commit. The tenant-bound transaction writes a separate handover record, changes authority and memberships, and revokes previous sessions. A recipient without an account can register with an email code when the verification sender is configured. The account must then sign in and accept separately. Automatic delivery of the invitation link and hosted UAT remain open. Existing operator-mediated review records remain compatible. |
| Subscriptions, Notifications & operations, Shop Dashboard/Billing | Subscription state derives from contracted UTC dates. Existing entitlement and billing recovery gates have disposable PostgreSQL coverage. Expired/canceled historical Reports and the Shop renewal entry are implemented. Workspace renders the authoritative expiry/grace cutoff and revalidates automatically at the next boundary. Disposable PostgreSQL exercises active-socket invalidation and queued-job denial after expiry. Open workspaces refresh on content-free entitlement revision hints, including from expired billing-recovery sessions. Disposable DB/socket and Chromium transport fixtures verify state refresh and session revocation. Hosted expiry and settlement-refresh verification remain open. |
| Shops onboarding and Shop Team | Initial owner and team invitations have separate existing routes and acceptance screens. Initial owner explicit revoke and staff link replacement are locally verified with pending manual delivery. Staff verified signup has opt-in runtime wiring and local verification. Owner transfer uses a separate, account-bound invitation with a 48-hour window and a manual sharing fallback. Initial owner and transfer recipient verified signup use the existing opt-in verification email sender. Initial signup validates the current owner invitation and creates a roleless account. The user signs in to consent, and branch setup and subscription activation follow the existing workflow. The worker now delivers eligible invitation links when configured. Hosted delivery and acceptance remain open. |

1. Audit existing authority and data contracts before changing the UI. Record
   compatibility for in-flight operator-mediated transfer requests and whether
   expiry/outbox changes need a migration.
2. Implement the transfer recipient invitation before owner final confirmation.
   Current verified owner initiates and may cancel/revoke. Bind the invitation
   to a specific verified account/email. The recipient signs in or completes
   verified signup, explicitly accepts and returns to the transfer. The current
   owner then confirms with fresh password reauthentication. Normal transfer
   requires no Super Admin approval or execution. Atomically update ownership
   and memberships, revoke prior owner sessions, write immutable audit, and
   return exact-once results across lost responses, stale requests or races.
   Native PostgreSQL and the identity HTTP route exercise issue replay,
   recipient and tenant isolation, cancellation, fresh password confirmation,
   legacy-to-self-service authority, and old session revocation. The browser
   fixture exercises invitation, unrelated-account denial, recipient consent
   and final confirmation through the real Next BFF. Local verification
   passed 188 backend tests, 271 frontend unit tests, both builds, and English
   light / Bangla dark mobile checks at 390 px and 320 px, respectively.
   Hosted rollout requires backend ordered expansion
   `20261123_zzzzzz_owner_self_service_transfer_expand`, then
   `prisma/rollout/owner-self-service-transfer.sql` after the existing owner
   authority and identity rollouts. Reuses backend
   `SAAS_OWNER_PASSWORD_TRANSFER_ENABLED` and frontend
   `OWNER_PASSWORD_TRANSFER_ENABLED`. Hosted UAT is pending.
   For recipient signup, apply ordered expansion
   `20261123_zzzzzzz_owner_transfer_registration_expand`, then apply or rerun
   `prisma/rollout/owner-self-service-transfer.sql`. After the existing
   `prisma/rollout/member-registration.sql`, apply
   `prisma/rollout/owner-transfer-registration.sql`. Recipient signup reuses
   the existing member registration DB login, signing secret, sender address
   and Resend API key. It creates a verified login and binds it to the invite.
   Consent and authority stay unchanged until the recipient signs in and the
   current owner confirms. Local API verification uses a captured sender and
   browser verification uses a Next BFF fixture. Hosted email delivery is pending.
   For initial owner signup, apply ordered expansion
   `20261123_zzzzzzzz_initial_owner_registration_expand`, then
   `prisma/rollout/initial-owner-registration.sql` after the owner invitation
   and member registration rollouts. It uses the same verification sender.
   PostgreSQL and HTTP fixture checks verify that an invitation replaced after
   email delivery invalidates that code. Signup creates no membership, role or
   owner acceptance. The recipient signs in and accepts using the existing
   owner invitation page. Hosted email delivery and acceptance remain pending.
3. Apply the agreed end time and zero or configured grace to the server's
   authoritative entitlement state. After the cutoff, block new POS, purchase,
   stock and finance writes across API, socket and jobs. Keep authorized
   record/report/receipt read and export, billing and proof/renewal, logout and
   support access. Show state, local cutoff and Renew. Extend access only after
   authorized extension or verified settlement and recompute entitlement across
   session, cache and sockets. Cover trial, cancellation, security suspension,
   zero grace, linked settlement mismatch, idempotent retry and isolation.
   Schedule reminders and delivery retries in the notification outbox. The Shop
   billing view now presents the term and applicable grace cutoff in Asia/Dhaka.
   The renewal action opens the existing capability-gated billing flow. Historical
   report reads/exports use existing report permissions and backend `3388da3`.
   That route-policy change used the existing SQL function and needs no migration.
   Cloud verification covered 175 native PostgreSQL tests, the Shop billing
   browser flow with an expired fixture, scoped ESLint and production build.
4. Verify each invitation path independently. Initial shop owner onboarding,
   ownership transfer and team/staff each need issue/resend/revoke/expiry and
   accepted states, recipient account matching, sign-in/signup return, audit and
   notification evidence, single-use exact-once acceptance, and wrong-account,
   revoked and cross-tenant denial. Team grants must enforce role, branch and
   seat constraints at acceptance. Exclude raw tokens/passwords from logs and
   storage. Report pending delivery if email delivery is unconfigured. Initial
   owner revocation requires backend `93224f6` or later and the ordered
   `20261123_owner_invitation_revocation_expand` migration before the new UI.

## Completion gate for every page

1. Record current problems and expected user flow, including actual missing APIs.
2. Implement the page and necessary backend dependencies together. Reuse working
   shared controls; remove duplicate controls instead of creating parallel ones.
3. Verify real interactions, scoped permissions and safe errors/retries. Do not
   substitute local-only filtering for supported server filters.
4. Inspect actual browser captures on laptop, tablet and mobile; light/dark;
   English/Banglish. Check long labels/names and usable touch/focus targets.
5. Run relevant contract, integration, browser and production-build checks. Keep
   visual evidence as well as test results. Fix defects before moving on.
   Automatic link delivery covers initial owner, owner transfer, team member
   and platform operator invitations. The outbox deduplicates by invitation
   type and ID. The worker checks current status, expiry and source scope before
   each attempt. It rebuilds signed links only at delivery time and checks the
   stored hash. Platform operations shows enabled state and aggregate counts
   without exposing recipient details. The configured provider confirms a
   send request before a delivery is marked sent. An unconfigured deployment
   keeps the manual-sharing workflow.
   Hosted rollout requires ordered expansion
   `20261124_zz_invitation_email_outbox_expand` and
   `prisma/rollout/invitation-email-outbox.sql` after the source invitation
   and authority rollouts. Set `SAAS_INVITATION_EMAIL_ORIGIN` to the exact
   approved HTTPS frontend origin in `SAAS_CORS_ORIGINS` to opt in.
   The worker uses the existing `SAAS_PLATFORM_NOTIFICATIONS_ENABLED`,
   `SAAS_PLATFORM_NOTIFICATION_RESEND_API_KEY` and
   `SAAS_PLATFORM_NOTIFICATION_FROM` settings. Enabling it also queues
   eligible outstanding invitations. PostgreSQL and captured-provider fixtures
   test deduplication, revoked delivery cancellation, signed link reconstruction,
   and retry with the same provider key. Chromium verifies the status summary.
   Hosted delivery and UAT are pending.
6. Record exact commit, evidence and remaining deployment/UAT limitations. Push
   tested code to main. Do not claim hosted acceptance from synthetic screenshots.

Next page is Platform access & support. Shop dashboard work follows the Super Admin page
sequence.
