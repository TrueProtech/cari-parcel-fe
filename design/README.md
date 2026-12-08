# Design source — Parcel MS Redesign

Exported from the Claude Design canvas "Parcel MS Redesign" (version `1796735852-8773`, 2026-12-08).
These are design mockups, not app code; the React app in `src/` implements them.

- `canvas.json` — canvas layout (which screens sit where).
- `<Screen>.dc.html` — the full screen designs: `Login`, `Main`, `Parcels`, `Billing`, `Report`, `Users`, `Config`, `Tracker-Desk-1`, `Invoice-A4`, `Report-A4` (sales report PDF; `SA-Report-A4` is the all-locations version), and the super-admin screens `SA-*`.
- `Phone-*`, `Tab-*`, `FHD-*`, `QHD-*` — size variants (phone, tablet, 1920×1080, 2560×1440) that embed the full screen at that viewport.

The `.dc.html` files rely on the Claude Design runtime (`support.js`), so they do not render on their own in a browser; open the design on Claude to view them.
