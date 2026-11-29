# Hotels & Rooms with Real Inventory — Design

## Intent and why

Today "stays" (hotels/ryokans) are hardcoded in `src/data/stays.ts`, bundled
into the frontend. There is no way for an admin to add a new property, no
real calendar date-picker for customers, and — most importantly — no
inventory tracking at all: two different guests can book the identical room
for identical dates with nothing stopping it. The only existing
"availability" signal (`Stay.bookedDates`) is a cosmetic, property-wide,
hand-maintained list that doesn't even share a date format with real
bookings (ISO dates vs. year-less preset labels like `"Oct 14"`).

This project makes rooms real, counted, and booking-safe, and gives admins a
way to add new hotels and room types through the UI instead of editing a
source file.

## Goals

- Admin can create a new hotel (location, name, description, amenities,
  images, check-in/check-out policy window) from the Admin Dashboard.
- Admin can define room types for a hotel: name, description, size, bed
  config, price, and total quantity of that room type.
- Customers see a real calendar date-picker when booking (any future date,
  not 4 fixed presets), and pick a check-in arrival time that must fall
  inside the hotel's policy window.
- Booking creation is checked server-side against room inventory: if all
  rooms of the selected type are already booked for the overlapping date
  range, the booking is rejected and the UI shows "Not Available".
- Existing static stays are migrated into the database as real rows
  (one-time seed), so every stay — old or new — behaves the same way.
- Explore/search/detail/booking/admin all read stays and rooms from the
  database via a new API, not from the bundled static file.

## Non-goals

- No payment gateway integration — booking "payment" stays the existing
  demo/simulated flow.
- No per-physical-room identity (e.g. "Room 204" vs "Room 205") — inventory
  is tracked as a count per room *type*, not per physical unit.
- No dynamic/seasonal pricing — price stays a flat `priceDelta` per room
  type, as today.
- No calendar-sync with external booking channels (Airbnb/Booking.com
  iCal, etc).
- No image-upload pipeline for new hotels in this pass — admin supplies
  image URLs, same as the static data does today.

## Anti-goals

(Would make this a failure even if it technically "works")

- Two confirmed bookings overlapping on the same room type beyond its
  quantity. This is the core bug being fixed.
- Old (migrated) stays behaving differently from new (admin-created) ones —
  silently falling back to "unlimited" availability for one class of
  listing and real limits for another.
- A date-picker, or any stored booking, still dealing in year-less labels
  like `"Oct 14"`. Dates must be real ISO dates end to end.

## Constraints

- Fits the existing stack: NestJS + Express + Drizzle/Postgres on the
  server, React on the client; same auth (`AuthGuard`/`AdminGuard`) and
  module layout (`src/server/<domain>/{*.controller,*.service}.ts`) as
  `bookings`/`favorites`/`reviews`.
- `bookings` already has denormalized `stayName`, `stayImage`, `roomName`
  columns for historical display — a booking already made must keep
  showing correctly even if the hotel/room is later edited or deleted.
  `bookings.stayId` today is a loose text match to `Stay.id`, not a real
  foreign key.

## Approaches considered

- **A — Full migration (chosen).** Move static stays into Postgres as the
  single source of truth; every stay gets real inventory. Costs more up
  front (new tables, new API, seed script, swap ~5 frontend files off the
  static import) but is the only option where "admin adds a hotel" and
  "can't overbook" both hold everywhere.
- **B — Hybrid (rejected).** Keep static stays cosmetic-only; only new
  admin-created hotels get real inventory. Less work, but produces two
  inconsistent classes of listings. Rejected by you in favor of A.

## Decided already (yours)

- Approach A.
- Customers pick a specific check-in *time slot*, not just a date,
  constrained to fall inside the hotel's own check-in/check-out policy
  window (set by admin per hotel).
- Inventory and "Not Available" are enforced **per room type**, not per
  whole property — one sold-out room type doesn't block booking a
  different, still-available room type at the same hotel.

## Decided already (builder's call, surfaced for visibility)

A review of this doc raised three implementation questions. None of them
change what gets built from the outside, so they're settled here rather
than bounced back for another round:

- **Race safety.** A plain "count existing bookings, reject if full, then
  insert" is itself the bug being fixed if two requests run it at once.
  Booking creation for an inventoried room wraps the availability count and
  the insert in a single DB transaction with row-level locking (e.g.
  `SELECT ... FOR UPDATE` on the room, or an equivalent serializable check),
  so concurrent requests can't both pass the check before either commits.
- **Backfilling existing bookings.** The migration seed matches each
  existing booking's `(stayId, roomName)` against the newly seeded rooms
  and fills in `roomId` where it finds an exact match. Any booking it can't
  match (ambiguous/renamed room) is logged and left without a `roomId` —
  acceptable since this is pre-launch demo data with no real guests, but
  flagged here as an accepted limitation rather than a silent gap.
- **Deleting a hotel/room.** Admin "delete" is a soft deactivate (an
  `active` flag / `deletedAt` column), not a hard delete — deactivated
  hotels/rooms disappear from Explore and new bookings but the row
  survives, so historical bookings keep displaying and inventory-count
  queries have something to count against.

## What's left to the builder

- Exact new table shapes for `hotels` and `rooms`. Expect `hotels` to
  absorb most of today's `Stay` fields, plus `checkInPolicyStart` /
  `checkInPolicyEnd` / `checkOutPolicyTime`; `rooms` to extend today's
  `RoomOption` with a `quantity` integer and a FK to `hotels.id`.
- Whether `bookings.stayId` / `roomName` become real foreign keys
  (`hotelId` / `roomId`) now, or stay denormalized with a separate FK added
  alongside for the availability-count query. A real `roomId` FK is needed
  regardless — there is nothing to count bookings against per room type
  without it.
- The exact overlap-check query (date-range intersection against
  `Confirmed`/`Completed` bookings for a given `roomId`), and whether
  cancelled bookings free up inventory immediately (they should).
- Calendar date-picker: small custom component vs. a lightweight library
  (e.g. `react-day-picker`) — there's no existing date-picker code to build
  on, and the project already depends on `motion` for animation.
- Seed script: a one-time migration of the current static stays in
  `src/data/stays.ts` into the new tables (can extend the existing
  `seed.ts` or add a new script).
- Exact Admin Dashboard UI for the "Add Hotel" section (form layout,
  room-type sub-form, edit/delete of existing hotels) — not specified
  beyond "location, check-in/check-out, room types, other details, rooms
  in hotel including room details" from the original request.
