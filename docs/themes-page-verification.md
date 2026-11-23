# Themes and templates verification

Cloud verification on 23 November 2026 used the existing customization
catalog APIs. The platform offers a compact version and status view, preview,
one Create action, and confirmation dialogs for publish and retire. Dedicated
drafts select eligible shops through the existing server-paged shop picker.

- Chromium through the Next BFF and a synthetic upstream verified dedicated
  draft, explicit publication, shop eligibility, retirement, status filtering
  and forged command rejection. Desktop and Banglish dark mobile captures and
  the publish dialog were inspected.
- The Shop customization browser regression verified publish and restore,
  scoped navigation and mobile/dark appearance.
- Seven scoped contract tests, scoped ESLint and the production build passed.

No new environment variable or migration is required for this page.
Hosted UAT remains pending.
