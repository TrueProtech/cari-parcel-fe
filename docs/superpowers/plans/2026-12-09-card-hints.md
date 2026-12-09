# Card Hints and Home Empty Slot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every stat card explains what it counts on hover/focus; SA Home fills empty attention columns with an Add Location prompt.

**Spec:** `docs/superpowers/specs/2026-12-09-card-hints-design.md`

**Checks:** no test runner in this repo. Each task: `npm run build` (tsc + vite) and `npm run lint` (0 errors), then a browser check.

## Files
- Create `src/components/ui/Hint.tsx`: info icon button wrapped in the existing `Tooltip`. Export from `src/components/ui/index.ts`. Style `.hint-i` in `src/components/ui/ui.css`.
- Modify `SaKpi.tsx`, `KpiCard.tsx`, `BillKpi.tsx`: optional `hint?: string`, render `<Hint text={hint} />` after the label.
- Modify call sites below to pass `hint`; SA Report's custom System Revenue card and the admin Dashboard banner labels get `<Hint>` directly.
- Modify `src/pages/sa/Home.tsx`, `sa-home.css`: empty slot. `src/pages/sa/Locations.tsx`: `?add=1` opens the Add drawer.

## Task 1: Hint component + hints on every card
`Hint`: `<Tooltip content={text}><button type="button" className="hint-i" aria-label={text}>i-icon</button></Tooltip>`. Button so keyboard focus and tap both open it.

Copy ("range" = the page's date filter; pages without one use the backend default, last 30 days):

| Page | Card | Hint |
|---|---|---|
| SA Home, Location | System Revenue | Platform fees charged to locations this month so far. |
| SA Home | Location Sales | What recipients paid at all locations for parcels collected in the selected dates. |
| SA Location | Location Sales | What recipients paid at this location for parcels collected in the selected dates. |
| SA Home, Location | Total Parcels | Parcels added or collected in the selected dates. |
| SA Home, Location, Locations, Parcels | Overdue | Parcels on the shelf right now for more than the grace days. |
| SA Locations | Total Locations | Every location on the platform. |
| SA Locations, Parcels | Total Parcels | Parcels added or collected in the last 30 days. |
| SA Locations | Storage Used | Boxes in use right now out of total shelf capacity. |
| SA Parcels | Completed | Parcels collected by recipients in the last 30 days. |
| SA Parcels | In Collection | Parcels on the shelf right now, waiting for pickup. |
| SA Users | Total Users / Admins / Managers / Staff | Active accounts that can sign in (all / admin / manager / staff level). |
| SA Billing | Outstanding | Unpaid invoice amounts across all billing accounts. |
| SA Billing | Overdue | Unpaid invoices past their due date. Overdue accounts are suspended. |
| SA Billing | Suspended | Accounts blocked for an overdue invoice or suspended by hand. |
| SA Billing | Billing accounts | Admins who own and pay for one or more locations. |
| SA Billing account | Outstanding / Overdue | This account's unpaid invoices / those past due. |
| SA Billing account | This month so far | Platform fees this account has run up this month; invoiced on the 1st. |
| SA Billing account | Payment grace | Days after the 1st of next month before an invoice is due. |
| Admin Dashboard | Total Parcel | Parcels added or collected in the selected dates. |
| Admin Dashboard | Processed Parcel | Parcels collected by recipients in the selected dates. |
| Admin Dashboard | Collection Parcel | Parcels from the selected dates still waiting for pickup. |
| Admin Dashboard | Total Sales | What recipients paid for parcels collected in the selected dates. |
| Admin Dashboard banner | Amount due / so far / Next invoice | Unpaid invoices to pay now. / Platform fees for parcels checked in this month. / When this month's fees are invoiced. |
| Admin Billing | Amount due / so far / Next invoice / Paid to date | same three + Total of invoices you have paid. |
| Both reports | Total In (Received) | Parcels collected by recipients in this period, counted the way the old report did. |
| Both reports | Total Out (Completed) | Parcels collected by recipients in this period. |
| Both reports | Total Sales (Total Paid) | What recipients paid for parcels collected in this period. |
| Admin report | System Fee | Platform fees for parcels checked in during this period. |
| SA report | System Revenue | Platform fees charged for parcels checked in during this period. |

- [ ] Add `Hint`, props, call-site hints.
- [ ] Build + lint; hover and Tab-focus a card in the browser, tooltip shows; no overflow at 390px.
- [ ] Commit "Explain each stat card on hover".

## Task 2: Home empty slot
- In `Home.tsx`, after the cards in `.loc-grid`, when `attention.length < 4` render
  `<div className="loc-add" style={{ gridColumn: `span ${4 - attention.length}` }}>` with an `EmptyBox`-style icon, "Add another location", one line "Each new location gets its own admin, storage and billing.", and `<Link className="btn btn-primary btn-sm" to="/super-admin/locations?add=1">Add Location</Link>`.
- CSS: dashed border, centred column, `min-height` same as cards. Hidden (`display:none`) in the media queries where `.loc-grid` drops to 2 and 1 columns.
- `Locations.tsx`: `useSearchParams`; initial `adding` = `params.get('add') === '1'`; on close, drop the param (`setParams({}, { replace: true })`).
- [ ] Build + lint; desktop shows the slot spanning 2 columns, button opens Locations with the drawer open; tablet/mobile hide it.
- [ ] Commit "Offer Add Location in empty attention slots".
