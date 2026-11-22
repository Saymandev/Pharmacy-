# Normal owner transfer: password confirmation (Draft)

- Current and proposed owner sign in separately and record consent through `/owner-change#request=<id>`. A `DECLINE` blocks handover.
- After both ACCEPT, current owner re-enters their own password on the consent page. No OTP. The signed-in identity service returns only a short-lived confirmation, not a reusable token.
- A different authorized Super Admin (not the proposer) opens Shop Owner Change and finalizes within 15 minutes. The result is accepted only when it contains a matching executed request/shop/current-owner receipt. Old owner membership/sessions must be rechecked.
- Frontend requires `OWNER_PASSWORD_TRANSFER_ENABLED=true` (server), `NEXT_PUBLIC_OWNER_PASSWORD_TRANSFER_ENABLED=true` (display) and existing platform/owner consent gates. Backend requires its own separate `SAAS_OWNER_PASSWORD_TRANSFER_ENABLED=true`. Defaults are off.
- The BFF does not accept caller-chosen upstream URLs, tenant headers or arbitrary commands. The owner password is never sent through the platform operator route.
- Only NORMAL transfers use this flow. Emergency recovery execution remains unavailable.

**QA/deployment pending:** migration + restricted-role rollout, native PostgreSQL integration, two-owner two-operator desktop UAT, session invalidation, expiry/race behavior and notifications. Draft code is **not** production certification.
