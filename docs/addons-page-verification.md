# Add-ons and usage verification

Cloud verification on 23 November 2026 used backend `4008d3f`. Add-ons opens
the standalone catalog. Shop usage is available from the catalog and the
shop detail. The server paginates and filters catalog status and the assigned
shop's eligible published versions. Existing callers of the unpaged endpoint
retain their response shape.

- Chromium through the real Next BFF and a synthetic upstream verified
  dedicated shop selection, draft creation, exact-key retry after loss,
  publish, clone, edit, retirement, status query and scoped shop assignment.
  It verified the resulting shop capacity. English desktop, Banglish dark
  mobile and the dedicated draft modal were inspected.
- Backend build and 175 native disposable PostgreSQL tests passed. The
  add-on cases cover audience existence, eligible/foreign filtering, funding,
  quota enforcement and snapshot behavior.
- Frontend production build and scoped ESLint passed.

Deploy the backend at `4008d3f` or later with this frontend. This delivery
requires no new migration or environment variable. Hosted UAT remains pending.
