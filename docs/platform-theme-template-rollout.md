# Platform theme and template catalog — integration boundary

Status: **frontend implementation prepared; backend integration, database migration, real four-account UAT and deployment are not verified**.

**Confirmed product decision (22 November 2026):** Super Admin publishes approved theme/template versions and decides which shops are eligible. A Shop Owner then chooses the active combination from those approved options. Publishing or retiring a platform version never silently overwrites a shop's current settings. The tenant customization editor now requests eligibility from the backend, but a 404 keeps the legacy fixed-preset mode until the backend rollout completes.

## Frontend contract

All routes are under `/api/v1/platform`; the BFF exposes only the exact paths below, with same-origin JSON/Idempotency-Key protection on writes and no `X-Tenant-Id` forwarding.

| Method | Path | Response / command |
|---|---|---|
| GET | `/customization-catalog` | `{ versions: CatalogVersion[] }` (max 200 per response) |
| POST | `/customization-catalog` | `{ key,kind,name,variant,audience,reason }` creates a DRAFT |
| POST | `/customization-catalog/:versionId/status` | `{ revision,status:'PUBLISHED'\|'RETIRED',reason }` |

`CatalogVersion` has exactly `{id,key,kind,name,version,revision,status,variant,audience,createdAt,publishedAt}`, where `audience` is `{kind:'ALL',tenantIds:[]}` or `{kind:'DEDICATED',tenantIds:[...]}`. Variants are bounded to the current tenant presets; they are **not** user-uploaded HTML, CSS, executable scripts or untrusted print templates.

Tenant Owner integration expects `GET /api/v1/tenant/settings/customization/eligible` with the tenant context established by the existing authenticated membership middleware. The response is `{controlled:true,options:{theme:[{id,name,version,variant}],pos:[...],receipt:[...],report:[...]}}`. Only published, audience-eligible, renderer-compatible versions may be returned. The frontend validates the complete payload, displays only approved presets plus any currently selected legacy value, and disables publication/restoration of non-approved variants. A 404 from an older backend keeps the existing fixed-preset editor during rollout; any other malformed/failed eligibility response blocks writes. **Tenant backend enforcement is required regardless of client validation.**

The platform capabilities are `platform:customization:read` and `platform:customization:manage`. The navigation is intentionally invisible until the platform backend returns an explicit read capability. The manage capability alone never confers shop-data access.

## Backend acceptance requirements (blocking release)

1. Add **restricted, forced-RLS platform-owned tables** for immutable catalog versions (with explicit ALL/DEDICATED audience). Verify the platform SQL role cannot select/change business sales, pharmacy settings or user passwords. Do not reuse unrestricted tenant writes or impersonate a shop owner.
2. Only active, explicitly authorized platform operators can list/version/publish/retire. Reject tenant headers, malformed IDs, extra fields and forged actor/tenant/status fields. Record operator ID, reason and before/after snapshots in the immutable platform audit trail.
3. Enforce uniqueness of `(kind,key,version)`, monotonic revisions, optimistic concurrency and idempotent create/publish/retire. A retry after lost response must not make duplicate versions.
4. Add a **tenant-scoped read-only eligibility endpoint** exposing only currently published, audience-eligible, renderer-compatible versions for that tenant. Tenant Owners choose the active version of each kind through their existing `settings:update` permission and revision-protected customization route. The backend must reject attempts to select unapproved, retired, cross-tenant or incompatible versions even if a forged request bypasses the UI.
5. Preserve the existing tenant customization and sale-time receipt snapshots through a backward-compatible rollout. The migration seeds all ten previously hardcoded renderer presets as globally published. A platform publication does not change an existing shop's choice. **Grandfathering:** retiring a version keeps each shop's already-published settings and past receipts unchanged, but any subsequent publish/restore must choose a currently eligible preset. The backend checks a globally published replacement before retiring a global version, and a replacement covering each dedicated shop before retiring a dedicated version. Real PostgreSQL race and receipt-snapshot UAT remain release blockers. Capturing a template name alone is **not** enough to reproduce historical receipts.
6. Prove migrations, role/permission isolation, open/expired/retired eligibility, rollback, shop switching, preview, version history and four-account end-to-end flows. Test 390px/mobile, desktop, dark mode, Bengali copy, print/PDF and deployment versions.

## Implementation notes

Platform catalog `audience` is eligibility only. The Super Admin UI has a **read-only shop eligibility preview**, not an override/assignment button. The Shop Owner editor must receive the approved options and choose its active preset; the tenant server enforces eligibility regardless of client behaviour. Until both migrations and role grants are applied and verified, production accounts must not receive the new platform capabilities.

The backend migration `20261122_platform_customization_expand` is included in the ordered SaaS expansion. Its separate privileged DBA-reviewed rollout `prisma/rollout/platform-customization.sql` must be applied **after** the existing platform-admin and tenant-RLS roles, before enabling routes/capabilities. This grants the tenant DB role only RLS-filtered `SELECT`, not writes. The disposable PostgreSQL integration suite now exercises scoped publication, mutation denial, retirement, audit immutability and replay; it must pass in CI before merge. Native PostgreSQL, Prisma generation and backend TypeScript compilation have not been run in this sandbox.

Local tests: `node --test tests/customization-catalog.test.mjs`. Regression tests for existing tenant editor: `node --test tests/customization-policy.test.mjs` and `node tests/run-customization-browser.cjs`.
