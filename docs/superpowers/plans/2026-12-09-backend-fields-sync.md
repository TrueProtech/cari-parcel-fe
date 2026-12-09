# Backend Fields Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every "N/A · Waiting on backend" and "Not saved" tag with the real fields the backend deployed for the 7 items in `notes/HANDOFF-api.md`.

**Architecture:** All backend shapes are mapped in `src/api/live.ts` into `src/api/types.ts`. Pages only read mapped types. Mock (`src/api/mock/`) must keep matching `typeof liveApi`.

**Tech Stack:** React + TypeScript + Vite, TanStack Query.

**Spec:** `notes/HANDOFF-api.md` (items 1–7) + live probe results below.

## Global Constraints

- Live never estimates. A missing value shows an empty state or "N/A", never a computed guess.
- Money from the backend charge fields is already in RM (e.g. `7.5`), passed to `<Money>` / `fmtMoney` as is.
- Keep `.claude/`, `design/support.js` and tokens out of commits.
- Build must pass: `rtk npm run build` (and `npm run lint`).

## Probed live API (2026-12-09)

| # | Endpoint | Fields | Verified |
|---|----------|--------|----------|
| 1 | `GET /api/super/reports/sales?type&date&location_id` | top level `charges`, `charged_parcels`, `fee_rate` (null when no location chosen); each `locationTotals[]` row has `charges`, `charged_parcels`, `fee_rate` | yes |
| 2 | `GET /api/web/reports/sales?type&date` (manager token) | `charges`, `charged_parcels`, `fee_rate` | yes |
| 3 | same as 1 with `type=monthly&date=YYYY-MM&location_id=N` | `charges`, `charged_parcels` for that location | yes |
| 4 | `GET /api/super/overview` | `locations[].monthly` and `totals.monthly`: 12 × `{ month: "YYYY-MM", received }`, last = current month | yes |
| 5 | `GET /api/super/merchants[/:id]` | `short_name` (null so far), `status` ("Active") | read side only |
| 6 | `POST /api/super/merchants` `copy_from_location_id` | — | not verified (write) |
| 7 | invoice rows in `GET /api/super/accounts/:id/billing` | `paid_at`, `payment_method`, `payment_reference` | read side only |

Write-side names for 6–7 follow our request: POST body `copy_from_location_id`; mark-paid body `paid_at`, `method`, `reference` (also sent as `payment_method`, `payment_reference`). The auto-mode classifier blocked a validation probe, so these are confirmed only by the user's first real save.

## Review Focus

- A location with no charges in the period: shows `RM0.00` and "0 parcels charged", not N/A.
- Report with no location selected: top-level `fee_rate` is null; the admin web report always has it.
- Overview rows have no `short_name`; it comes from `/merchants`. Null short name falls back to `client_code`.
- Status `Inactive` must render (pill + filter), not only Active/Suspended.
- Marked-paid invoice without method/reference (old rows): drawer shows date, method/reference blank, no crash.

---

### Task 1: Charges in reports (items 1, 2)

**Files:** `src/api/types.ts`, `src/api/live.ts`, `src/api/mock/report.ts`, `src/api/mock/sa.ts`, `src/pages/sa/Report.tsx`, `src/pages/admin/DailyReport.tsx`

- [ ] `DailyReport`: add `charges?: number; chargedParcels?: number;` (keep `feeRate?`). `SaDailyReport.sites[]`: add `charges: number; chargedParcels: number`.
- [ ] `mapReport`: `charges: r.charges == null ? undefined : Number(r.charges)`, same for `chargedParcels` (`charged_parcels`), `feeRate` (`fee_rate`).
- [ ] `saDailyReport` sites map: add `charges`, `chargedParcels` from each `locationTotals` row.
- [ ] Mock report/sa: fill the same fields (check-in count × rate) so types match.
- [ ] `sa/Report.tsx`: System Revenue = `<Money value={r.charges} />`, context `` `${chargedParcels} parcels charged` `` ; N/A only when `charges` is undefined. If the sites table has room, add a "System Revenue" column from `sites[].charges`.
- [ ] `admin/DailyReport.tsx`: delete `billedFor`, the `billed` query, the `owner`/`isBillingOwner` gate for this card. Value `<Money value={r.charges} />`, context `` `${chargedParcels} checked in × RM${feeRate.toFixed(2)}` ``.
- [ ] `rtk npm run build`; commit "Show real system revenue and fee in reports".

### Task 2: Monthly charges for Home, Location, Billing card (items 1, 3)

**Files:** `src/api/live.ts`, `src/api/mock/sa.ts`, `src/pages/sa/Home.tsx`, `src/pages/sa/Location.tsx`, `src/pages/sa/LocationPanels.tsx`

- [ ] Add `saCharges(month: string /* YYYY-MM */, locationId?: number): Promise<{ charges: number; parcels: number }>` calling `/api/super/reports/sales` with `type: 'monthly'`. Mock equivalent.
- [ ] Home System Revenue: `saCharges(current month)`; value RM, context `` `${monLong(month)} so far · ${n} parcels charged` ``.
- [ ] Location KPI: same with `locationId`.
- [ ] `LocationBillingCard` "This month so far": same query (shared queryKey `['sa','charges',month,locationId]`), small text `` `${n} parcels charged` ``.
- [ ] Build; commit "Show this month's real charges on super admin pages".

**Decision baked in:** Home/Location are date-range pages but the backend only does day/month/year. The tile shows **this month so far**, not the selected range. (Open question for the user.)

### Task 3: Monthly performance (item 4)

**Files:** `src/api/live.ts`, `src/api/types.ts`

- [ ] `mapLocation`: `monthly: (l.monthly ?? []).map((m) => ({ month: m.month, received: Number(m.received ?? 0) }))`. Fix the "not served (Sample)" doc comment and the "last 6 months" type comment (now 12).
- [ ] Build; open check: Home cards, Locations table, Location PerformanceCard read from it unchanged.
- [ ] Commit "Map monthly parcels received from overview".

### Task 4: Location short name and status (item 5)

> **Ruling (during execution):** `PUT`/`POST /api/super/merchants` already use `short_name` and `status` for the location's **admin** (`status: Inactive` stops the admin signing in). Sending the location's values under those names could lock out the admin. Only the read side shipped; the Short Name and Status fields keep their "Not saved" tag until the backend names the location fields for writes. `SampleTag` stays.

**Files:** `src/api/types.ts`, `src/api/live.ts`, `src/components/sa/LocationDrawer.tsx`, `src/pages/sa/Location.tsx`, `src/pages/sa/Locations.tsx`

- [ ] `LocationStatus = 'Active' | 'Suspended' | 'Inactive'`; add Inactive to the drawer `STATUS` options and to the Location/Locations pills (muted).
- [ ] `saLocations`: take `short_name` and `status` from the merchants map; `shortName: m.short_name || l.client_code`; `status: l.suspended ? 'Suspended' : (m.status ?? l.status ?? 'Active')`.
- [ ] `saUpdateLocation`: send `short_name`, `status`.
- [ ] Drawer: drop `<SampleTag />` on Short Name and Status.
- [ ] Build; commit "Save location short name and status".

### Task 5: Copy settings on create (item 6)

- [ ] `saCreateLocation`: add `copy_from_location_id: input.copy_from || undefined`; drop its `<SampleTag />`.
- [ ] Build; commit "Copy settings from another location on create".

### Task 6: Payment details on mark paid (item 7)

**Files:** `src/api/live.ts`, `src/api/mock/billing.ts`, `src/components/billing/SaBillingModals.tsx`, `src/components/ui/SampleTag.tsx`, `src/components/ui/index.ts`

- [ ] `saMarkInvoicePaid(id, input: MarkPaidInput)`: POST body `{ paid_at, method, reference }`. Mock signature matches.
- [ ] `mapInvoice` payment: `{ paidAt, method: r.payment_method ?? '', reference: r.payment_reference ?? '' }`; remove the "show as Sample" comment.
- [ ] Modal: pass the form values; drop the 3 `<SampleTag />` and the "not sent (Sample)" comment.
- [ ] ~~No tags left: delete `SampleTag.tsx`~~ (kept: item 5 writes still pending).
- [ ] Build + lint; commit "Record payment date, method and reference".

### Task 7: Docs and handoff

- [ ] `notes/HANDOFF-api.md`: mark items 1–7 done, note 5–7 write names unverified.
- [ ] `.claude/handoff.md` update (gitignored).
- [ ] Final `rtk npm run build` + `npm run lint` output shown.
