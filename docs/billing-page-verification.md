# Billing and reconciliation verification

Cloud verification on 23 November 2026 covered the global inbox, invoices,
payments, credits, refunds, allocations and the reconciliation queue. Reads
require platform billing and shop capabilities. Search and pagination run on
the server. Each queue opens the matching shop's authorized review workspace.

- Invoice due and payment available credit use the existing ledger projections.
  Credit and allocation balances include posted returns and releases.
- Reconciliation is derived from the posted ledger and recorded gateway events.
  It surfaces pending verification, funded invoices awaiting settlement,
  refund requests awaiting review and failed or pending gateway transactions
  on invoices that still need funding. Signed sandbox settlement removes stale
  gateway exceptions.
- Backend `10d4e58` built and passed 175 tests against disposable PostgreSQL.
  Native HTTP checks covered paging, literal search, amounts, refund decision,
  allocation release, and gateway exception transitions.
- The real Next BFF with synthetic HTTP upstream verified every directory,
  selected shop handoff, anchored inbox filters, pagination and revoked access.
  Payment and reconciliation captures were inspected, including Banglish dark
  mobile. Scoped ESLint, frontend production build and 269 unit tests passed.
- The existing billing browser fixture verified issue, manual verification,
  exact retry, allocation, settlement and invoice preview.

Deploy backend `10d4e58` or later with this frontend. No new migration or
environment variable is required for directory reads. Provider-specific
operational retry jobs and configuration are tracked under Notifications &
operations and hosted acceptance. No production gateway was configured or
exercised in this verification.
