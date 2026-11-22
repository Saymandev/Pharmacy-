# Owner transfer notices: frontend staging verification

This is a stacked, default-off UI change; production QA and deployment are pending.

- Backend BFF reads only `GET /api/v1/owner-transfer-notifications` and obtains a one-time ticket through `POST /api/v1/owner-transfer-notifications/socket-ticket`. Both use a fixed server-side origin derived from `OWNER_INVITATION_BACKEND_API_URL`, forward the HttpOnly-authenticated session, reject caller-selected tenant scope, and disable caching.
- Set `OWNER_TRANSFER_NOTIFICATIONS_ENABLED=true`, `NEXT_PUBLIC_OWNER_TRANSFER_NOTIFICATIONS_ENABLED=true`, `NEXT_PUBLIC_OWNER_TRANSFER_SOCKET_URL=https://<backend-host>/`. The backend separately requires `SAAS_OWNER_TRANSFER_NOTIFICATIONS_ENABLED=true`, its narrow DB rollout and an exact frontend Origin allowlist.
- Owner history appears at `/owner-change`; Super Admin history appears on `/platform` for users with owner-change read permission. Direct owner request links use a URL hash, not query parameters; selecting a different hash in-place refreshes the review.
- Socket.IO uses a dedicated `/owner-transfer` namespace and only reacts to generic re-fetch hints. Polling runs every 45 seconds when visible; no read/unread tracking or offline delivery guarantees.
- Verify owner/recipient access, operator scope, socket reconnect, logout/revocation, zero password leakage and the full end-to-end transfer on staging. Mark production verified only after deploy and manual QA.
- **Single backend instance only** until shared Socket.IO adapter/ticket store is implemented.
