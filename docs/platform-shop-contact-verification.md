# Current Administrative Contact: release verification

## Scope

- `GET /platform/shops/:id/contact` is a read-only, explicitly configured administrative contact, independent of original onboarding and accepted owner identity.
- `PATCH /platform/shops/:id/contact` updates only contact name, email and optional phone using a required reason, expected revision and idempotency key.
- Frontend requires `platform:shops:read` + `platform:shops:contact:read` for display, and a separate `platform:shops:contact:manage` capability plus write flag and non-archived shop for editing.
- Backend audit records **changed field names and revision metadata**; the operation receipt excludes private contact values. It deliberately does **not** change login access or accepted owner membership.

## Pre-deployment gates (not yet completed)

1. Merge the dependency PRs for platform workspace and shop name API/UI; merge the stacked contact API and UI PRs in dependency order.
2. Validate generated Prisma client, TypeScript backend build and disposable PostgreSQL integration cases; check that migration order matches the ownership manifest.
3. Apply schema migration `20261121_z_platform_shop_contact_expand`, then reviewed platform-role rollout `prisma/rollout/platform-shop-contact.sql`, including forced RLS checks and staged operator capability grants. No production changes were performed by this task.
4. Manually test read/write capability separation, anonymous/tenant user denial, stale revision conflict, idempotent lost-response retry, archived shop edit denial, and concurrent edits.
5. Confirm owner identity, original onboarding data, invitation acceptance, subscription history, global audit privacy and all other shop fields stay unchanged.
6. Run browser QA at desktop/mobile and staging deployment smoke tests before production claims.

Frontend contract tests, lint, TypeScript and build results should be recorded against the related PR; passing them does not establish backend or production readiness.
