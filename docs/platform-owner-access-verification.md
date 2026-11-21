# Super Admin: owner access inspection (staged)

The Shop Overview owner-access section displays actual membership evidence for the account that previously accepted the owner invitation. It keeps original onboarding intake, contact metadata and invitation history separate.

The UI is shown only with `platform:shops:read` and `platform:shops:owner-access:read`. Its transport is a read-only, session-bound GET. The BFF does not admit owner-access writes. `isolationReady`, shop status, identity activity, membership status, all-branch scope and role are presented explicitly; even when all conditions appear to permit access, a live login has **not** been verified.

## No unsafe takeover controls

The existing tenant Team contract protects accepted owners against arbitrary role and status edits. There is no Super Admin owner suspension, takeover, transfer or reactivation action in this change. A verified handoff or recovery policy, and corresponding identity proofs/session invalidation, must be specified and security-reviewed first.

## QA and release blockers

- Apply migration `20261121_zz_platform_owner_access_read_expand` only after the dependent contact API migration; then review and apply `prisma/rollout/platform-owner-access-read.sql` in staging with forced RLS.
- Run backend native integration tests, generate Prisma, build backend and verify no direct platform-role SELECT on membership/role.
- Test accepted but unprovisioned owner, active membership on pending and active shops, suspended membership, disabled global identity, absent membership, revoked membership and multiple accepted historical records.
- Test read permission revocation, cross-shop isolation, tenant-header denial, desktop/mobile layout, browser session revocation and Bangla labels.
- No production deployment or privileged owner-access mutation was performed.
