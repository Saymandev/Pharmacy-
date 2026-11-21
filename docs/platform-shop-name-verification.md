# Super Admin — Shop Display Name Editing (21 November 2026)

This changes **only** the platform shop display name, not the immutable onboarding owner contact, accepted account, slug or pharmacy business records. It is a staged frontend change dependent on the separately reviewed backend implementation in `hamoodtechit/pharmacy-pos-backend`.

- The Edit action appears only when writes are explicitly enabled, the shop is not archived and the session has `platform:shops:profile:manage`. A locked confirmation dialog requires a different name, a reason and an explicit confirmation.
- The request uses a single idempotency key and the selected shop's `updatedAt` version. A transport error retains the same request for retry, while a conflict returns to reload. The returned ID, new name, slug and security status are validated before treating the response as saved.
- A separate guarded read displays up to 20 historical display-name audit entries with reasons and operator IDs. The backend filters name events out of the subscription history.
- The Next BFF admits only `/shops/:id/profile-name` PATCH when writes are enabled and `/shops/:id/profile-name/events` GET when the platform read gateway is enabled. Backend operator authorization is authoritative.

## Local verification

- `npm test`: 234 passed, including profile input, exact BFF route, capability and idempotency tests.
- `npm run build`: passed production build; `npx tsc --noEmit` and scoped ESLint passed.
- UI browser acceptance with actual backend account and its capability/migration is **not verified**. No deployment or role grant was performed.
