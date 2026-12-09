# Live Backend Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace mock data with the real Express backend everywhere it serves data, and tag every section it does not serve with a "Sample" chip.

**Architecture:** All backend knowledge lives in `src/api/live.ts` (`map*` functions adapt backend JSON to `src/api/types.ts`). `src/api/index.ts` picks mock or live via `VITE_USE_MOCK`; in live mode, methods with no endpoint fall back to mock and the UI marks them with `<SampleTag/>`. Pages change only for new features (billing, suspension, merchants, billing accounts) and the sample tags.

**Tech Stack:** React 18, TypeScript 5.8, Vite 6, React Router, TanStack Query. No test runner; verification is `npm run build`, `npm run lint`, and a manual smoke run against the deployed backend.

**Sources of truth (only these):** [`docs/API.md`](../../API.md), `C:\Users\User\Downloads\api-integration.txt`, and the deployed backend `https://cari-parcel-be-production.up.railway.app`. The backend repo is not reachable. Where the docs disagree, API.md and the live server win — notably spec item 7 is outdated: the backend **does** serve SA Home (`/overview`), Parcels, Daily Report and Users. When a doc shape is unclear, check one real response from the deployed server before mapping.

**Backend facts checked 2026-12-09:** `GET /health` → `200 {"status":"ok"}`. CORS preflight from `http://localhost:5173` returns no `Access-Control-Allow-Origin` (origin not in `CORS_ORIGINS`), so dev **must** go through the Vite `/backend` proxy (`VITE_API_BASE=/backend`, `VITE_API_TARGET=<railway url>`, already `changeOrigin: true`). Production frontend origin must be added to the backend's `CORS_ORIGINS` (ask backend owner).

## Global Constraints

- Keep `VITE_USE_MOCK` and `VITE_API_BASE`. Mock stays the default.
- Bearer JWT in `localStorage`, 12 h, no refresh. No cookies/CSRF. Never send `client_id` on `/api/web`.
- Error body `{ message, errors?: { field: string[] }, code? }` → `ApiError` (first message per field). Frontend adds no validation rules of its own (API.md "Validation").
- 401 → clear token, `/login`. 403 → show message, **do not log out** (except `ACCOUNT_SUSPENDED` handling).
- Login `POST /api/web/auth/login`; `user.level === "superadmin"` → super admin token, works only on `/api/super/*`.
- Restore: `GET /api/web/auth/me` or `GET /api/super/me` → `{ user }`. Logout: `POST /api/web/auth/logout`, then drop token.
- Admin Users level options: `staff`, `manager` only. 403 `Admins are managed by CariParcel.` → toast.
- Billing money fields are MYR strings (`"6.00"`); parcel/report amounts are numbers.
- `date_added` / `date_received` are server-local `YYYY-MM-DD HH:mm:ss` — never parse as UTC.
- Ask before changing visual design. `SampleTag` reuses existing `Pill`, no new styles.
- Git: one branch + PR per phase off `main`, ~1,500 changed lines per PR, merge commit.

## Review Focus

1. Expired token on any request → token cleared, `/login`, no blank screen or redirect loop.
2. 403 `ACCOUNT_SUSPENDED` mid-session → billing owner to `/billing` with banner; others get the suspended screen. Plain 403 `Forbidden` must **not** trigger either.
3. Payment return URL opened after reload / in a new tab → session restores, polling still runs, stops at 60 s with a clear state.
4. Money strings in totals/charts/exports → no `NaN`, no `"6.00" + "4.00"` concatenation.
5. Live mode calling a method with no endpoint → mock fallback + visible Sample chip, never `undefined is not a function` (today `liveApi as typeof mockApi` hides missing `saCreateLocation`, `saSuperAdmins`, …).

---

## Coverage map: frontend ↔ API.md

### Served — wire to real data

| Frontend method | Endpoint | Mapping notes |
|---|---|---|
| `login` / `me` / `logout` | `/api/web/auth/*`, `/api/super/me` | `full_name` → `name`; add `level`, `billingOwner`, `suspended` |
| `dashboard` | `GET /api/web/dashboard` | `kpis.*` → `totalParcel…`; `series` → `daily`; `storage.types[].type/used/capacity`; `storage.capacity` → `total`; `latest` |
| `parcels` | `GET /api/web/parcels` | `page = start/length + 1`, `limit`, `sort`, `order`; `total` → both `recordsTotal` and `recordsFiltered`; `process_by` → `processedBy`, `date_received` → `dateProcessed` |
| `deleteParcel` | `DELETE /api/web/parcels/:id` | |
| `dailyReport` | `GET /api/web/reports/sales` | `locationBreakdown` (object by slot letter) → array; `personBreakdown{count,amount}` → `processedBy`; `parcels` → `transactions` |
| `users`, `saveUser`, `resetPassword`, `deleteUser` | `GET/POST /users`, `PUT /users/:id`, `PUT /users/:id/password`, `DELETE /users/:id` | `full_name`/`short_name` snake case in bodies; delete = deactivate |
| `categories`, `storageRules` | `GET /api/web/configs` → `{ categories, settings }` | one call feeds both (shared query key) |
| `saveCategory`, `deleteCategory`, `saveStorageRules` | `POST/PUT/DELETE /configs[/:id]`, `PUT /settings/storage` | |
| `trackParcels` | `GET /api/web/public/parcels/search?tracking_num=` | one exact number per call → `Promise.all`; `organization.name`; filter by typed matric client-side (server does not check it) |
| `saLocations` | `GET /api/super/overview` (+ `GET /api/super/locations` for owner) | `client_code` → `code` and `shortName`; `kpis`, `in_storage`, `capacity`, `overdue`, `users.{total,admin,manager,staff}` |
| `saLocationStorage` | `GET /api/super/locations/:id/dashboard` → `storage` | |
| `saParcels`, `saDeleteParcel` | `GET /api/super/parcels?location_id`, `DELETE /api/super/parcels/:id` | rows add `location_id`, `location_name` |
| `saDailyReport` | `GET /api/super/reports/sales?location_id` | `locationTotals` → `sites` |
| `saUsers`, `saSaveUser`, `saDeleteUser`, SA reset password | `/api/super/users[/:id][/password]` | create needs `location_id`; never `level: admin` |
| `categories(locId)` etc. | `/api/super/locations/:id/configs`, `/settings/storage` | when `locationId` passed |
| `saCreateLocation` / `saUpdateLocation` | `POST /api/super/merchants`, `PUT /api/super/merchants/:id` | location = merchant; create also needs admin fields (Open Q2) |
| Admin billing (new) | `/api/web/billing`, `/billing/periods/:p`, `/billing/invoices/:no/pay`, `/billing/invoices/:no/payment` | Phase 3 |
| SA merchants (new page) | `/api/super/merchants*` | Phase 5 |
| SA billing accounts (new page) | `/api/super/accounts*`, `POST /api/super/invoices/:no/pay` | Phase 5 |

### Not served — keep mock, show `<SampleTag/>`, add `TODO(backend)`

| Section | Where | Missing |
|---|---|---|
| Super admin team (list/add/edit/delete super admins) | `pages/sa/Users.tsx` super-admins tab, `components/sa/UserDrawer.tsx` | no super-admin CRUD endpoint |
| Monthly received trend / month-over-month change | `sa/Home.tsx`, `sa/Locations.tsx`, `sa/LocationPanels.tsx` (`LocationSummary.monthly`, `monthPerf`) | overview has only a 14-day `trend` |
| Global billing settings (rate / minimum) modal | `components/billing/SaBillingModals.tsx`, `components/sa/feeRate.ts` | rate is per location (`platform_fee`), minimum fixed `minimum_payable` (Open Q3) |
| Send invoice reminder | `sa/Billing.tsx`, `sa/LocationPanels.tsx` | no endpoint |
| Change own password (super admin) | `components/layout/ChangePasswordModal.tsx` | no super endpoint. Admin: Open Q4 |

### Served but no UI yet (out of scope unless asked)

- `GET /api/web/audit-logs` (admin only) — no page exists.
- `GET /api/web/public/clients` — tracker organisation picker.
- `PUT /api/super/locations/:id/owner` — assign billing owner.

---

## Phase 0 — Prerequisites

- [x] `docs/API.md` copied into repo.
- [x] `.env.local`: `VITE_API_TARGET=https://cari-parcel-be-production.up.railway.app` (`VITE_USE_MOCK` stays `true` until Phase 1 lands; current `live.ts` still calls old Laravel paths).
- [ ] Test credentials for the deployed backend: one admin who is billing owner, one admin who is not, one manager, one staff, one super admin. Kept out of git (`.env.local` or gitignored notes).
- [ ] Open Questions answered.

**Testing against production data:** the only backend is the deployed one. Smoke tests that write (create/edit/delete users, categories, merchants, suspend, mark paid, start payment) change real records. Use dedicated test accounts/locations only; never suspend or mark paid a real merchant. See Open Q6.

---

## Phase 1 — Foundation  (branch `feat/live-auth`)

### Task 1.1: ApiError code, mock fallback, SampleTag

**Files:** Modify `src/api/http.ts`, `src/api/index.ts`. Create `src/components/ui/SampleTag.tsx`.

**Interfaces — Produces:**
- `ApiError.code?: string` (from `data.code`).
- Event `pms:suspended` (`CustomEvent<{ message: string }>`) on 403 with `code === 'ACCOUNT_SUSPENDED'`.
- `api = USE_MOCK ? mockApi : { ...mockApi, ...liveApi }`; `liveApi` declared `satisfies Partial<typeof mockApi>` (cast removed).
- `SampleTag(): JSX.Element` → `<Pill tone="accent" round>Sample</Pill>` wrapped with `title="Sample data: the backend does not serve this yet"`. Rendered in both modes (it marks "no endpoint", not "mock mode").

- [ ] Implement; `npm run build` PASS; commit.

### Task 1.2: Login / me / logout

**Files:** Modify `src/api/types.ts` (`AuthUser`), `src/api/live.ts`, `src/api/mock/index.ts`.

**Interfaces — Produces:** `AuthUser` adds `level: string`, `billingOwner: boolean`, `suspended: boolean`; `role` = `'super_admin'` when `level === 'superadmin'`. `localStorage['pms_token_kind']` = `'web' | 'super'` picks `/api/web/auth/me` vs `/api/super/me`.

- [ ] `login` maps `{ user, token }`; `me` returns `null` with no token; `logout` always clears token + kind.
- [ ] Manual: admin → `/dashboard`, superadmin → `/super-admin`, reload keeps session, logout → `/login`, staff login shows 403 message. Build; commit.

### Task 1.3: Suspension routing

**Files:** Modify `src/app/auth.tsx`, `src/app/authContext.ts` (expose `suspended: string | null`), `src/app/router.tsx`. Create `src/app/Suspended.tsx` (reuse `RouteError` layout/styles).

- [ ] `RequireRole`: suspended + `billingOwner` → `Navigate('/billing', { state: { suspended: message } })` for any other admin route; suspended non-owner → `<Suspended message/>`. `user.suspended` from login/me triggers the same.
- [ ] Manual: suspend account in backend → owner sees only billing with banner; manager sees suspended screen; plain 403 changes nothing. Build + lint; PR.

---

## Phase 2 — Admin core  (branch `feat/live-admin`)

One task per row of the "Served" table for admin methods: rewrite method + mapper in `live.ts`, build, smoke the page, commit.

- [ ] **2.1 Dashboard** — `dashboard()`. Overdue block (`overdue.total/items`) available; show only if the page already has a slot (no new UI).
- [ ] **2.2 Parcels** — `parcels(q)`, `deleteParcel(id)`. Export uses `limit=all`.
- [ ] **2.3 Daily report** — `dailyReport(type, date)`. `locationBreakdown` key is the slot letter; map to category `type` via `/configs` if the page shows names, else show the letter.
- [ ] **2.4 Users** — four methods. `pages/admin/Users.tsx`: level options `staff`/`manager`. `src/hooks/useServerForm.ts`: non-422 `ApiError` → `toast.error(err.message)` (shows `Admins are managed by CariParcel.`).
- [ ] **2.5 Configuration** — `categories`, `storageRules` share one `GET /configs` (query key `['configs']`); writes invalidate it.
- [ ] **2.6 Tracker** — `trackParcels`; remove `@/api/mock/db` import from `Tracker.tsx` (sample numbers come from a constant in mock only).
- [ ] **2.7 Change password** — per Open Q4.
- [ ] Phase exit: build + lint; smoke all admin pages live; PR.

---

## Phase 3 — Admin billing  (branch `feat/live-billing`)

**Files:** Modify `src/api/types.ts`, `src/api/live.ts`, `src/api/mock/billing.ts`, `src/pages/admin/Billing.tsx`, `src/components/billing/*`, `src/app/nav.ts`, `src/app/router.tsx`, `src/pages/admin/Dashboard.tsx`.

**Interfaces — Produces** (types mirror API.md "GET /billing", money as `string`):
- `BillingOverview { currency; minimumPayable; onlinePayment; paymentGraceDays; account; suspended; suspendedForOverdue; suspendedManually; suspendedAt; suspendReason; current: BillingCurrent; outstanding; overdue; invoices: BillInvoice[] }`
- `BillInvoice { id; invoiceNo; period; parcelCount; charges; carriedIn; amount; status: 'Unpaid'|'Paid'|'Carried forward'; issuedAt; paidAt; dueDate; overdue; daysOverdue }`
- `billing(): Promise<BillingOverview>` · `billingPeriod(p: string): Promise<BillingPeriod>` · `payInvoice(no): Promise<{ invoice: BillInvoice; checkoutUrl: string | null }>` · `invoicePayment(no): Promise<{ invoice: BillInvoice; payment: Payment | null }>`

- [ ] Nav + route: Billing only when `user.level === 'admin' && user.billingOwner`.
- [ ] Pay only on `Unpaid` when `onlinePayment`. `invoice.status === 'Paid'` → refetch; else `window.location.href = checkoutUrl`. Show 503/502 messages as toast.
- [ ] Return `?invoice=&payment=`: TanStack `refetchInterval` 3000 ms until `Paid` or 60000 ms elapsed; success / failed / cancelled / still-pending states; strip params after.
- [ ] Suspension banner (from Phase 1 state + `overview.suspended*`, `suspendReason`).
- [ ] Manual with CHIP test mode; reload on return URL; non-owner has no nav. Build + lint; PR.

---

## Phase 4 — Super admin core  (branch `feat/live-sa`)

- [ ] **4.1 Home + Locations list** — `saLocations()` from `/overview` (+ `/locations` owner). `<SampleTag/>` on monthly trend / month-change widgets.
- [ ] **4.2 Location detail** — storage via `/locations/:id/dashboard`; parcels/users via `location_id`; categories + storage rules via `/locations/:id/configs`. Location edit → `PUT /merchants/:id`.
- [ ] **4.3 Parcels, Daily report** — `saParcels`, `saDeleteParcel`, `saDailyReport`. Report fee rate: per-location `platform_fee` from merchants when one location chosen; `<SampleTag/>` on the all-locations fee figure if it relies on the global rate.
- [ ] **4.4 Users** — `saUsers`, `saSaveUser`, `saDeleteUser`, reset password. Super-admins tab keeps mock with `<SampleTag/>` + `TODO(backend)`.
- [ ] Phase exit: build + lint; smoke; PR.

---

## Phase 5 — Merchants + Billing Accounts  (branch `feat/sa-merchants-billing`)

- [ ] **5.1 Merchants page** — create `src/pages/sa/Merchants.tsx`, `src/components/sa/MerchantDrawer.tsx` (reuse `UserDrawer`/`LocationDrawer` patterns, `DataTable`, `Drawer`). Methods: `saMerchants()`, `saMerchant(id)`, `saCreateMerchant(input)`, `saUpdateMerchant(id, patch)`, `saMerchantPassword(id, password)`; deactivate = `saUpdateMerchant(id, { status: 'Inactive' })`. Route + `SA_NAV` item. Mock versions in `src/api/mock/sa.ts`.
- [ ] **5.2 Billing Accounts page** — per Open Q3. Methods: `saAccounts(flagged?: boolean)`, `saAccountBilling(id)`, `saSetGraceDays(id, days)`, `saSuspend(id, reason?)`, `saUnsuspend(id)`, `saMarkInvoicePaid(no)` (no body). Show backend 400 messages (e.g. overdue-suspension unsuspend) as toast.
- [ ] `<SampleTag/>` on send-reminder and global settings if kept.
- [ ] Phase exit: build + lint; smoke merchants CRUD, accounts filter / grace / suspend / unsuspend / mark paid; PR.

---

## Phase 6 — Cleanup + handoff  (fold into Phase 5 PR if small)

- [ ] `.env.example`: `VITE_API_TARGET=https://cari-parcel-be-production.up.railway.app`; note that a production build sets `VITE_API_BASE` to the backend URL and needs its origin in backend `CORS_ORIGINS`.
- [ ] Delete Laravel leftovers (`PARCEL_COLUMNS`, `draw`, `src/api/mock/laravel.ts` if unused).
- [ ] `rtk npm run build` + `npm run lint` PASS with output shown.
- [ ] Final summary lists every `TODO(backend)` / `SampleTag`. Handoff updated.

---

## Phase 7 — Server-side lists (backend 650fbb5; on `feat/live-auth`)

Backend lists now return `{ data, total, page, limit }` and take `page`, `limit` (`all` for exports), `search`, `sort`, `order`. Sort keys are probed live (updated API.md not available); an unknown key keeps the default order.

- [x] **7.1 Shape fix** — `getAll()` reads `.data` with `limit=all` (users, super users, merchants, accounts).
- [ ] **7.2 Shared** — `ListQuery` (start, length, orderColumn, orderDir, search); live `listParams(q, sortMap)` + `toPaged`; mock `pageLocal(rows, q, text)`; `useServerList` hook (pagination, sorting, debounced search, query, keepPreviousData).
- [ ] **7.3 Admin** — Users (`/api/web/users`), Billing invoices (`/api/web/billing/invoices`, KPIs stay on `/billing`), Daily Report transactions (`/api/web/reports/sales/parcels`).
- [ ] **7.4 Super admin** — Users (`/api/super/users`), Merchants, Billing accounts (`/api/super/accounts`, KPIs from an all-rows call), account invoices (`/accounts/:id/billing/invoices`), Locations (`/overview/locations`), Report transactions (`/api/super/reports/sales/parcels`).
- [ ] **7.5 Exports** — Excel/PDF/Print fetch `limit=all` with the current filters.
- Gate per task: build + lint, live read-only check, mock check for writes. No design changes (same controls, data source moves to the server).

## Open Questions

1. **Branch base:** you're on `production`; plan branches off `main`. OK?
2. **Create location** = `POST /api/super/merchants`, which also needs the admin's username, password, full/short name, email. Extend `LocationDrawer` with those fields, or create locations only from the new Merchants page?
3. **SA billing:** backend model is per-owner accounts, per-location fee, fixed RM5.00 minimum, mark-paid with no method/reference. Replace the existing SA Billing page with Billing Accounts (drop global rate/minimum modal and mark-paid method/reference fields), or keep those pieces with Sample chips?
4. **Admin change own password:** backend has `PUT /api/web/users/:id/password` (no current-password check). Use it with own id, or keep mock + Sample chip?
5. **Admin `/billing` rework** to the new data reuses current components but changes what's shown (no running rate/minimum, adds carried forward, periods). OK to proceed, and keep the Dashboard billing widget re-wired?
6. **Test data:** is the Railway backend real production with real merchants, or a staging copy? If real, do we have test accounts/locations safe to write to and suspend? CHIP payment there may be live money — is test mode on (`payment.is_test`)?

## Decisions (2026-12-09)

- **Q1:** branches off `main`. Phases 1-2 (and onward) on `feat/live-auth` until told otherwise.
- **Q2:** follow the backend. Creating a location = `POST /api/super/merchants`; add the admin fields the design lacks (username, password, full name, short name, email, platform fee) to the location drawer.
- **Q4:** admin uses `PUT /api/web/users/:id/password` on their own id; super admin gets "not available yet".
- **Q5:** admin billing follows the backend data, but keeps the design's columns and cards; any column or figure the backend does not provide shows `<SampleTag/>` instead of a value.
- **Q3: decided (follow the backend).** One admin = one bill for all their locations. Super admin Billing is now account-centric: one row per billing owner (outstanding, overdue, days overdue, grace days, status), a drawer with the owner's invoices, grace days, suspend (reason) / unsuspend, and mark paid. Billing mock follows the same rules (carried forward under RM5.00, due = month end + grace days, overdue suspends). Not served and marked Sample: payment date/method/reference on mark paid, send reminder.
