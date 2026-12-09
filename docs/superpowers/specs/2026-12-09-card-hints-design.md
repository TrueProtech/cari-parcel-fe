# Card hints and Home empty slot

Approved 2026-12-09.

## Why
Stat cards don't say what they count (Daily Report "Total In" and "Total Out" show the same number), and SA Home leaves half the "Locations needing attention" row empty on desktop.

## Design
1. **Hints.** `SaKpi`, `KpiCard` and `BillKpi` take an optional `hint` string. When set, a small info icon after the label opens the existing Radix `Tooltip` on hover and keyboard focus. Every stat card passes one plain sentence saying what it counts and for which period. The admin Dashboard "Amount due" banner gets the same on its three labels.
2. **Total In.** Keeps the backend's `totalIn`. Its hint says it counts parcels collected in the period, as the old report did. Arrivals need a backend change (count `totalIn` by `date_added`); logged as a change request, not built here.
3. **Empty slot.** On SA Home, when fewer than 4 location cards show at 4-column width, one dashed card spans the leftover columns: "Add another location" + button to `/super-admin/locations?add=1`, which opens the Add Location drawer. Hidden below the 4-column breakpoint.

## Not doing
Frontend arrival counting (would download every parcel in the range).
