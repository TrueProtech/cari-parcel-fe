# API client for the Node backend (short design)

**Intent:** when the backend is ready, switching from mock to live is one env flag.

**Goals:** env files, dev proxy, full HTTP verbs, token auth.
**Non-goals:** refresh tokens (add once the backend confirms them), final response mapping (backend payloads unknown).

**Approaches considered**
- Plain path proxy: rejected, live paths (`/login`, `/super-admin`) collide with SPA routes.
- Direct calls + backend CORS: works, but needs backend setup in dev.
- Prefixed proxy (`/backend/*`, prefix stripped): picked, no CORS, no route clash.

**Design**
- Env: `VITE_USE_MOCK`, `VITE_API_BASE=/backend`, `VITE_API_TARGET=http://localhost:3000`. `.env.example` committed, `.env.local` gitignored.
- Vite `server.proxy['/backend']` forwards to `VITE_API_TARGET`, strips `/backend`.
- `http`: `get`, `post`, `put`, `patch`, `delete`; JSON bodies, FormData passed through. Errors stay `ApiError` (422 `errors` → `fieldErrors`).
- Auth: Bearer token in `localStorage`. Login expects `{ token, user }`; 401 clears token and fires `pms:unauthenticated`. Logout is POST and clears token. Sanctum CSRF code removed.
