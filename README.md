# ParkEase — Smart Public Parking Management System (Frontend)

## 1. Project Introduction

**ParkEase** is a modern, responsive Public Parking Management System web application designed to help commuters discover public parking facilities, inspect bay-level slot availability, view locations on an interactive map, launch Google Maps directions, reserve parking spaces, and manage their active reservations.

This repository contains the **complete, backend-ready frontend** built with pure HTML5, CSS3, and Vanilla JavaScript. Demonstration data and temporary browser `localStorage` persistence power the interactive experience today while keeping the service layer decoupled for upcoming integration with a **Python FastAPI** backend and **MySQL** database.

---

## 2. Technologies Used

- **HTML5** — Semantic multi-page markup across landing, discovery, details, booking, dashboard, bookings, profile, and authentication pages.
- **CSS3** — Custom design system (`css/style.css`) and responsive breakpoints (`css/responsive.css`) using CSS variables, Flexbox, and CSS Grid.
- **Vanilla JavaScript (ES6+)** — Modular UI controllers (`js/`) and decoupled API services (`services/`), with zero frontend frameworks.
- **Leaflet + OpenStreetMap** — Interactive map pins, popups, zoom controls, and Google Maps turn-by-turn directions links (with an offline coordinate grid fallback if Leaflet CDN is unreachable).

---

## 3. Features Implemented

- **Homepage (`index.html`)**: Hero search bar (location, date, arrival time, vehicle type), demonstration metrics band, featured facility cards, 4-step workflow, interactive slot availability preview, benefits overview, and responsive navigation/footer.
- **Parking Discovery & Map (`pages/find-parking.html`)**: Search by keyword, filter by **Parking Area**, **Vehicle Type**, **Max Hourly Price**, and **Availability**, sort by distance/price/availability, save filter preferences locally, and toggle between **List View** and **Leaflet Map View**.
- **Facility Details & Slot Layout (`pages/parking-details.html`)**: Photo gallery, capacity KPIs, hours, amenities, interactive zone-tabbed parking bay grid (`A01`, `A02`, `B01`, ...) with color-coded `Available` (green), `Occupied` (red), `Reserved` (orange), and `Selected` (blue) states, Google Maps directions, and embedded facility map.
- **Interactive Booking Workflow (`pages/booking.html`)**: Location selector, synced visual slot picker + dropdown, driver & vehicle registration validation, date/time validation, dynamic hourly/daily-cap fee calculation, overlap & duplicate-slot prevention, unique booking reference generation (`PK-YYYY-XXXX`), and confirmation screen.
- **Live Capacity Dashboard (`pages/dashboard.html`)**: Dynamic metrics (Total Slots, Available, Occupied, Reserved, Current Active Bookings, Availability %) scoped across all facilities or a single facility, updating automatically on bookings and cancellations.
- **My Bookings (`pages/my-bookings.html`)**: Booking history cards with reference IDs, time windows, payment status (`Pay at Facility (Demo)` / `Voided (Demo)`), search & status tabs (`All`, `Active`, `Cancelled`), empty states, and confirmation modal dialog before cancellation.
- **Authentication & Profile UI (`pages/login.html`, `pages/register.html`, `pages/profile.html`)**: Form validation, password visibility toggles, demonstration-only login/registration (no passwords stored), saved vehicles management, and logout.

---

## 4. Project Folder Structure

```text
parking/
├── index.html
├── README.md
├── assets/
│   ├── icons/
│   │   └── favicon.svg
│   └── images/
│       ├── hero-parking.jpg
│       ├── parking-building-2.jpg
│       ├── parking-canopy-5.jpg
│       ├── parking-harbor-6.jpg
│       ├── parking-indoor-1.jpg
│       └── parking-outdoor-3.jpg
├── css/
│   ├── style.css
│   └── responsive.css
├── js/
│   ├── api.js              # Compatibility facade delegating to services/
│   ├── auth.js             # Login, registration, and profile page controller
│   ├── booking.js          # Booking form, visual slot picker, pricing, confirmation
│   ├── dashboard.js        # Live capacity dashboard controller
│   ├── data.js             # Relational sample data models (Users, Locations, Slots, Vehicles, Bookings, Payments)
│   ├── main.js             # Shared navigation, toast notifications, confirm modal, reusable slot renderer
│   ├── map.js              # Leaflet + OpenStreetMap integration & offline grid fallback
│   ├── my-bookings.js      # Booking history, filtering, and cancellation controller
│   └── parking.js          # Find Parking & Parking Details page controllers
├── pages/
│   ├── booking.html
│   ├── dashboard.html
│   ├── find-parking.html
│   ├── login.html
│   ├── my-bookings.html
│   ├── parking-details.html
│   ├── profile.html
│   └── register.html
└── services/
    ├── api.js              # Centralized API config (BASE_URL, USE_MOCK_DATA, apiRequest)
    ├── authService.js      # Auth & vehicle profile operations
    ├── bookingService.js   # Booking creation, overlap checks, lookup, cancellation
    └── parkingService.js   # Parking locations, slots, areas, and dashboard metrics
```

---

## 5. Installation Instructions

No build tools, package managers, or Node dependencies are required to run this frontend.

1. Clone or download the project folder (`parking/`).
2. Ensure Python 3 (or any static HTTP server such as VS Code Live Server) is available locally.

---

## 6. How to Run the Frontend

Serve the project root over HTTP (recommended so relative paths and module state work identically to production):

```powershell
cd c:\Users\ASUS\Desktop\parking
python -m http.server 4173
```

Then open your browser at:

- `http://127.0.0.1:4173/index.html`

---

## 7. How Sample Data Is Managed

- **Static relational models** are defined in `js/data.js` (`USERS`, `PARKING_LOCATIONS`, `PARKING_SLOTS`, `VEHICLES`, `BOOKINGS`, `PAYMENTS`, `DEMO_STATS`).
- **Temporary browser persistence** is managed exclusively in `services/` using `localStorage` keys:
  - `parkease_demo_reserved_slots_v1` — slot IDs reserved by active browser bookings
  - `parkease_demo_bookings_v1` — booking records (`booking_id`, `booking_reference`, `user_id`, `location_id`, `slot_id`, `vehicle_id`, time window, `total_amount`, `booking_status`, `payment_status`)
  - `parkease_demo_payments_v1` — demonstration payment records linked by `booking_id`
  - `parkease_demo_vehicles_v1` — saved vehicle registration records
  - `parkease_demo_preferences_v1` — saved Find Parking filter/view preferences
  - `parkease_demo_session_v1` & `parkease_demo_users_v1` — demonstration user profile state (passwords are never stored)

---

## 8. Future Backend Integration Plan

1. Build a **Python FastAPI** service backed by **MySQL** using **SQLAlchemy** models matching the 6 entities in `js/data.js` (`Users`, `ParkingLocations`, `ParkingSlots`, `Vehicles`, `Bookings`, `Payments`).
2. Implement database-level transaction locking when reserving a `ParkingSlot` to prevent concurrent booking collisions.
3. Implement secure password hashing (`bcrypt` / `argon2`) and JWT or HttpOnly cookie authentication.
4. Set `API_CONFIG.USE_MOCK_DATA = false` and update `API_CONFIG.BASE_URL` in `services/api.js` to point to the running FastAPI server, and update `getDemoBookings` / vehicle helpers to fetch directly from backend endpoints.

---

## 9. Required Backend API Endpoints

| Domain | Method | Endpoint | Purpose |
| :--- | :--- | :--- | :--- |
| **Stats / Dashboard** | `GET` | `/api/v1/stats` | Platform summary counts |
| **Stats / Dashboard** | `GET` | `/api/v1/dashboard?location_id=` | Aggregated & per-facility slot metrics |
| **Parking** | `GET` | `/api/v1/parking-locations` | List/filter/sort parking facilities |
| **Parking** | `GET` | `/api/v1/parking-locations/{location_id}` | Facility details and slot layout |
| **Parking** | `GET` | `/api/v1/parking-locations/{location_id}/slots?status=available` | Available slots for a facility |
| **Parking** | `GET` | `/api/v1/parking-locations/{location_id}/slots/{slot_id}` | Single slot details |
| **Bookings** | `POST` | `/api/v1/bookings` | Create reservation & payment record atomically |
| **Bookings** | `GET` | `/api/v1/bookings?user_id=` | List user bookings |
| **Bookings** | `GET` | `/api/v1/bookings/{booking_ref}` | Lookup booking by reference ID |
| **Bookings** | `POST` | `/api/v1/bookings/{booking_id}/cancel` | Cancel booking & release slot |
| **Auth / Profile** | `POST` | `/api/v1/auth/register` | Register driver account |
| **Auth / Profile** | `POST` | `/api/v1/auth/login` | Authenticate user and issue token |
| **Auth / Profile** | `POST` | `/api/v1/auth/logout` | Invalidate session/token |
| **Auth / Profile** | `GET` | `/api/v1/auth/me` | Fetch authenticated user profile & vehicles |

---

## 10. Known Limitations

- **Frontend-Only Demonstration**: No Python backend or MySQL database is connected yet; data persists only inside the local browser's `localStorage`.
- **No Real Payment Processing**: Charges are estimated for display (`Pay at Facility (Demo)` / `Voided (Demo)`); no payment gateway is integrated.
- **No Hardware Sensor Feeds**: Parking slot occupancy is demonstration data plus local booking state—not live physical sensor telemetry.
- **Mock Authentication**: Login/registration validate inputs and create non-sensitive browser profile state only; real authentication security requires the FastAPI backend.
