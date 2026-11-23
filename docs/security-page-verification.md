# Security activity verification

Cloud verification on 23 November 2026 used backend `fe4ef03` or later.
The directory filters by event, exact shop ID and inclusive Dhaka calendar
dates. Server authorization and result projection remain unchanged. Operators
with shop access can open the matching shop detail.

- The native disposable PostgreSQL suite passed 177 tests. Audit filters
  covered action, shop, local date boundaries and malformed queries. Owner
  revocation covered target binding, exact-key replay and the audit receipt.
- Chromium used the actual Next BFF with synthetic HTTP upstreams. It
  verified anchored filter dismissal, nested selection, date request,
  filtered results and drilldown. Desktop and dark mobile captures were
  inspected. The existing suspend/resume and revoked-capability flows passed.
- Separate browser runs verified initial-owner issue, revoke, replacement,
  wrong-account denial and acceptance retry, and staff link replacement,
  revocation and branch-scoped acceptance. Frontend build and scoped ESLint passed.

Apply `20261123_owner_invitation_revocation_expand` through the backend's
ordered migration runner before deploying explicit owner-link revocation.
Hosted UAT, verified signup/delivery and owner self-service transfer remain
open under the existing lifecycle tasks.
