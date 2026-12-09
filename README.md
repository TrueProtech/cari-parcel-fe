# CariParcel — Parcel Management System (frontend)

React single-page app for the CariParcel UI rework. It covers the admin area, the public parcel tracker and the new Super Admin area.

It runs on a built-in **mock API** by default, so you can use every screen without a backend.

## How it works

A parcel counter, like a campus mailroom.

1. **Parcel arrives.** Staff log it with its tracking number, shelf location and the recipient's matric number. Status: `Collection` (on the shelf, waiting to be picked up).
2. **Recipient picks it up.** Staff hand it over and record the payment. Status: `Completed`. The system saves who processed it and when.

Dashboard cards, for the selected date range:

| Card | Meaning |
| --- | --- |
| Total Parcel | All parcels (Processed + Collection) |
| Processed Parcel | Picked up and paid (`Completed`) |
| Collection Parcel | Still on the shelf, waiting for pickup |
| Total Sales | Amount paid for processed parcels |

Billing is separate: the platform charges each location a fee per parcel received (e.g. RM0.25), invoiced monthly. The dashboard banner shows the amount due and this month's running total.

## Quick start

Requires Node 20+.

```bash
npm install
npm run dev          # http://localhost:5173
```

Sign in with a mock account:

| Username | Password | Lands on |
|---|---|---|
| `admin` | `password` | Admin Dashboard (`/dashboard`) |
| `superadmin` | `password` | Super Admin Home (`/super-admin`) |

The public parcel tracker is at `/track`; no login is needed. In dev, its "fill a sample" link fills in a real mock student.

Mock data lives in memory, so a full page reload resets it.

> If Vite reports a missing package export after `npm install`, restart with `npm run dev -- --force` to clear its dependency cache.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check (`tsc -b`) and production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |

## Mock vs real backend

Two environment variables control which API the app uses. Put them in `.env.local`, which git ignores:

| Variable | Default | Meaning |
|---|---|---|
| `VITE_USE_MOCK` | `false` | `true` switches to local mock data (`src/api/mock`); live never mixes in mock data |
| `VITE_API_BASE` | `''` (same origin) | Base URL of the Laravel app, e.g. `https://parcel.example.com` |

The real client uses the Laravel session cookie and CSRF token (Sanctum style) and maps server validation errors (422) onto form fields. When the app and the API are on different origins, the backend must allow credentialed CORS.

Pages only use the typed functions in `src/api/index.ts`. If a live payload differs from what the UI expects, adjust the mapping in `src/api/live.ts`, not the pages.

## Project structure

```
src/
  api/             typed API: index.ts (switch), live.ts (Laravel), mock/ (in-memory backend)
  app/             router, auth + role guards, nav config
  components/
    ui/            buttons, Card, DataTable, DateField, Select, Modal, Toast, Field …
    layout/        AppShell (sidebar / tablet rail / phone pill nav), PageHeader
    charts/        ApexCharts wrappers (Sales, Parcel Analysis)
    config/        Storage Rules bar, parcel-type cards (Configuration + SA Location)
    sa/            Super Admin KPI cards, drawers, location-first pickers
  pages/           auth/, public/, admin/, sa/, dev/ (UI gallery, dev only)
  styles/          design tokens (light + dark) and globals
```

Design tokens are CSS variables in `src/styles/tokens.css`. The light/dark choice is remembered in `localStorage` under `pms-theme`.

In dev, `/dev/ui` shows every shared component on one page.

## Screens

| Area | Routes |
|---|---|
| Public | `/login`, `/track` |
| Admin | `/dashboard`, `/parcels`, `/daily-report`, `/users`, `/configuration` |
| Super Admin | `/super-admin`, `/super-admin/locations`, `/super-admin/locations/:id`, `/super-admin/parcels`, `/super-admin/users`, `/super-admin/daily-report` |

Super Admin Parcels and Users always work on one location. `?location=<id>` opens that location's list directly.

## Not yet connected to a real backend

- **Super Admin** runs on mock data only. Its endpoints don't exist yet (handover §15.8). The paths in `src/api/live.ts` are proposals.
- **Endpoints to confirm** with the backend team. These are not in the handover's endpoint list, and their guesses in `src/api/live.ts` are marked `TODO`:
  - user list
  - category list
  - storage rules read
  - current user + role (needed for real login)
  - the tracker's matric-number parameter name
- **Mock code ships in production builds today.** The mock modules are still bundled even with `VITE_USE_MOCK=false`. Fix this before release; the handover says sample data must not ship.

## Design reference

The design handover package (`ParcelMS-Handover/`) holds the design source files, reference screenshots and `HANDOVER.md`. It is kept locally and is not in this repository; ask the product owner for a copy.
