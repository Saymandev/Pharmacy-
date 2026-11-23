# Shops directory and shared platform frame

23 November 2026. Local verification only; hosted deployment/UAT remains separate.

The Shops workspace now gives Add shop the primary action, groups reload/access
checks and shop security actions in menus, and uses a compact searchable directory.
Server search, status filters and pagination remain authoritative. Applied filters
can be cleared, empty/error states offer recovery, and shrinking result counts
return the directory to a valid page. Details use focused sections, collapsed
history and a recent security event preview instead of repeating long histories.

Related creation, name/contact, invitation, security and owner-transfer dialogs
use stacked labels, compact controls and consistent header/footer spacing. The
owner transfer review/final authorization forms now use native modal dialogs.
Capabilities, independent-operator checks, password step-up and uncertain-result
retry rules remain enforced. The BFF now validates name/contact commands with
their specific schemas; valid saves previously reached the generic status schema
and failed with 422.

Shared filters/menus measure their actual popup height and clamp/flip against the
viewport. The Shops filter has an explicit trigger reference; outside click,
Escape and nested custom select behavior are exercised through the actual Next
BFF browser harness.

The common platform frame removes the auto margin that vertically centered short
pages. All modules use the same top-aligned main frame, compact padding and fixed
topbar height. Full refresh still verifies authentication and platform authority;
the public shell skeleton preserves layout while that check runs, without showing
cached privileged navigation. Normal module navigation retains the shell.

Evidence is generated under the workspace `outputs/shops-page` directory by
`node tests/run-shop-directory-browser.cjs`: desktop/mobile screenshots,
Bangla/dark theme, 320/390/768/1024 widths, compact inputs, prominent creation,
anchored filter, outside/Escape/focus, real HTTP name/contact lost-response retries,
server query parameters, page shrink and capability revocation. The fixture also
reloads the page with delayed authority verification and checks skeleton/live
topbar geometry and absence of stale privileged controls.

Other pages are still tracked independently in `page-delivery-checklist.md`.
Shared spacing fixes do not constitute completion of their redesigns. No database
migration or environment variable is required for this change. Backend source and
live data were not modified.

Local checks: 269 unit tests; scoped ESLint; actual Next BFF browser runs for
Shops, platform security, onboarding, owner invitations, provisioning, activation,
Overview, subscription directory and billing-request directory. The separate
four-account owner transfer browser flow also passed after the dialog changes.
The invitation regression exposed an effect replay bug: removing the fragment
before the second development effect discarded the token. Capturing it once in
component memory preserves verification without leaving it in the URL or browser
storage; wrong-account rejection and exact-once acceptance passed afterward.
