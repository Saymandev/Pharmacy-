# Owner-transfer / emergency-recovery review UI (staging)

The shop overview shows owner-change request history when the operator has `platform:shops:read` and `platform:shops:owner-change:read`. Writes are additionally gated on `PLATFORM_ADMIN_WRITES_ENABLED` and the explicit propose/approve capability. The form requires an exact candidate user ID, a reason and acknowledgement that **no owner privilege change occurs**. It offers NORMAL and EMERGENCY proposals and allows independent operators to approve/reject EMERGENCY requests only if they are not the original requester and have not already reviewed.

All API payloads are verified with strict DTO validators; save requests use stable idempotency keys for ambiguous failures. The frontend BFF permits only exact `GET /shops/:id/owner-change-requests`, `POST /shops/:id/owner-change-requests` and `POST /shops/:id/owner-change-requests/:requestId/decisions`. There is deliberately **no** execute/complete/revoke or owner-membership-write route.

## Checks before enabling writes

1. Land the backend migration and restrictive PostgreSQL rollout, then deploy backend/identity controls ahead of the UI.
2. Run `node --test tests/shop-owner-change.test.mjs`, the full frontend test suite, TypeScript, ESLint and build.
3. Manually test empty history, permission-disabled accounts, normal and emergency proposals, duplicate submission, expired request, self-approval forbidden, independent approvals, rejection, logout while editing and backend unavailable conditions.
4. Verify shop membership, live owner login and billing owner permissions remain **unchanged** regardless of review status.
5. Do not label an `AWAITING_IDENTITY_PROOF` approval as a completed ownership transfer. Implement and test the separate identity/consent, permission handover and session revocation work described in the backend document before any production ownership switch.
