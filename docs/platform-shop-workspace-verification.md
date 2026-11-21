# Super Admin — shop workspace navigation (21 November 2026)

Scope: frontend-only, incremental change on top of the existing platform API. This does not complete Shop Management or claim production readiness.

## Implementation

- The selected shop now has focused Overview, Subscription, Billing, Usage, and Activity sections. Selecting another shop resets to Overview.
- Operators with both shop-directory read and onboarding-create permission can review the original owner name, email and requested first branch from the existing restricted onboarding API even after a shop leaves PROVISIONING. These are explicitly labelled **historical intake details, not verified current owner contact**. Directory-only operators cannot see them, and an ACTIVE shop never displays the pending setup status/readiness component.
- Operators with both shop read and owner-invitation capability can review the **20 latest owner invitations** for any shop lifecycle state, including accepted account ID and acceptance date. Only PROVISIONING shops can issue an invitation. Acceptance proves a historical account action, **not current ownership or membership**; no identity credentials or membership records are exposed.
- The section choices are filtered by explicit platform read capabilities. The existing workspaces and backend remain the authority for all reads and writes; no tenant business data is added to the generic shop projection.
- Existing provisioning, owner invitation, activation, and suspend/resume controls remain on the Overview section. The selected shop's security activity is still visible there and also has a dedicated Activity section.
- Existing global Billing, Add-ons, and Security activity navigation continues to open the appropriate selected-shop section. English/Bangla labels and compact mobile tabs are included.
- The platform browser harness now allows a configurable Chromium path and shuts down the spawned server on non-Windows systems.

## Local verification

- `npm run build`: passed.
- `npx tsc --noEmit` (after generated Next types): passed.
- `npm test`: passed, 230 unit tests at the latest local verification (including owner-acceptance permission and presentation gates).
- `npx eslint src/features/platform/platform-panel.tsx src/features/platform/shop-detail-sections.ts tests/shop-detail-sections.test.mjs`: passed.
- Browser regression: **not run to completion**. The sandbox prohibits Chromium's required Unix socket (`Operation not permitted`); it is not evidence that the UI passed browser acceptance.

## Outstanding Shop Management work

- Add a scoped, separately authorized backend profile projection for owner/contact information. Current `Tenant` contains only name, slug, status and lifecycle fields; owner intake fields are stored separately in `PlatformOnboarding`. Do not expose identity credentials, business tables, or arbitrary membership data.
- Define audited profile editing, including concurrency and permission protections, before adding an Edit button.
- Manual browser acceptance at desktop/mobile sizes, both themes and languages, plus backend integration and hosted deployment smoke tests.
