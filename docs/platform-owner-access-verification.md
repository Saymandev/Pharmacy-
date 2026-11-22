# Super Admin: owner access inspection (staged)

The Shop Overview owner-access section now displays the **authoritative current owner** separately from the **historical invitation acceptances**. `authoritySource` distinguishes a canonical post-handover pointer (`CANONICAL`), the original unambiguous acceptance before any transfer (`ACCEPTANCE`), and unresolved ownership (`UNRESOLVED`). A former accepted account may appear in history with a revoked membership and must never be described as the current owner after handover. Original onboarding intake and contact metadata remain separate.

The UI is shown only with `platform:shops:read` and `platform:shops:owner-access:read`. Its transport is a read-only, session-bound GET. The BFF does not admit owner-access writes. `isolationReady`, shop status, identity activity, membership status, all-branch scope and role are presented explicitly; even when all conditions appear to permit access, a live login has **not** been verified.

## No unsafe takeover controls

The existing tenant Team contract protects accepted owners against arbitrary role and status edits. There is no Super Admin owner suspension, takeover, transfer or reactivation action in this change. A verified handoff or recovery policy, and corresponding identity proofs/session invalidation, must be specified and security-reviewed first.

## QA and release blockers

- Apply migration `20261121_zz_platform_owner_access_read_expand` only after the dependent contact API migration; then review and apply `prisma/rollout/platform-owner-access-read.sql` in staging with forced RLS.
- For the updated current-owner contract, also apply `20261122_platform_owner_authority_expand`, `platform-owner-authority.sql`, then `platform-owner-access-current.sql` in that order before deploying the updated frontend. Do not serve old 5-field owner-access payloads to the new 7-field validator.
- Run backend native integration tests, generate Prisma, build backend and verify no direct platform-role SELECT on membership/role.
- Test accepted but unprovisioned owner, active membership on pending and active shops, suspended membership, disabled global identity, absent membership, revoked membership and multiple accepted historical records.
- Test a legacy shop without an authority pointer, an unaccepted shop with `UNRESOLVED` and `currentOwner: null`, a handover where the old owner stays in `acceptedAccounts` while the new owner becomes `currentOwner`, and a missing/invalid canonical owner condition.
- Test read permission revocation, cross-shop isolation, tenant-header denial, desktop/mobile layout, browser session revocation and Bangla labels.
- No production deployment or privileged owner-access mutation was performed.
