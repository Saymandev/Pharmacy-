# Billing directory verification

Cloud verification on 23 November 2026 covered the global billing inbox,
invoice directory and payment directory. Invoice and payment reads require
both platform billing and shop read capabilities. Search and pagination run
on the server. Invoice due and payment available credit use the existing
ledger projections. The directories open the selected shop's authorized billing
workspace for review.

- Backend `6b5e529` passed build and 174 disposable PostgreSQL tests. The global
  directory test covered paging, literal search, invoice funding, payment
  credit and the response projection.
- The Chromium test used the actual Next BFF with a synthetic HTTP upstream.
  It verified invoice page navigation, server search, the matching shop
  handoff and the payment credit column, alongside the inbox regression checks.
  English desktop and Banglish dark mobile payment captures were inspected.
- Frontend production build, scoped ESLint and 269 unit tests passed.

The frontend requires backend `6b5e529` or later for the two new directories.
No migration or environment variable is required for the directory reads.
Global credits, refunds, allocations and reconciliation remain open.
Hosted UAT remains pending.
