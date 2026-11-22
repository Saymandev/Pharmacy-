# Normal owner transfer: password confirmation (Draft)

- Current and proposed owner sign in separately and record consent through `/owner-change#request=<id>`. A `DECLINE` blocks handover.
- After both ACCEPT, current owner re-enters their own password on the consent page. No OTP. The signed-in identity service returns only a short-lived confirmation, not a reusable token.
- A different authorized Super Admin (not the proposer) opens Shop Owner Change and finalizes within 15 minutes. The result is accepted only when it contains a matching executed request/shop/current-owner receipt. Old owner membership/sessions must be rechecked.
- Frontend requires `OWNER_PASSWORD_TRANSFER_ENABLED=true` (server), `NEXT_PUBLIC_OWNER_PASSWORD_TRANSFER_ENABLED=true` (display) and existing platform/owner consent gates. Backend requires its own separate `SAAS_OWNER_PASSWORD_TRANSFER_ENABLED=true`. Defaults are off.
- The BFF does not accept caller-chosen upstream URLs, tenant headers or arbitrary commands. The owner password is never sent through the platform operator route.
- Only NORMAL transfers use this flow. Emergency recovery execution remains unavailable.

**Automated verification (2026-11-22):** Backend isolated PostgreSQL integration passed **164/164** tests ([run](https://github.com/hamoodtechit/pharmacy-pos-backend/actions/runs/44977490157)), including atomic membership/session revocation, proof expiry/replay, independent operator and next-owner billing authority. Frontend unit tests passed **255/255**, TypeScript check passed, and four separately authenticated accounts completed the real Next.js UI/BFF flow in Playwright ([run](https://github.com/Saymandev/Pharmacy-/actions/runs/44978465193)). The Playwright upstream is simulated, **not** a deployed identity/database service.

**Still pending before production:** review and apply migrations and restricted SQL grants on staging; manually test two real owner accounts and two independent real operators (incorrect password, expiry, races, session invalidation, billing/team access, audit receipt); verify notifications and monitoring; review/merge the Draft PR stack and deploy behind disabled-by-default flags. CI success is **not** production certification.
