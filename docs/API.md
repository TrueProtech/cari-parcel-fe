# cari-parcel-be: API reference

One JSON API for the web admin (`cari-parcel-fe`) and the Flutter mobile app. It
runs on its own MySQL database, deployed on Railway. Design background:
`docs/superpowers/specs/2026-12-08-parcel-api-design.md`.

Contents: [Basics](#basics) · [Web](#web-apiweb) · [Super admin](#super-admin-apisuper) · [Public](#public-apiwebpublic) ·
[Mobile](#mobile-apimobile) · [Legacy](#legacy-api) ·
[Migrating the Flutter app](#migrating-the-flutter-app) ·
[Changes from the old server](#changes-from-the-old-server) · [Endpoint index](#endpoint-index)

## Basics

### Base URLs

Local default is `http://localhost:3003` (set `PORT` to change it). Production
runs on Railway; the domain is not decided yet.

`GET /health` (no auth) returns `200 {"status":"ok"}`, or
`503 {"status":"error","message":"Database unreachable"}` when the database
cannot be reached. Railway uses it as the deploy health check.

| Prefix | Who uses it | Auth |
|---|---|---|
| `/api/web` | `cari-parcel-fe` | web token, `admin` or `manager` |
| `/api/web/public` | anyone (public tracker, client picker) | none |
| `/api/super` | `cari-parcel-fe` super admin area | super admin token (from the same web login) |
| `/api/mobile` | Flutter app | mobile token, any role |
| `/api/payments` | CHIP payment callbacks | `X-Signature` (RSA, checked against CHIP's public key) |
| `/api` (legacy) | app builds that predate `/api/mobile` | request headers, no token. Temporary. |

All request and response bodies are JSON. Send `Content-Type: application/json`
on requests with a body.

### Authentication

1. `POST /api/web/auth/login` (web) or `POST /api/mobile/auth/login` (mobile)
   with `{ "username": "...", "password": "..." }`.
2. The response is `{ "user": {...}, "token": "<jwt>" }`. `user` never contains
   `password`.
3. Send the token on every other request:

```
Authorization: Bearer <token>
```

Token details:

| | Web | Mobile |
|---|---|---|
| Lifetime | 12 hours (`JWT_WEB_TTL`) | 30 days (`JWT_MOBILE_TTL`) |
| Who can log in | `admin`, `manager` | any active user |
| Refresh | none: log in again when it expires | none |

- A token carries the user id, the client (tenant) id and the audience (`web` or
  `mobile`). **A mobile token is refused on web routes and a web token on mobile
  routes** (401).
- The client is always taken from the token. Never send a client id; the API
  ignores `client_id`, `x-client-id` and `x-user-id` on `/api/web` and
  `/api/mobile`.
- On every request the user is reloaded from the database. If the user was
  deactivated (`status = "Inactive"`) or deleted, the token stops working at
  once (401). The role is read from the database too, so a role change takes
  effect without a new login.
- Logout is client-side: drop the token. `POST /api/web/auth/logout` exists but
  does nothing on the server. Tokens cannot be revoked before they expire.

#### 401 vs 403

| Status | Meaning | What to do |
|---|---|---|
| 401 | No token, bad or expired token, wrong audience, or the user is inactive/deleted. On login: wrong username or password. | Send the user to the login screen. |
| 403 | The token is valid but the role is not allowed. | Show "not allowed". Do not log out. |

Bodies: protected routes answer 401 `{ "message": "Unauthorized" }` and 403
`{ "message": "Forbidden" }`. Some routes have their own 403 message (listed per
endpoint).

### Errors

Every error is JSON with a `message`:

```json
{ "message": "Parcel not found" }
```

| Status | When |
|---|---|
| 400 | Missing or unusable input on a route that has no field-level validation |
| 401 | See above |
| 403 | Role not allowed |
| 404 | Unknown path (`{ "message": "Not found" }`), or an id that does not exist **or belongs to another client** |
| 409 | Conflict (relocation target just taken; mobile and legacy location change) |
| 422 | Field validation failed (below) |
| 500 | `{ "message": "Internal server error" }`. Details are in the server log. |

A request body that is not valid JSON returns 400 `{ "message": "Invalid JSON" }`.

### Validation errors (422)

`message` is the first error. `errors` maps each field name to a list of
messages, so you can show them next to the inputs:

```json
{
  "message": "The email field is required.",
  "errors": {
    "email": ["The email field is required."],
    "level": ["The selected level is invalid."]
  }
}
```

Messages:

| Message | Meaning |
|---|---|
| `The {label} field is required.` | Missing, `null` or empty after trimming |
| `The email field must be a valid email address.` | |
| `The selected level is invalid.` | `level` is not `staff`, `manager` or `admin` |
| `The {label} field must be a number.` | |
| `The {label} has already been taken.` | Duplicate `username`, `full_name` or `email` |

`{label}` is the field name with `_` replaced by a space (`max_items` becomes
`max items`). Other 422s (storage settings, report type) use the messages shown
on their endpoint.

### CORS

| Routes | Browser origins allowed |
|---|---|
| `/api/web/*` (not public), `/api/mobile/*` | Only those in `CORS_ORIGINS` (comma-separated). Empty means none. |
| `/api/web/public/*`, legacy `/api/*` | Any origin |

Add the `cari-parcel-fe` origin to `CORS_ORIGINS` or browser calls will fail the
preflight. The mobile app is not a browser, so CORS does not affect it.

### Data conventions

- `date_added` and `date_received` are strings `YYYY-MM-DD HH:mm:ss` in the
  **server's local time**, not ISO/UTC. Do not parse them as UTC. The server's
  `TZ` must match the old server's.
- Amounts are numbers in the shop's currency, not strings. (Checkout `summary`
  values are strings with two decimals, as in the old API.)
- `status` of a parcel is `Collection` (in storage) or `Completed` (collected).
- `location` is `PREFIX-SHELF-RUNNING`, for example `L-2-007`.

#### Parcel object

Used in most responses.

```json
{
  "id": 1042,
  "tracking_num": "MY2401234567",
  "location": "L-1-003",
  "added_by": "STF",
  "process_by": null,
  "matric_num": "A12345",
  "amount": 2,
  "total_paid": 0,
  "date_added": "2026-12-07 14:32:10",
  "date_received": null,
  "status": "Collection",
  "client_id": 1
}
```

`process_by`, `date_received` are `null` until checkout. `matric_num` can be
`null` or `""`.

#### User object

```json
{
  "id": 7,
  "username": "ahmad",
  "full_name": "Ahmad Bin Ali",
  "short_name": "AHM",
  "status": "Active",
  "level": "manager",
  "email": "ahmad@example.com",
  "date_registered": "2026-03-02T01:15:00.000Z",
  "client_id": 1
}
```

`date_registered` is the one ISO timestamp (UTC) in the API.

#### Config (category) object

```json
{ "id": 3, "type": "LARGE", "prefix": "L", "max_box": 10, "max_items": 20, "price": 2, "late_charge": 0.5, "client_id": 1 }
```

Capacity of a category is `max_box * max_items`. `prefix` is the first part of a
parcel's `location`.

---

## Web: `/api/web`

Base path `/api/web`. Every endpoint needs `Authorization: Bearer <web token>`
from an `admin` or `manager`, except `POST /auth/login`. Unless stated, all
data is the token's client only.

Common errors for every authenticated web endpoint:

| Status | Message | Cause |
|---|---|---|
| 401 | `Unauthorized` | No/invalid/expired/mobile token, or user inactive |
| 403 | `Forbidden` | Role is `staff` |

### POST /auth/login

No auth. Body:

| Field | Type | Required |
|---|---|---|
| `username` | string | yes |
| `password` | string | yes |

Response 200:

```json
{
  "user": { "id": 7, "username": "ahmad", "full_name": "Ahmad Bin Ali", "short_name": "AHM", "status": "Active", "level": "manager", "email": "ahmad@example.com", "date_registered": "2026-03-02T01:15:00.000Z", "client_id": 1 },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

Errors:

| Status | Message |
|---|---|
| 401 | `Incorrect username or password!` (also for inactive users, and for a missing field) |
| 403 | `Access Denied: You do not have permission to access the admin panel.` (role `staff`) |
| 403 | `This location's account is suspended. Please contact CariParcel.` (anyone but the billing owner, while suspended) |

The `user` object also has `suspended` and `billing_owner` (booleans). Show the
billing page when `billing_owner` is true. When `suspended` is true (only the
owner gets this far), show only the billing page. A super admin signs in here too and
gets `user.level: "superadmin"` (see [Super admin](#super-admin-apisuper)).

### POST /auth/logout

Auth: any valid web token (not limited to admin or manager; the frontend should
check `user.level`). No body. Response 200 `{ "message": "Logged out" }`. Does
nothing on the server; discard the token.

### GET /auth/me

Auth: any valid web token (not limited to admin or manager; the frontend should
check `user.level`). Response 200 `{ "user": { ...User object } }`. Use it on page
load to check the stored token is still good.

### GET /dashboard

Query:

| Param | Type | Required | Notes |
|---|---|---|---|
| `startDate` | `YYYY-MM-DD` | no | Default: 30 days before today |
| `endDate` | `YYYY-MM-DD` | no | Default: today |

A missing or empty `startDate` defaults to 30 days before today, even when only
`endDate` is sent. A missing `endDate` defaults to today. Invalid input is
rejected with 422 (field-keyed, see Errors below). Each `series` point is the sum for that day: `sales` adds `total_paid` of the parcels counted on that day.

Response 200:

```json
{
  "range": { "startDate": "2026-12-01", "endDate": "2026-12-03" },
  "kpis": { "totalParcels": 41, "collection": 28, "completed": 13, "totalSales": 36.5 },
  "series": [
    { "date": "2026-12-01", "sales": 12, "collection": 9, "completed": 4 },
    { "date": "2026-12-02", "sales": 0, "collection": 0, "completed": 0 },
    { "date": "2026-12-03", "sales": 24.5, "collection": 19, "completed": 9 }
  ],
  "storage": {
    "capacity": 800,
    "inStorage": 150,
    "usagePercent": 18.8,
    "types": [
      { "type": "LARGE", "prefix": "L", "capacity": 200, "used": 60, "overdue": 4, "usagePercent": 30 },
      { "type": "SMALL", "prefix": "S", "capacity": 600, "used": 90, "overdue": 2, "usagePercent": 15 }
    ]
  },
  "overdue": {
    "total": 6,
    "items": [ { "id": 981, "tracking_num": "MY2400099887", "location": "L-1-002", "status": "Collection", "date_added": "2026-11-20 10:05:44", "...": "full parcel object" } ]
  },
  "latest": [ { "id": 1042, "tracking_num": "MY2401234567", "status": "Collection", "...": "full parcel object" } ]
}
```

(`...` entries stand for the remaining fields of the parcel object.)

| Part | Scope | Meaning |
|---|---|---|
| `range` | | The dates actually used |
| `kpis` | date range | `totalParcels`, `collection`, `completed` count parcels added or received in the range. `totalSales` is the sum of `total_paid` of completed parcels received in the range. |
| `series` | date range | One entry for every day from `startDate` to `endDate`, oldest first, zeros where nothing happened. A completed parcel counts on its `date_received` day, others on their `date_added` day. `sales` is the sum of `total_paid`. |
| `storage` | **now** (not the range) | What is on the shelves today; the same figures as mobile `GET /parcels/stats`. `usagePercent` has one decimal. |
| `overdue` | **now** | In-storage parcels added before midnight of today minus the client's grace days. `total` is the full count; `items` has at most 10, oldest first. Same rule as `GET /parcels?overdue=true`. |
| `latest` | date range | At most 10 parcels in the range, newest `id` first. Link "View all" to `GET /parcels`. |

Errors: 401, 403, and 422 `{ message, errors }`:

| Field key | Message | When |
|---|---|---|
| `startDate` | `The start date field must be a valid date.` | Not a real `YYYY-MM-DD` day, or not a string |
| `endDate` | `The end date field must be a valid date.` | Not a real `YYYY-MM-DD` day, or not a string |
| `endDate` | `The end date must be a date after or equal to start date.` | End before start |
| `endDate` | `The date range may not be longer than 366 days.` | More than 366 days from start to end, inclusive |

### GET /parcels

Paginated parcel list (replaces the DataTables request of the old server).

Query:

| Param | Type | Default | Notes |
|---|---|---|---|
| `page` | integer >= 1 | `1` | A missing or invalid value (0, negative, text) falls back to 1 |
| `limit` | integer >= 1 or `all` | `25` (also used when invalid) | `all` returns every matching row (use it for Excel/PDF/Print export) |
| `search` | string | | Matches part of `tracking_num` |
| `startDate`, `endDate` | `YYYY-MM-DD` | | Send both. Matches parcels added **or** received in the range. |
| `status` | `All`, `Collection`, `Completed` | `All` | |
| `overdue` | `true` | | In-storage parcels past the grace period. Forces `status` to `Collection`. |
| `sort` | a parcel field name | `id` | An unknown name falls back to `id` (no error) |
| `order` | `asc`, `desc` | `desc` | Ties are broken by `id` descending |

Response 200:

```json
{
  "data": [ { "id": 1042, "tracking_num": "MY2401234567", "location": "L-1-003", "added_by": "STF", "process_by": null, "matric_num": "A12345", "amount": 2, "total_paid": 0, "date_added": "2026-12-07 14:32:10", "date_received": null, "status": "Collection", "client_id": 1 } ],
  "total": 318,
  "page": 1,
  "limit": 25
}
```

`total` is the number of rows matching the filters. With `limit=all`, `limit` is
returned as the string `"all"`. Errors: 401, 403.

### DELETE /parcels/:id

`:id` is the numeric parcel `id`. Response 200 `{ "message": "Parcel deleted" }`.
Audit entry: `DELETE` / `PARCEL`.

| Status | Message |
|---|---|
| 404 | `Parcel not found` (also for another client's parcel) |

### GET /reports/sales

Sales report. Counts parcels by the date they were **received** (checked out), so `totalIn` is the number of parcels received in the period (same as the old page). `date` in the response echoes the date used.

Query:

| Param | Type | Default |
|---|---|---|
| `type` | `daily`, `monthly`, `yearly` | `daily` |
| `date` | `YYYY-MM-DD` for daily, `YYYY-MM` for monthly, `YYYY` for yearly | today / this month / this year |

Response 200:

```json
{
  "type": "daily",
  "date": "2026-12-03",
  "totalIn": 12,
  "totalOut": 12,
  "totalSales": 31.5,
  "locationBreakdown": { "L": { "in": 5, "out": 5, "sales": 17 }, "S": { "in": 7, "out": 7, "sales": 14.5 } },
  "personBreakdown": { "MGR": { "count": 4, "amount": 10 }, "STF": { "count": 8, "amount": 21.5 } },
  "totalProcessed": 12,
  "totalProcessedAmount": 31.5,
  "parcels": [ { "id": 1030, "tracking_num": "MY2400055511", "status": "Completed", "...": "full parcel object, newest id first" } ]
}
```

These are the same keys and values the old report page received.
`locationBreakdown` is keyed by the first letter of `location`; `personBreakdown`
by the `process_by` short name.

| Status | Message |
|---|---|
| 422 | `The selected type is invalid.` (`errors.type`) |

### Users

#### GET /users

Response 200: array of User objects for the client (no `password`).

#### POST /users

Body (all required):

| Field | Type | Rule |
|---|---|---|
| `username` | string | unique |
| `full_name` | string | unique |
| `short_name` | string | |
| `email` | string | valid email, unique |
| `level` | string | `staff` or `manager`. Admins are created by the super admin only. |
| `password` | string | stored as given (no hashing yet) |

Response 201: the created User object (no `password`). Errors: 422 per field
(see [Validation errors](#validation-errors-422)).

#### PUT /users/:id

Body: `full_name`, `short_name`, `email`, `level` (all required). Other fields
are ignored; use the endpoint below for the password. Response 200: the updated
User object. Errors: 404 `User not found`; 422 as above (`level: "admin"` is
invalid for a staff or manager).

The location's **admin** account can only be edited by that admin, and its
`level` must stay `admin` (or be left out). Anyone else, or a level change, gets
403 `Admins are managed by CariParcel.`

#### PUT /users/:id/password

Body: `{ "password": "newpass" }` (required). Response 200 `{ "message": "Password reset successfully" }`.
Errors: 404 `User not found`; 422 `The password field is required.`; 403
`Admins are managed by CariParcel.` when a manager resets the admin.

#### DELETE /users/:id

Does not delete the row: sets `status = "Inactive"`. The user can no longer log
in and their existing tokens stop working. Response 200 `{ "message": "User deactivated successfully" }`.
Errors: 404 `User not found`; 403 `Admins are managed by CariParcel.` for the
admin (the super admin deactivates it through `PUT /api/super/merchants/:id`).

### Categories and storage settings

#### GET /configs

Response 200:

```json
{
  "categories": [
    { "id": 3, "type": "LARGE", "prefix": "L", "max_box": 10, "max_items": 20, "price": 2, "late_charge": 0.5, "client_id": 1 }
  ],
  "settings": { "grace_days": 3, "max_late_days": 14 }
}
```

`grace_days`: free days before late charges start (and before a parcel counts as
overdue). `max_late_days`: cap on charged late days.

#### POST /configs

Body (all required): `type` (string), `prefix` (string), `max_box`,
`max_items`, `price`, `late_charge` (numbers; numeric strings are accepted).
Response 201: the created config object. Audit: `CREATE` / `CONFIG`.
Errors: 422 per field.

#### PUT /configs/:id

Body: any of the same six fields. Fields you send are checked the same way as
on create; fields you omit are left alone. Response 200: the updated config.
Audit: `UPDATE` / `CONFIG`. Errors: 404 `Config not found`; 422 per field.

#### DELETE /configs/:id

Response 200 `{ "message": "Category deleted" }`. Audit: `DELETE` / `CONFIG`.
Errors: 404 `Config not found`.

#### PUT /settings/storage

Body:

| Field | Type | Rule |
|---|---|---|
| `grace_days` | integer | whole number, 0 or more |
| `max_late_days` | integer | whole number, 1 or more |

Response 200 `{ "grace_days": 3, "max_late_days": 14 }`. Audit:
`UPDATE` / `CLIENT_SETTINGS`.

Errors: 422 with `errors.grace_days = ["Grace days must be a whole number of 0 or more."]`
and/or `errors.max_late_days = ["Max late days must be a whole number of 1 or more."]`.

### GET /audit-logs

**Admin only**: a `manager` gets 403 `Forbidden`. Response 200: array of the
latest 1000 entries for the client, newest first.

```json
[
  {
    "id": 5120,
    "user_id": 7,
    "user_name": "ahmad",
    "action": "DELETE",
    "resource_type": "PARCEL",
    "resource_id": "MY2401234567",
    "details": "{\"location\":\"L-1-003\",\"status\":\"Collection\"}",
    "ip_address": "::1",
    "client_id": 1,
    "timestamp": "2026-12-08T03:14:00.000Z"
  }
]
```

`details` is a JSON **string**; parse it before showing it. `timestamp` is ISO
(UTC). Actions you will see: `CREATE`, `UPDATE`, `DELETE`; resource types
include `PARCEL`, `APP - PARCEL` (deleted from the mobile app), `PARCEL_LOCATION`,
`CONFIG`, `CLIENT_SETTINGS`.

### Billing (platform fee)

**Admin only**, and only for a **billing owner**. Another admin gets 403
`Billing is handled by the admin who owns this location.` A `manager` gets 403
`Forbidden`.

How billing works:

- **Owner:** every location has a billing owner, one admin set by the super
  admin. One admin can own several locations, and all their fees go on **one
  bill**. Login and `/auth/me` return `user.billing_owner: true` for owners.
- **Fee:** every parcel checked in (mobile or legacy check-in) adds its
  location's platform fee to the owner's bill. The default is RM0.20, set per
  location. The fee is recorded at check-in and stays charged if the parcel is
  deleted. A rejected check-in is not charged.
- **Invoices:** fees are billed per calendar month (server `TZ`). The current
  month is `Open`. After a month ends it becomes invoice
  `INV-<owner id, 4 digits>-<YYYYMM>`, e.g. `INV-0007-202611`:
  - `amount` = this month's `charges` + `carried_in`, the previous invoice's
    amount if that one was carried forward.
  - RM5.00 or more (`minimum_payable`): `Unpaid`.
  - Under RM5.00: `Carried forward`. Nothing is owed and the amount moves to the
    next invoice.
- **Due date:** `payment_grace_days` after the month ends. The super admin sets
  it per owner admin; the default is 14. For November with 14 days, `due_date`
  is `2026-12-15`.
- **Automatic suspension:** once an `Unpaid` invoice is past its due date, it
  is `overdue` and the account is **suspended**. Every location the admin owns
  is blocked (see [Suspension](#suspension)) until a super admin marks the
  invoice `Paid`, and access returns at once.
- **Manual suspension:** a super admin can also suspend an account by hand,
  e.g. while a dispute is sorted out. Paying does not lift it; only a super
  admin unsuspend does.

Amounts are strings with 2 decimals, in `MYR`.

#### GET /billing

Response 200:

```json
{
  "currency": "MYR",
  "minimum_payable": "5.00",
  "online_payment": true,
  "payment_grace_days": 14,
  "account": {
    "id": 7,
    "username": "ahmad",
    "full_name": "Ahmad Bin Ali",
    "email": "ahmad@example.com",
    "locations": [
      { "id": 1, "name": "KM Johor", "client_code": "KM", "rate": "0.20" },
      { "id": 4, "name": "KM Melaka", "client_code": "KMM", "rate": "0.20" }
    ]
  },
  "suspended": false,
  "suspended_for_overdue": false,
  "suspended_manually": false,
  "suspended_at": null,
  "suspend_reason": null,
  "current": {
    "period": "2026-12",
    "parcel_count": 21,
    "charges": "4.20",
    "carried_in": "3.00",
    "amount": "7.20",
    "status": "Open",
    "locations": [
      { "id": 1, "name": "KM Johor", "client_code": "KM", "parcel_count": 12, "charges": "2.40" },
      { "id": 4, "name": "KM Melaka", "client_code": "KMM", "parcel_count": 9, "charges": "1.80" }
    ]
  },
  "outstanding": "0.00",
  "overdue": "0.00",
  "invoices": [
    {
      "id": 2,
      "invoice_no": "INV-0007-202611",
      "period": "2026-11",
      "parcel_count": 10,
      "charges": "2.00",
      "carried_in": "1.00",
      "amount": "3.00",
      "status": "Carried forward",
      "issued_at": "2026-12-01 09:12:44",
      "paid_at": null,
      "due_date": null,
      "overdue": false,
      "days_overdue": 0
    }
  ]
}
```

`outstanding` is the sum of `Unpaid` invoices; `overdue` is the part past its
due date. `suspended` is true while any invoice is overdue
(`suspended_for_overdue`) or a super admin has suspended the account
(`suspended_manually`, with `suspended_at` and `suspend_reason`). `current.carried_in`
is the balance that will be added to this month's invoice. `invoices` are newest
first. A month with no parcels has no invoice, and a carried balance waits for
the next month that has one.

#### GET /billing/periods/:period

`period` is `YYYY-MM`. Response 200: the month's totals, split by location and
by day.

```json
{
  "currency": "MYR",
  "period": "2026-11",
  "status": "Carried forward",
  "invoice": { "id": 2, "invoice_no": "INV-0007-202611", "period": "2026-11", "parcel_count": 3, "charges": "0.60", "carried_in": "1.00", "amount": "1.60", "status": "Carried forward", "issued_at": "2026-12-01 09:12:44", "paid_at": null, "due_date": null, "overdue": false, "days_overdue": 0 },
  "parcel_count": 3,
  "charges": "0.60",
  "locations": [
    { "id": 1, "name": "KM Johor", "client_code": "KM", "parcel_count": 3, "charges": "0.60" }
  ],
  "days": [
    { "date": "2026-11-05", "parcel_count": 2, "amount": "0.40" },
    { "date": "2026-11-20", "parcel_count": 1, "amount": "0.20" }
  ]
}
```

`charges`, `locations` and `days` cover this month's parcels only;
`invoice.amount` adds any carried balance. `status`: `Open` (current month,
`invoice` is `null`), `Unpaid`, `Paid` or `Carried forward` (from the invoice),
or `No charges` (an ended or future month without parcels).

| Status | Message |
|---|---|
| 422 | `The period must be in YYYY-MM format.` (`errors.period`) |

#### POST /billing/invoices/:invoice_no/pay

Starts an online payment (CHIP) for one of the owner's `Unpaid` invoices. No
body. Works while the account is suspended. Response 201:

```json
{
  "invoice": { "invoice_no": "INV-0007-202610", "amount": "6.00", "status": "Unpaid", "due_date": "2026-11-15", "overdue": true, "...": "as in GET /billing" },
  "payment": {
    "id": 3,
    "provider": "CHIP",
    "purchase_id": "d6c1…",
    "amount": "6.00",
    "status": "created",
    "paid": false,
    "checkout_url": "https://gate.chip-in.asia/p/d6c1…/",
    "is_test": false,
    "created_at": "2026-12-08 10:15:02",
    "paid_at": null
  }
}
```

Send the browser to `payment.checkout_url`. Calling it again while that
checkout is still open returns the same one instead of opening a second. If
that earlier checkout turns out to be paid already, the answer is 200 with the
`Paid` invoice and `checkout_url: null`: check `invoice.status` before
redirecting.

When the admin finishes, CHIP sends them to `BILLING_RETURN_URL` with
`?invoice=<invoice_no>&payment=success|failed|cancelled`. `success` only
means CHIP accepted the payment: call the status check below to confirm it.
The invoice turns `Paid` when CHIP confirms (server to server), and an
overdue suspension lifts straight away.

| Status | Message |
|---|---|
| 400 | `Invoice <no> is already paid`, or the carried-forward message |
| 404 | `Invoice <no> not found` (also another owner's invoice) |
| 502 | CHIP could not be reached or refused the request; try again |
| 503 | `Online payment is not available yet. Please contact CariParcel.` (CHIP not configured) |

#### GET /billing/invoices/:invoice_no/payment

The invoice and its latest payment (`payment: null` if none was started).
While that payment is unfinished it is checked with CHIP first, so this also
settles a paid invoice when the callback has not arrived. Call it when the admin
returns from CHIP; poll every few seconds for up to a minute if
`invoice.status` is still `Unpaid`. Same response shape as the pay call,
status 200. `payment.checkout_url` is `null` once the checkout can no longer
be paid.

#### Suspension

A location is suspended while its billing owner has an overdue invoice or has
been suspended by a super admin:

| Who | What happens |
|---|---|
| Mobile app (any role) | Login 403; every request 403 |
| Web `manager`, and any `admin` who is not the owner | Login 403; every request 403 |
| The owner admin (web) | Login works, with `user.suspended: true`. Only `/api/web/billing*`, `/auth/me` and `/auth/logout` work; everything else is 403 |
| Legacy `/api/*` naming that client | 403 |
| Public tracker | Still works, so students can still find their parcels |

Blocked requests return 403
`{ "message": "This location's account is suspended. Please contact CariParcel.", "code": "ACCOUNT_SUSPENDED" }`.
A blocked login has the same message without `code`. This applies to tokens
issued before the suspension too. A location with no billing owner is never
suspended.

---

## Super admin: `/api/super`

Platform staff who oversee every location. Super admins are stored apart from
location users, with hashed passwords. The first one is created by
`npm run db:setup` from `SEED_SUPER_USERNAME`, `SEED_SUPER_PASSWORD` and
`SEED_SUPER_EMAIL`.

**Sign in** with the normal `POST /api/web/auth/login`. For a super admin the
response is `{ "user": { "id", "username", "full_name", "email", "level": "superadmin" }, "token" }`.
Route by `user.level`. That token works only on `/api/super/*`, and web or
mobile tokens get 401 there. CORS follows `CORS_ORIGINS`.

Writes are audited with `user_name` `SA:<username>`, on the location concerned
(for an account, the owner admin's own location). The location's admin can see
them in `GET /api/web/audit-logs`.

Suspension is automatic for overdue invoices (see [Billing](#billing-platform-fee)).
The super admin sees and manages every location (parcels, reports, users,
categories), creates merchants, sets each account's grace days, assigns
owners, records payments, and can suspend or unsuspend an account by hand.

### GET /me

Response 200 `{ "user": { ...super admin, "level": "superadmin" } }`.

### Merchants

A merchant is one location and its admin, who is also the location's billing
owner. Merchant object:

```json
{
  "id": 3,
  "name": "Kolej Mawar",
  "client_code": "KM2",
  "status": "Active",
  "platform_fee": "0.20",
  "admin": { "id": 9, "username": "mawar", "full_name": "Mawar Admin", "short_name": "MWR", "email": "mawar@example.com", "status": "Active" },
  "payment_grace_days": 14,
  "outstanding": "0.00",
  "overdue": "0.00",
  "suspended": false,
  "suspended_for_overdue": false,
  "suspended_manually": false
}
```

`id` is the location id (also used by `/locations`). `admin` is `null` for a
location without a billing owner; then the billing fields are zero and
`suspended` is false.

#### GET /merchants

Response 200: array of Merchant objects, by name.

#### GET /merchants/:id

Response 200: one Merchant. 404 `Merchant not found`.

#### POST /merchants

Creates the location and its admin in one step; the admin owns the location.

| Field | Rule |
|---|---|
| `name` | required, location name, max 150 |
| `client_code` | required, letters, numbers, `-`, `_`; stored upper case; unique |
| `platform_fee` | optional, RM per parcel, e.g. `"0.20"` (default). 0.00 to 100.00 |
| `username` | required, the admin's login, unique |
| `password` | required, at least 8 characters |
| `full_name` | required, unique |
| `short_name` | required, max 20 (shown as `added_by` on parcels) |
| `email` | required, valid, unique |

Response 201: the Merchant. 422 lists every failing field (a taken
`client_code`, `username`, `full_name` or `email` too); nothing is created.
Audited as `CREATE MERCHANT`.

#### PUT /merchants/:id

Partial update; send only what changes. Location: `name`, `platform_fee`
(applies to check-ins from then on). Admin: `username`, `full_name`,
`short_name`, `email`, `status` (`Active` or `Inactive`; `Inactive` stops
the admin logging in). Response 200: the Merchant. 400 `Nothing to update` or
`This merchant has no admin`; 422 per field. Audited as `UPDATE MERCHANT` with
`{ field: { from, to } }`.

#### PUT /merchants/:id/password

Body `{ "password": "…" }`, at least 8 characters. Sets the merchant admin's
password. Response 200 `{ "message": "Password reset successfully" }`.
Audited as `RESET PASSWORD USER`.

### GET /accounts

Billing accounts: every admin who owns a location or has invoices. Before
answering, it issues any invoice that is due, so suspensions show even if the
admin never opened billing. Sorted by `max_days_overdue`, most overdue first.
Suspended accounts come first. `?flagged=true` returns only suspended accounts
(overdue or manual).

```json
[
  {
    "id": 7,
    "username": "ahmad",
    "full_name": "Ahmad Bin Ali",
    "email": "ahmad@example.com",
    "locations": [{ "id": 1, "name": "KM Johor", "client_code": "KM", "rate": "0.20" }],
    "payment_grace_days": 14,
    "outstanding": "6.00",
    "overdue": "6.00",
    "overdue_invoices": 1,
    "max_days_overdue": 23,
    "suspended": true,
    "suspended_for_overdue": true,
    "suspended_manually": false,
    "suspended_at": null,
    "suspend_reason": null
  }
]
```

### GET /accounts/:id/billing

`:id` is the owner admin's user id. Response 200: the same body as
`GET /api/web/billing` for that admin. 404 `Billing account not found` (not an
admin, or owns nothing and has no invoices).

### PUT /accounts/:id/billing

Sets the admin's payment grace period. Body `{ "payment_grace_days": 14 }`: a
whole number from 0 to 365. It applies at once to all their unpaid invoices, so
raising it can lift a suspension straight away, and lowering it can start one.
Response 200: the same body as `GET /accounts/:id/billing`. Audit: `UPDATE` /
`BILLING_SETTINGS`.

| Status | Message |
|---|---|
| 422 | `The payment grace days must be a whole number from 0 to 365.` |
| 404 | `Billing account not found` |

### POST /accounts/:id/suspend

Suspends the account by hand: every location the admin owns is blocked, as for
an overdue invoice. Body `{ "reason": "Contract review" }` (optional, up to 255
characters). Response 200: the same body as `GET /accounts/:id/billing`, with
`suspended_manually: true`. Paying invoices does not lift it. Audit: `SUSPEND` /
`ACCOUNT`.

| Status | Message |
|---|---|
| 400 | `Account is already suspended` |
| 422 | `The reason may not be greater than 255 characters.` |
| 404 | `Billing account not found` |

### POST /accounts/:id/unsuspend

Lifts the **manual** suspension only. If an invoice is also overdue, the account
stays suspended (`suspended_for_overdue: true`) until it is paid or the grace
days are raised. Response 200: the same body as `GET /accounts/:id/billing`.
Audit: `UNSUSPEND` / `ACCOUNT`.

| Status | Message |
|---|---|
| 400 | `Account is not suspended` |
| 400 | `Account is suspended for an overdue invoice: mark it paid or raise the grace days` (no manual suspension to lift) |
| 404 | `Billing account not found` |

### GET /locations

Every location with its billing owner and whether it is suspended:

```json
[
  { "id": 1, "name": "KM Johor", "client_code": "KM", "status": "Active", "owner": { "id": 7, "username": "ahmad", "full_name": "Ahmad Bin Ali" }, "suspended": false },
  { "id": 5, "name": "KM Perak", "client_code": "KMP", "status": "Active", "owner": null, "suspended": false }
]
```

`owner: null` means nobody is billed for that location yet. Its fees are
recorded, and they go to the first owner assigned.

### PUT /locations/:id/owner

Body `{ "admin_id": 7 }`: an active user with level `admin`, from any location.
Response 200 `{ "location": { "id", "name", "client_code", "owner_id" } }`.
Audit: `UPDATE` / `BILLING_OWNER`. The location's fees that have no owner yet
move to this admin. Fees already billed to a previous owner stay with them.

| Status | Message |
|---|---|
| 422 | `The selected admin is invalid.` / `The admin id field is required.` (`errors.admin_id`) |
| 404 | `Location not found` |

### POST /invoices/:invoice_no/pay

Marks an `Unpaid` invoice `Paid` (paying an already `Paid` one changes nothing).
If it was the account's last overdue invoice, the suspension lifts at once.
Response 200 `{ "invoice": {...} }`. Audit: `PAID` / `INVOICE`. Also available
as `npm run billing:mark-paid -- <invoice_no>`.

| Status | Message |
|---|---|
| 404 | `Invoice INV-0007-202611 not found` |
| 400 | `Invoice INV-0007-202610 is under the RM5.00 minimum and was carried into the next invoice` |

### Across locations

These reuse the admin endpoints' rules and response shapes, for every location
at once or one picked with `location_id`. An unknown `location_id` is 422
`The selected location id is invalid.` (`errors.location_id`). Writes are
audited on the location concerned as `SA:<username>`.

#### GET /overview

Home and Locations pages. Query: `startDate`, `endDate` (`YYYY-MM-DD`, same
defaults and 422 rules as [GET /dashboard](#get-dashboard): last 30 days).

```json
{
  "range": { "startDate": "2026-11-09", "endDate": "2026-12-09" },
  "trend_days": ["2026-11-26", "…", "2026-12-09"],
  "totals": {
    "locations": 2,
    "suspended": 0,
    "kpis": { "totalParcels": 3, "collection": 2, "completed": 1, "totalSales": 2.5 },
    "in_storage": 3,
    "capacity": 11,
    "usage_percent": 27.3,
    "overdue": 3,
    "users": 4,
    "trend": [0, 0, 1, 2]
  },
  "locations": [
    {
      "id": 1,
      "name": "Org A",
      "client_code": "KM",
      "status": "Active",
      "owner": { "id": 1, "username": "admin", "full_name": "Admin" },
      "suspended": false,
      "kpis": { "totalParcels": 2, "collection": 1, "completed": 1, "totalSales": 2.5 },
      "in_storage": 2,
      "capacity": 8,
      "usage_percent": 25,
      "overdue": 2,
      "users": { "total": 3, "admin": 1, "manager": 1, "staff": 1 },
      "trend": [0, 0, 1, 1]
    }
  ]
}
```

- `kpis` cover the range, with the same rules as the admin dashboard.
- `in_storage`, `capacity`, `usage_percent` and `overdue` are **now**.
- `users` counts users who are not `Inactive`.
- `trend` is parcels added per day for the 14 days ending `endDate`, aligned
  with `trend_days` (oldest first).
- `locations` are by name.

#### GET /locations/:id/dashboard

One location's dashboard: the [GET /dashboard](#get-dashboard) response plus
`location: { id, name, client_code }`. Same query. 404 `Location not found`.

#### GET /parcels

The [GET /parcels](#get-parcels) list across all locations. Same query, plus
optional `location_id`. Each row adds `location_id` and `location_name`.
`overdue=true` applies each location's own grace days.

#### DELETE /parcels/:id

Deletes a parcel in any location. Response 200 `{ "message": "Parcel deleted" }`.
404 `Parcel not found`. Audit: `DELETE` / `PARCEL`.

#### GET /reports/sales

The [GET /reports/sales](#get-reportssales) report across all locations. Same
query, plus optional `location_id`. Adds:

- `location`: `{ id, name, client_code }`, or `null` for all;
- `locationTotals`: `[{ id, name, client_code, in, out, sales }]` by name;
- `location_id` and `location_name` on each of `parcels`.

`locationBreakdown` (by slot letter) and `personBreakdown` (by short name) add
up across locations.

#### GET /users

Users of every location (optional `location_id`), by location then name.
User objects (no `password`) plus `location_id` and `location_name`.
Inactive users are included; check `status`.

#### POST /users

Creates a `staff` or `manager` in a location. Body: `location_id` (required)
and the [POST /users](#post-users) fields. `level: "admin"` is 422: admins come
with their merchant ([POST /merchants](#post-merchants)). Response 201: the
user. Audit: `CREATE` / `USER`.

#### PUT /users/:id

Body as [PUT /users/:id](#put-usersid). Works on any user, including a
merchant admin's profile; an admin's `level` cannot change (403
`Admins are managed by CariParcel.`), and nobody can be made admin. Response
200: the user. 404 `User not found`. Audit: `UPDATE` / `USER`.

#### PUT /users/:id/password

Body `{ "password": "…" }`. Response 200 `{ "message": "Password reset successfully" }`.
Audit: `RESET PASSWORD` / `USER`.

#### DELETE /users/:id

Sets `status` to `Inactive`, admins included. Response 200
`{ "message": "User deactivated successfully" }`. Audit: `DEACTIVATE` / `USER`.

### One location's categories and storage rules

The admin's [Categories and storage settings](#categories-and-storage-settings)
endpoints, for location `:id` (404 `Location not found`). Same bodies, rules
and responses. Audited.

| Method | Path |
|---|---|
| GET | `/locations/:id/configs` returns `{ location, categories, settings }` |
| POST | `/locations/:id/configs` |
| PUT, DELETE | `/locations/:id/configs/:configId` (404 for another location's category) |
| PUT | `/locations/:id/settings/storage` |

---

## Public: `/api/web/public`

No token. Open CORS. Meant for the public tracking page and an organisation
picker.

### GET /clients

Response 200: array of active clients.

```json
[ { "id": 1, "name": "Kolej Kediaman Mawar", "client_code": "KKM", "status": "Active", "grace_days": 3, "max_late_days": 14 } ]
```

### GET /parcels/search

Query:

| Param | Type | Required |
|---|---|---|
| `tracking_num` | string (exact match) | yes |
| `client_code` | string | no. Without it, parcels with that tracking number are returned from **all** clients. |

Response 200: array of parcel objects, newest `date_added` first, each with
`organization` and `client` (the same value) of `{ "name", "client_code" }`.

```json
[
  {
    "id": 1042, "tracking_num": "MY2401234567", "location": "L-1-003", "added_by": "STF",
    "process_by": null, "matric_num": "A12345", "amount": 2, "total_paid": 0,
    "date_added": "2026-12-07 14:32:10", "date_received": null, "status": "Collection", "client_id": 1,
    "organization": { "name": "Kolej Kediaman Mawar", "client_code": "KKM" },
    "client": { "name": "Kolej Kediaman Mawar", "client_code": "KKM" }
  }
]
```

| Status | Message |
|---|---|
| 400 | `Tracking number is required` |
| 404 | `Invalid organization code` (unknown `client_code`) |

An unknown tracking number is not an error: you get `[]`. This endpoint is
ported as is: it returns full rows (matric number, amounts), and the matric typed
on the tracker page is not checked by the server.

---

## Mobile: `/api/mobile`

Base path `/api/mobile`. Every endpoint except login needs
`Authorization: Bearer <mobile token>`; any active role may call them unless
stated. The client and user come from the token. The paths, bodies and response
shapes are the same as the old `/api/*`, so the app only changes its base URL,
stores the token and sends the header.

Common errors: 401 `Unauthorized` (no/invalid token, web token, inactive user).

### POST /auth/login

Body: `username`, `password` (strings, required). Response 200 `{ "user": {...}, "token": "..." }`
(User object, no `password`; token lasts 30 days).

| Status | Message |
|---|---|
| 401 | `Invalid credentials` (wrong credentials, inactive user, or missing field) |

### GET /configs

Response 200: array of config objects for the client (not wrapped, unlike web).

```json
[ { "id": 3, "type": "LARGE", "prefix": "L", "max_box": 10, "max_items": 20, "price": 2, "late_charge": 0.5, "client_id": 1 } ]
```

### PUT /configs/:id

Body: any of `type`, `prefix`, `max_box`, `max_items`, `price`, `late_charge`
(other keys, including `client_id`, are ignored). Fields sent are validated as on
the web create/update. Response 200: the updated config object.

| Status | Message |
|---|---|
| 404 | `Config not found` |
| 422 | field errors (`The max box field must be a number.`) |

### GET /parcels

Query: `search` (optional; part of `tracking_num` or `matric_num`). Without
`search`: the latest 50 parcels by `date_added`. With `search`: all matches, no
limit. Response 200: array of parcel objects.

### GET /parcels/stats

Response 200:

```json
{
  "total": 1520,
  "inStorage": 150,
  "completed": 1370,
  "overdue": 6,
  "capacity": 800,
  "usedSlots": 150,
  "usagePercent": 18.8,
  "types": [
    { "type": "LARGE", "prefix": "L", "capacity": 200, "used": 60, "overdue": 4, "usagePercent": 30 }
  ]
}
```

`inStorage` = parcels with status `Collection`. `overdue` = those added before
midnight of (today minus `grace_days`).

### GET /parcels/daily-summary

Today's activity (server local date) for the logged-in user. `staff` see only
their own check-ins and check-outs (matched on `short_name`); `admin` and
`manager` see the whole client.

```json
{ "date": "2026-12-08", "userName": "STF", "scope": "own", "checkIns": 14, "checkOuts": 9, "amountCollected": 22.5 }
```

`scope` is `own` or `all`.

### GET /parcels/:tracking_num

Looks up one parcel of the client by exact tracking number. For a parcel still
in storage (`Collection`) the response adds `checkoutSummary`, the amount that
checkout would charge now.

```json
{
  "id": 1042, "tracking_num": "MY2401234567", "location": "L-1-003", "added_by": "STF",
  "process_by": null, "matric_num": "A12345", "amount": 2, "total_paid": 0,
  "date_added": "2026-11-28 14:32:10", "date_received": null, "status": "Collection", "client_id": 1,
  "checkoutSummary": { "basePrice": "2.00", "daysLate": 5, "totalLateCharge": "2.50", "totalAmount": "4.50" }
}
```

For a `Completed` parcel there is no `checkoutSummary`. The late charge uses the
category whose `prefix` matches the parcel's location, the same as checkout.

| Status | Message |
|---|---|
| 404 | `Parcel not found` |

### POST /parcels/checkin

Body:

| Field | Type | Required | Notes |
|---|---|---|---|
| `tracking_num` | string | yes | |
| `parcel_type` | string | yes | A category `type`, e.g. `LARGE` |
| `matric_num` | string | no | |

`added_by` is the token user's `short_name`; anything sent for it, or for
`client_id`, is ignored. The location is assigned automatically (first free slot
for the category's prefix). Each check-in adds the platform fee to the
location owner's bill (see [Billing](#billing-platform-fee)).

Response 201: the created parcel object with `status: "Collection"`.

| Status | Message |
|---|---|
| 400 | `Tracking number, type, and client_id are required` |
| 400 | `Duplicate Error: Parcel with tracking number "MY2401234567" already exists.` |
| 400 | `Configuration for parcel type 'XL' not found for this organization.` |

### POST /parcels/checkout

Body: `tracking_num` (string, required), `matric_num` (string, optional; replaces
the stored matric only when sent). `process_by` is the token user's `short_name`.

Response 200:

```json
{
  "parcel": { "id": 1042, "tracking_num": "MY2401234567", "location": "L-1-003", "added_by": "STF", "process_by": "MGR", "matric_num": "A12345", "amount": 4.5, "total_paid": 4.5, "date_added": "2026-11-28 14:32:10", "date_received": "2026-12-08 09:12:44", "status": "Completed", "client_id": 1 },
  "summary": { "basePrice": "2.00", "daysLate": 5, "totalLateCharge": "2.50", "totalAmount": "4.50" }
}
```

Late fee: `daysLate = min(max(0, days since check-in - grace_days), max_late_days)`,
charged at the category's `late_charge` per day on top of the stored price.

| Status | Message |
|---|---|
| 400 | `Tracking number is required` |
| 404 | `Parcel not found or already checked out` |
| 500 | `Configuration for location prefix 'X' not found.` (no category matches the parcel's location prefix) |

### PUT /parcels/:id/location

`:id` is the numeric parcel `id`. No body. Moves a parcel that is still in
storage to the next free slot of the same category. Audit: `UPDATE` /
`PARCEL_LOCATION`. Response 200: the updated parcel object.

| Status | Message |
|---|---|
| 404 | `Parcel not found` |
| 400 | `Only parcels awaiting collection can be relocated.` |
| 400 | `Parcel has no valid current location to reassign from.` |
| 409 | `Location L-1-004 was just taken by parcel MY... Please try again.` |
| 500 | `Configuration for location prefix 'X' not found.` |

### DELETE /parcels/:id

`admin` and `manager` only. Response 200 `{ "message": "Parcel deleted" }`.
Audit: `DELETE` / `APP - PARCEL`, under the token user.

| Status | Message |
|---|---|
| 403 | `Only admin or manager can delete parcels.` |
| 404 | `Parcel not found` |

### Not available on mobile

`PUT /api/mobile/parcels/:id` (raw parcel update) does not exist: 404. It is only
on the legacy paths.

---

## Legacy: `/api/*`

Kept so the current Flutter build keeps working until the updated app ships. Same
paths, inputs and responses as the old server, with header-based identity and no
token. **Do not use these for new work.** They are switched off by setting
`LEGACY_API=off` (all `/api/*` except `/api/mobile` and `/api/web` then return
404) and will be deleted.

Identity: client id from `x-client-id` header, else `client_id` query, else
`client_id` body. User id (daily summary, delete) from `x-user-id` header, else
`user_id` query. Nothing here is verified, which is why these routes are
temporary.

| Method & path | Notes |
|---|---|
| POST `/api/auth/login` | Returns `{ user, token }` (no `password`). Inactive users get 401 `Invalid credentials`. |
| GET `/api/configs` | Array of configs. 400 `client_id is required` |
| PUT `/api/configs/:id` | Client id from header or body only. Only the six config fields are written and validated, as on mobile (422 on bad values). 404 `Config not found` |
| GET `/api/parcels?search=` | As mobile |
| GET `/api/parcels/stats` | As mobile |
| GET `/api/parcels/daily-summary` | Needs `x-user-id`: 400 `user_id is required`; 404 `User not found` |
| GET `/api/parcels/:tracking_num` | Same as mobile: late charge uses the category matching the parcel's location prefix (differs from the old server) |
| POST `/api/parcels/checkin` | `added_by` and `client_id` from the body (client id may also be the `x-client-id` header). 201. 400 `Tracking number, type, and client_id are required` |
| POST `/api/parcels/checkout` | `process_by` and `client_id` from the body. 400 `Tracking number and client_id are required` |
| PUT `/api/parcels/:id` | Writes the body to the parcel; `id` and `client_id` in the body are ignored. 404 `Parcel not found` |
| PUT `/api/parcels/:id/location` | `updated_by` from the body. Client id from header or body only. |
| DELETE `/api/parcels/:id` | Needs `x-user-id`: 400 `user_id is required`; 403 `Only admin or manager can delete parcels.`; 404 `Parcel not found` |
| GET `/api/clients` | Active clients, as `/api/web/public/clients` |
| GET `/api/parcels-public/search` | As `/api/web/public/parcels/search` |

Every one of these routes except login, `/clients` and `/parcels-public/search`
returns 400 `client_id is required` when no client id is given (check-in and
check-out use their own message above). `PUT /configs/:id`, `PUT /parcels/:id`
and `PUT /parcels/:id/location` read the client id only from the `x-client-id`
header or the body, not from the query string.

---

## Migrating the Flutter app

1. **Base URL**: change `…/api` to `…/api/mobile`. Paths after it are unchanged.
2. **Login**: `POST /auth/login` now returns `{ user, token }`. Store `token`
   (secure storage) next to the user.
3. **Send the token** on every call except login:
   `Authorization: Bearer <token>`.
4. **Stop sending** `x-client-id`, `x-user-id`, and `client_id` / `user_id` in
   query or body. They are ignored; identity comes from the token.
5. **`added_by`, `process_by`, `updated_by`** are now filled in by the server
   from the token user's `short_name`. You can stop sending them; if you still
   do, they are ignored.
6. **`user` has no `password`** any more. If the app stored or read it, change that.
7. **`PUT /parcels/:id` is not available** under `/api/mobile` (404). The app
   does not use it; do not add calls to it.
8. **Handle 401**: the token lasts 30 days, and stops working sooner if the user
   is deactivated. On any 401 from a non-login call, clear the stored token and
   show the login screen. There is no refresh.
9. **Handle 403** on delete: `Only admin or manager can delete parcels.`
10. **Inactive users** can no longer log in (401 `Invalid credentials`).
11. **Checkout preview**: `GET /parcels/:tracking_num` now computes `checkoutSummary`
    from the category matching the parcel's location, so the preview matches what
    checkout charges. The old server used the first category, so a late charge
    shown before could differ from the one charged.
12. **Checkout preview field name**: `ParcelModel.fromJson` reads `json['summary']`,
    but `GET /parcels/:tracking_num` returns the preview under `checkoutSummary`
    (both the old and the new server), so the app's checkout preview never shows.
    Read `checkoutSummary`.

Response shapes (parcel, stats, daily summary, checkout `{ parcel, summary }`,
configs array) are unchanged, except that checkout now returns `amount` and
`total_paid` as numbers where the old server stored the string.

---

## Changes from the old server

For the `cari-parcel-fe` developer: where `/api/web` deliberately differs from
the EJS admin in `parcel_management_web`.

| Area | Old | New |
|---|---|---|
| Login | Session cookie, 30 min | Bearer token, 12 h, no refresh. `POST /auth/login` returns `{ user, token }`. |
| Dashboard data | Every parcel row in the range, grouped by the page, unsorted | `kpis`, `series`, `storage`, `overdue`, `latest`, already shaped for charts. |
| Dashboard `series` | Days with no data missing, unsorted | One entry per day in the range, oldest first, zeros filled. |
| Dashboard storage and overdue | Only parcels in the date range | **Current stock** on the shelves (same as mobile stats). A parcel that has sat for 45 days still shows under a 30-day range. |
| Dashboard latest | Part of the page | `latest`: 10 newest in the range; link to `GET /parcels` for the rest. |
| Parcels list | DataTables request (`draw`, `start`, `length`, `columns[]`, `search[value]`) and response (`recordsTotal`, ...) | `page`, `limit` (or `all`), `search`, `sort`, `order`; response `{ data, total, page, limit }`. Same filters. |
| Sales report | Rendered page | JSON with the same keys. Unknown `type` is a 422. |
| Delete parcel | `POST /parcel/parcels/delete` with `id` in the body | `DELETE /parcels/:id` |
| Users, categories | `POST .../create`, `/update`, `/delete` with ids in the body | REST: `POST /users`, `PUT /users/:id`, `DELETE /users/:id`, and likewise for `/configs`. |
| Validation | Only in the browser form | On the server. 422 with per-field `errors`; the frontend should not add rules of its own. |
| Updates | Wrote any field sent | Only whitelisted fields: users `full_name, short_name, email, level`; configs the six config fields. |
| Deactivated users | Could still log in | Cannot log in; existing tokens stop working. |
| Passwords | Plain text compared and stored | Unchanged for now (no hashing). Never returned in any response. |
| Other clients' ids | Mostly scoped | Always 404 for rows of another client. |
| Errors | Mixed (`error`, `message`, HTML) | Always `{ message }`; 422 adds `errors`. |
| Audit log | Reads the session | Same entries and wording, using the token user. |

---

## Endpoint index

| Method | Path | Role |
|---|---|---|
| POST | `/api/web/auth/login` | public |
| POST | `/api/web/auth/logout` | any web token |
| GET | `/api/web/auth/me` | any web token |
| GET | `/api/web/dashboard` | admin, manager |
| GET | `/api/web/parcels` | admin, manager |
| DELETE | `/api/web/parcels/:id` | admin, manager |
| GET | `/api/web/reports/sales` | admin, manager |
| GET, POST | `/api/web/users` | admin, manager |
| PUT, DELETE | `/api/web/users/:id` | admin, manager |
| PUT | `/api/web/users/:id/password` | admin, manager |
| GET, POST | `/api/web/configs` | admin, manager |
| PUT, DELETE | `/api/web/configs/:id` | admin, manager |
| PUT | `/api/web/settings/storage` | admin, manager |
| GET | `/api/web/audit-logs` | admin |
| GET | `/api/web/billing` | admin |
| GET | `/api/web/billing/periods/:period` | admin |
| POST | `/api/web/billing/invoices/:invoice_no/pay` | admin |
| GET | `/api/web/billing/invoices/:invoice_no/payment` | admin |
| POST | `/api/payments/chip/callback` | CHIP (signed) |
| GET | `/api/super/me` | super admin |
| GET, POST | `/api/super/merchants` | super admin |
| GET, PUT | `/api/super/merchants/:id` | super admin |
| PUT | `/api/super/merchants/:id/password` | super admin |
| GET | `/api/super/accounts` | super admin |
| GET, PUT | `/api/super/accounts/:id/billing` | super admin |
| POST | `/api/super/accounts/:id/suspend` | super admin |
| POST | `/api/super/accounts/:id/unsuspend` | super admin |
| GET | `/api/super/overview` | super admin |
| GET | `/api/super/parcels` | super admin |
| DELETE | `/api/super/parcels/:id` | super admin |
| GET | `/api/super/reports/sales` | super admin |
| GET, POST | `/api/super/users` | super admin |
| PUT, DELETE | `/api/super/users/:id` | super admin |
| PUT | `/api/super/users/:id/password` | super admin |
| GET | `/api/super/locations/:id/dashboard` | super admin |
| GET, POST | `/api/super/locations/:id/configs` | super admin |
| PUT, DELETE | `/api/super/locations/:id/configs/:configId` | super admin |
| PUT | `/api/super/locations/:id/settings/storage` | super admin |
| GET | `/api/super/locations` | super admin |
| PUT | `/api/super/locations/:id/owner` | super admin |
| POST | `/api/super/invoices/:invoice_no/pay` | super admin |
| GET | `/api/web/public/clients` | public |
| GET | `/api/web/public/parcels/search` | public |
| POST | `/api/mobile/auth/login` | public |
| GET | `/api/mobile/configs` | any |
| PUT | `/api/mobile/configs/:id` | any |
| GET | `/api/mobile/parcels` | any |
| GET | `/api/mobile/parcels/stats` | any |
| GET | `/api/mobile/parcels/daily-summary` | any |
| GET | `/api/mobile/parcels/:tracking_num` | any |
| POST | `/api/mobile/parcels/checkin` | any |
| POST | `/api/mobile/parcels/checkout` | any |
| PUT | `/api/mobile/parcels/:id/location` | any |
| DELETE | `/api/mobile/parcels/:id` | admin, manager |
