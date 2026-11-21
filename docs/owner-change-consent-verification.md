# Authenticated normal owner consent page (staging)

`/owner-change#request=<request-id>` lets current and proposed owners sign in separately and record their own explicit ACCEPT/DECLINE decision. The fragment is cleared after page load; the request ID is **not** a bearer token. Access requires the existing SaaS identity session and backend participant checks.

- New BFF path `/api/backend/owner-change-consents/:id` and `/:id/decision` allows only exact GET/POST through the existing restricted `OWNER_INVITATION_BACKEND_API_URL` origin (with the fixed `/owner-change-consents` suffix); it does not expose arbitrary upstream paths or execution commands.
- The page shows shop, both account IDs, proposal reason, deadline, prior decisions and states clearly that owner rights are unaffected. Only an eligible authenticated participant sees the decision form.
- Validation checks the complete response shape, session-bound user identity, approved decision and receipt. Unknown save outcomes retry exactly the same decision; known conflicts require the latest server state. Bangla labels are included.

## Staging/manual QA

Test both users with distinct browsers; an unrelated account; expired, rejected and already-answered cases; missing/invalid session; interrupted POST; duplicate decision; permission-role isolation; and the same request after two accepts. Verify that shop roles, billing privileges and active sessions remain unchanged. The backend consent rollout must be deployed after the earlier staged owner review before this page is enabled.

**This step is not a live owner transfer.** Additional high-assurance identity proof, authoritative owner switch and session revocation require a separately tested implementation and reviewed migration.
