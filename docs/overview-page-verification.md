# Super Admin page 1 — Overview

Status: **Locally verified; deployment and hosted UAT pending.** This delivery
finishes the Overview work package against its defined scope. Other platform
pages retain their own open checklist entries. No hosted business data, payment,
owner access or deployment was changed during verification.

## User-facing result

- A rebuilt page layout: four focused capability-aware metrics, a daily growth
  chart with a readable data table, an attention queue, subscription health and
  security controls, recent shops and upcoming renewals. The health panel has a
  distinct presentation in both themes. Empty renewals use a compact notice.
- Active shops and pending setup open the appropriate **server-filtered** shop
  directory. Subscription status and seven-day renewal controls open the matching
  directory filters. Total shops resets prior directory filters.
- Billing opens the exact actionable group behind its count: OPEN plus
  ACKNOWLEDGED. The backend adds the `PENDING` query shortcut; persisted row
  statuses and payment/settlement rules are unchanged.
- Add shop is visible only with the existing create capability and enabled
  writes. Its existing guarded intake dialog now mounts outside the shop-only
  section so it can open from Overview; successful intake opens the saved shop.
- All displayed counts, dates and timestamps use the selected English/Bangla
  locale with Asia/Dhaka dates. New copy has Banglish translations.
- Invalid/private response fields, impossible totals, duplicate/out-of-range
  series or renewal rows fail closed. Failed/revoked reads show a retry state
  without leaving the old metrics visible. Unavailable read capabilities show
  explicit unavailable states rather than fabricated zero totals.

The page uses the existing safe platform Overview projection. It does not invent
revenue, pharmacy sales, register balances or an automatic payment gateway.

## Verification completed

- Backend Prisma/TypeScript build and **173/173** native PostgreSQL platform/
  isolation tests, including combined pending-request filtering.
- Frontend **267/267** unit tests, including overview contract/privacy/date tests;
  TypeScript, scoped ESLint and production Next build.
- Actual Next BFF browser flows against the production build: overview periods,
  metric/status/renewal/billing drilldowns, create-dialog entry/cancel, loading,
  empty, limited-read, malformed-response, denied-read and retry states.
- Actual responsive capture/checks at desktop 1366px, tablet/laptop 768/820/1024px
  and mobile 320/390px, with Bangla, dark/light, vertical mobile navigation,
  keyboard-operated custom select and plan-dialog regression checks.
- Production BFF regressions passed for the billing inbox (including combined
  pending status), subscriptions and onboarding exact-key/uncertain-save guards.

Local synthetic captures are under `outputs/platform-overview-page/` beside the
repositories: `overview-desktop.png`, `overview-mobile-viewport.png`,
`overview-mobile-bangla-dark.png`, and `overview-empty.png`. These demonstrate
local rendering and are not screenshots of hosted account data.

## Rollout and next page

Deploy backend before frontend for the new `PENDING` query group. No new
environment variable, schema migration, permission grant, seed or password reset
is required for this change. Previously pulled features keep their own rollout
requirements.

Next: **Shops directory & detail** — audit directory search/filter/pagination,
compact layout and actions, then every detail section and onboarding/contact/
owner/security dialog, with backend gaps, themes, responsive states and language
included in that same page package. Shop Dashboard follows the Super Admin roster.
