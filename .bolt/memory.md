# Project memory

## Product intent & audience

- **ParkEase**: parking spot discovery and booking web app for Bengaluru, Karnataka, India.
- Imported, partially developed codebase; user wants to continue from existing code, never rebuild.
- Audience: drivers searching, comparing, and reserving parking across Bengaluru areas (central, north/south/east/west zones).

## Brand personality & voice

- Utility-focused, straightforward product copy; location names follow "Area – Zone Bengaluru" pattern (e.g., "MG Road – Central Bengaluru").

## Visual design & UX direction

- Static site: HTML/CSS/vanilla JS, no framework, no build step.
- Existing theme, color palette, animations, navigation, and responsive design must be preserved exactly — treat as locked.
- Real photographs for location images (multi-level garages, street parking, commercial/residential lots); avoid illustrations and repeated images. Vary image per location by area character.

## Decisions, constraints & rationale

- **Data architecture**: single mock data layer in `js/data.js` shaped like future DB tables; services in `services/`; all pages (find-parking, details, booking, dashboard, bookings) read locations from this one file — updating it propagates to cards, dropdowns, filters, map markers.
- Map: Leaflet (with Google Maps directions links), coordinates sourced from data file. Do not introduce new map services or API keys.
- Bookings/auth persist in browser storage only (no real backend yet).
- **Locked functionality**: slot availability/status logic (available/occupied/reserved), booking/reservation flow, search & filters, vehicle info, pricing/payment, dashboard, login/registration, navigation, responsive design, backend/DB structure.
- **Bengaluru change scope**: only location names, addresses, coordinates, and images in `js/data.js` plus minimal hardcoded homepage references. Preserve data fields and IDs.
- **All 12 requested Bengaluru locations are now implemented and verified**: MG Road, Brigade Road, Indiranagar, Koramangala, Whitefield, Electronic City, Jayanagar, Malleshwaram, Yeshwanthpur, Hebbal, Marathahalli, Rajajinagar — with area-style names, Bengaluru/Karnataka addresses + PIN codes, correct coordinates, unique real photos.
- Verified end to end: 414 slots generated, statuses intact, all 12 images HTTP 200, all zones in filter data, all 9 pages serve without errors, all JS passes syntax checks.
- Files modified for this effort: `js/data.js` (12 locations) and `index.html` (quick-zone tags, footer address, "12 locations" count, search placeholder).
- Standing constraint: no file modifications, deletions, renames, or rewrites without explicit user approval; smallest possible diffs only.

## Open questions & assumptions

- Prices still display in dollars; converting to INR (₹) needs user approval.
- Map popups may still say "Demo Location" — update to Bengaluru names?
- Browser-level visual verification limited to HTTP/syntax checks; full visual review of imagery/layout not yet done.
- How location data will eventually migrate from mock `js/data.js` to a real backend/database is undecided.