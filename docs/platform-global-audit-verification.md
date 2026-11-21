# Super Admin — global security activity (21 November 2026)

The existing backend `GET /platform/audit` accepts an optional `targetTenantId` filter and returns paginated platform security events. This frontend increment adds a separate all-shop read-only audit directory; a shop no longer has to be selected to inspect audit activity.

- Protected by the existing platform session and `platform:audit:read`. The listing does **not** require shop-directory permission. Opening a shop from an event is offered only with `platform:shops:read`.
- Shows the recorded action, reason, operator ID, shop ID, before/after status and event timestamp (Asia/Dhaka); newest first. Filter by exact shop ID, clear the filter, refresh and paginate.
- The backend remains authoritative for access and pagination. The frontend validates each row and the requested target scope, sends no tenant headers, uses no write method, does not expose business records and does not change the audit schema.
- This is only the **security audit** feed. Financial/commercial events, operator management, support-access grants, notifications and deployment QA remain separate work packages.

## Local verification

- `npm test`: **227 passed** (including read-only transport and cross-shop filter guards).
- `npm run build`: passed Next.js production build.
- `npx tsc --noEmit`: passed.
- Scoped ESLint and `git diff --check`: passed.
- Browser acceptance and live operator-scoped backend integration are still required. No deployment or production-access check was performed.
