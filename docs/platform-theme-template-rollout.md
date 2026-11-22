# Platform theme and template catalog — integration boundary

Status: **frontend implementation prepared; backend integration, database migration, real four-account UAT and deployment are not verified**.

The existing tenant customization editor remains unchanged: a shop can publish a fixed local theme and POS/receipt/report preset. A new platform operator catalog is separate from that tenant permission boundary.

## Frontend contract

All routes are under `/api/v1/platform`; the BFF exposes only the exact paths below, with same-origin JSON/Idempotency-Key protection on writes and no `X-Tenant-Id` forwarding.

| Method | Path | Response / command |
|---|---|---|
| GET | `/customization-catalog` | `{ versions: CatalogVersion[] }` (max 200 per response) |
| POST | `/customization-catalog` | `{ key,kind,name,variant,audience,reason }` creates a DRAFT |
| POST | `/customization-catalog/:versionId/status` | `{ revision,status:'PUBLISHED'\|'RETIRED',reason }` |
| GET | `/shops/:tenantId/customization-catalog` | `{ tenantId,revision,assigned:{theme,pos,receipt,report} }` |
| POST | `/shops/:tenantId/customization-catalog` | `{ revision,assigned:{theme,pos,receipt,report},reason }` |

`CatalogVersion` has exactly `{id,key,kind,name,version,revision,status,variant,audience,createdAt,publishedAt}`, where `audience` is `{kind:'ALL',tenantIds:[]}` or `{kind:'DEDICATED',tenantIds:[...]}`. Variants are bounded to the current tenant presets; they are **not** user-uploaded HTML, CSS, executable scripts or untrusted print templates.

The planned platform capabilities are `platform:customization:read` and `platform:customization:manage`. The navigation is intentionally invisible until the platform backend returns an explicit read capability. The manage capability alone never confers shop-data access.

## Backend acceptance requirements (blocking release)

1. Add **restricted, forced-RLS platform-owned tables** for immutable version entries and per-shop assignments. Verify the platform SQL role cannot select/change business sales, pharmacy settings or user passwords. Do not reuse unrestricted tenant writes or impersonate a shop owner.
2. Only active, explicitly authorized platform operators can list/version/publish/retire/assign. Reject tenant headers, malformed IDs, extra fields and forged actor/tenant/status fields. Record operator ID, reason and before/after snapshots in the immutable platform audit trail.
3. Enforce uniqueness of `(kind,key,version)`, monotonic revisions, optimistic concurrency and idempotent create/publish/assign. A retry after lost response must not make duplicate versions.
4. An assignment must reference one currently published version of **each** kind; all four must be eligible for that shop and compatible with the deployed renderer. A retired version cannot be newly assigned; existing assignments require a documented fallback/migration policy. Reject cross-shop reads and stale revision writes.
5. Keep existing tenant customization and sale-time receipt snapshots stable until a backward-compatible integration is explicitly approved. Capturing a template name is **not** sufficient evidence that an old receipt can be reproduced faithfully after later template changes.
6. Prove migrations, role/permission isolation, open/expired/retired eligibility, rollback, shop switching, preview, version history and four-account end-to-end flows. Test 390px/mobile, desktop, dark mode, Bengali copy, print/PDF and deployment versions.

## Remaining integration design choice

The platform assignment currently represents a version selection, **not a tenant setting mutation**. Backend and shop consumers need a documented precedence policy: whether a platform assignment overrides an owner's local selection or only narrows available local presets. Until agreed and implemented, the frontend must remain unavailable on production accounts without the new capability.

Local tests: `node --test tests/customization-catalog.test.mjs`. Regression tests for existing tenant editor: `node --test tests/customization-policy.test.mjs` and `node tests/run-customization-browser.cjs`.
