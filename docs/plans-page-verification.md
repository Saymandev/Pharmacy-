# Plans and dedicated agreements verification

Cloud verification on 23 November 2026 used the frontend checkout at
`9481234` as its baseline and audited the commercial routes on backend
`33fa77e`. The catalog and editor use the existing commercial API.
This delivery requires the existing platform flags and operator capabilities.
There are no new environment variables or migrations.

- Catalog requests apply the status filter in the API and reset to page one.
  An empty page after a catalog change falls back to the preceding page.
  Each row has a terms preview and an Actions menu for available transitions.
- Publication and retirement confirmations show the version, pricing, term,
  trial and grace days, modules, limits, audience and number of eligible shops.
  Dedicated audience selection uses the existing paginated shop lookup.
- The Chromium harness exercised the actual Next BFF against a synthetic HTTP
  upstream. It created a public draft, verified storage and module payloads,
  published the draft, verified server status filtering, cloned to a dedicated
  draft using the nested audience select, selected a shop, edited grace days,
  and published and retired the dedicated version. It also verified trial
  assignment and a same-key retry after a lost assignment response.
- Screenshots inspected in the cloud include 1280px English light, 768px and
  390px Banglish dark, and the dedicated publish confirmation. Overflow checks
  passed at 320, 390, 768 and 1024px.
- All 269 frontend unit tests and the production build passed.

Hosted acceptance and verification against a deployed backend database are
pending. Next in the delivery sequence is Subscriptions.
