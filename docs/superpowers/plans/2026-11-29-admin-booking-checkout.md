# Admin Booking Checkout & Details Modal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the admin's bookings table a row-click details modal whose checkout action reuses the real checkout-and-feedback flow (channel picker, phone input, dispatch) instead of a bare "mark completed" status toggle.

**Architecture:** Extract the existing channel-picker/phone-input/dispatch-results UI out of `BookingsView.tsx` into a shared `CheckoutDispatchPanel` component. Add an admin-scoped backend method/endpoints that run the same checkout logic as the customer flow but resolve the feedback recipient from the booking's owner, not the caller. Wire a new details modal in `AdminDashboardView.tsx` around that shared panel.

**Tech Stack:** React, NestJS (Express adapter), Drizzle/Postgres, Vitest + React Testing Library (new — no test runner exists in this repo yet).

**Spec:** This plan was scoped directly in conversation (no separate design-doc file; see the "Booking dashboard UX tweaks" short design agreed with the project owner). Companion project: `docs/superpowers/specs/2026-11-29-hotels-rooms-inventory-design.md` (separate, larger plan — not implemented here).

## Global Constraints

- New admin routes stay behind the existing class-level `@UseGuards(AuthGuard, AdminGuard)` on `AdminController`.
- The feedback-dispatch recipient is always the booking's owner (guest) — never the acting admin — even though the admin is the one calling the endpoint.
- Customer-facing endpoints (`POST /api/bookings/:id/checkout`, `POST /api/bookings/:id/feedback-invite`) keep their existing request/response contract; this plan only adds new admin routes alongside them.
- The existing admin "Cancel" / "Restore" quick-action buttons in the bookings table are unchanged.

## Review Focus

- A non-admin or unauthenticated caller hitting the new admin checkout/feedback-invite routes must be rejected (401/403), not allowed to check anyone out.
- Checking out a `Cancelled` booking through the new admin path must be rejected (400), same as the existing customer path.
- Clicking "Cancel"/"Restore" inside a table row must not also pop open the new details modal (event bubbling from a nested button into the row's click handler).
- Submitting the dispatch form on `sms`/`whatsapp` with no phone number on file and none typed must surface a validation error, not silently send nothing.
- Admin checking out a booking whose guest user row no longer exists must fail with a clear 404, not throw an unhandled error.

---

### Task 1: Vitest test infrastructure

**Files:**
- Modify: `package.json` (devDependencies + `test` script)
- Create: `vitest.config.ts`
- Create: `src/test/setup.ts`
- Create: `src/test/smoke.test.ts`

**Interfaces:**
- Produces: `npm test` running Vitest in jsdom mode with `@testing-library/jest-dom` matchers available globally — relied on by every later task's test file.

- [ ] **Step 1: Install test dependencies**

Run: `npm install -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom`

(`@vitejs/plugin-react` is already a dependency — reuse it, don't reinstall.)

- [ ] **Step 2: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
```

- [ ] **Step 3: Create `src/test/setup.ts`**

```ts
import '@testing-library/jest-dom/vitest';
```

- [ ] **Step 4: Add `"test": "vitest run"` to `package.json` scripts**

- [ ] **Step 5: Write the smoke test**

```ts
// src/test/smoke.test.ts
import { describe, expect, it } from 'vitest';

describe('test infrastructure', () => {
  it('runs in a DOM environment', () => {
    expect(typeof document).not.toBe('undefined');
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 6: Run `npm test` and verify it passes**

Expected: 1 file, 1 test, PASS.

- [ ] **Step 7: Commit**

```bash
git add package.json vitest.config.ts src/test/setup.ts src/test/smoke.test.ts
git commit -m "chore: add vitest test infrastructure"
```

---

### Task 2: Admin-scoped checkout in `BookingsService`

**Files:**
- Modify: `src/server/bookings/bookings.service.ts:218-297` (extract shared logic, add admin method)
- Test: `src/server/bookings/bookings.service.test.ts`

**Interfaces:**
- Consumes: `db` from `../../db/index.ts` (mocked in tests via `vi.mock`), `bookings`/`reviews`/`users` from `../../db/schema.ts`, existing `sendPostCheckoutFeedbackInvites`, `normalizePhoneNumber`, `parseChannelPreference`, `serializeBooking`.
- Produces: `BookingsService.adminCheckoutAndSendFeedback(bookingIdRaw: string, options: { channel?: string; phone?: string; markCompleted?: boolean }, appBaseUrl?: string): Promise<{ booking: ReturnType<typeof serializeBooking>; feedbackDispatches: SimulatedFeedbackDispatch[] }>` — used by Task 3. The existing public `checkoutAndSendFeedback(user, bookingIdRaw, options, appBaseUrl)` keeps its current signature and behavior.

- [ ] **Step 1: Write the failing tests**

```ts
// src/server/bookings/bookings.service.test.ts
import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockDb = {
  select: vi.fn(),
  update: vi.fn(),
};
vi.mock('../../db/index.ts', () => ({ db: mockDb }));
vi.mock('./feedback-invite.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./feedback-invite.ts')>();
  return { ...actual, sendPostCheckoutFeedbackInvites: vi.fn(() => []) };
});

import { BookingsService } from './bookings.service.ts';
import { sendPostCheckoutFeedbackInvites } from './feedback-invite.ts';

function chain(result: unknown) {
  const thenable: any = Promise.resolve(result);
  thenable.from = () => thenable;
  thenable.leftJoin = () => thenable;
  thenable.where = () => thenable;
  thenable.limit = () => thenable;
  thenable.set = () => thenable;
  thenable.returning = () => Promise.resolve(result);
  return thenable;
}

describe('BookingsService.adminCheckoutAndSendFeedback', () => {
  beforeEach(() => vi.clearAllMocks());

  it('resolves the feedback recipient from the booking owner, not the caller', async () => {
    const bookingRow = { id: 7, userId: 42, status: 'Confirmed', guestPhone: null, feedbackChannel: 'email', stayName: 'Aura Villa', roomName: 'Suite', checkIn: 'Oct 1', checkOut: 'Oct 3' };
    const guestRow = { id: 42, email: 'guest@example.com', name: 'Guest Person', phone: null };

    mockDb.select
      .mockReturnValueOnce(chain([{ booking: bookingRow, review: null }]))
      .mockReturnValueOnce(chain([guestRow]));
    mockDb.update.mockReturnValueOnce(chain([{ ...bookingRow, status: 'Completed' }]));

    const service = new BookingsService();
    await service.adminCheckoutAndSendFeedback('7', { channel: 'email' });

    expect(sendPostCheckoutFeedbackInvites).toHaveBeenCalledWith(
      expect.objectContaining({ recipientEmail: 'guest@example.com', recipientName: 'Guest Person' })
    );
  });

  it('throws NotFoundException when the booking does not exist', async () => {
    mockDb.select.mockReturnValueOnce(chain([]));
    const service = new BookingsService();
    await expect(service.adminCheckoutAndSendFeedback('999', {})).rejects.toThrow('Reservation not found.');
  });

  it('throws BadRequestException when the booking is Cancelled', async () => {
    mockDb.select.mockReturnValueOnce(chain([{ booking: { id: 7, userId: 42, status: 'Cancelled' }, review: null }]));
    const service = new BookingsService();
    await expect(service.adminCheckoutAndSendFeedback('7', {})).rejects.toThrow('Cancelled reservations cannot be checked out.');
  });

  it('throws NotFoundException when the guest account no longer exists', async () => {
    mockDb.select
      .mockReturnValueOnce(chain([{ booking: { id: 7, userId: 42, status: 'Confirmed', feedbackChannel: 'email' }, review: null }]))
      .mockReturnValueOnce(chain([]));
    const service = new BookingsService();
    await expect(service.adminCheckoutAndSendFeedback('7', {})).rejects.toThrow('Guest account not found.');
  });

  it('throws BadRequestException for sms/whatsapp with no phone on file and none provided', async () => {
    mockDb.select
      .mockReturnValueOnce(chain([{ booking: { id: 7, userId: 42, status: 'Confirmed', guestPhone: null, feedbackChannel: 'email' }, review: null }]))
      .mockReturnValueOnce(chain([{ id: 42, email: 'guest@example.com', name: 'Guest Person', phone: null }]));
    const service = new BookingsService();
    await expect(service.adminCheckoutAndSendFeedback('7', { channel: 'sms' })).rejects.toThrow(
      'Please provide a phone number to send an SMS or WhatsApp feedback request.'
    );
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `npm test -- bookings.service`
Expected: FAIL — `adminCheckoutAndSendFeedback is not a function`.

- [ ] **Step 3: Implement in `bookings.service.ts`**

Extract the body of today's `checkoutAndSendFeedback` (lines 227-296) into a new private method:

`private async performCheckout(bookingId: number, options: { channel?: string; phone?: string; markCompleted?: boolean }, appBaseUrl: string | undefined, ownerUserId?: number)`

- The initial `where` clause becomes `ownerUserId != null ? and(eq(bookings.id, bookingId), eq(bookings.userId, ownerUserId)) : eq(bookings.id, bookingId)`.
- After finding `match`, look up the guest: `const guestRows = await db.select().from(users).where(eq(users.id, match.booking.userId)).limit(1); const guest = guestRows[0]; if (!guest) throw new NotFoundException('Guest account not found.');`
- Replace every remaining `user.email` / `user.phone` / `user.name` / `user.id` reference in the body with `guest.email` / `guest.phone` / `guest.name` / `guest.id`.
- The update's `where` no longer needs the ownership filter (already checked in the select): `where(eq(bookings.id, bookingId))`.

Re-implement the two public methods as thin wrappers:

```ts
async checkoutAndSendFeedback(user: BookingUserIdentity, bookingIdRaw: string, options: {...}, appBaseUrl?: string) {
  const bookingId = parseBookingId(bookingIdRaw);
  return this.performCheckout(bookingId, options, appBaseUrl, user.id);
}

async adminCheckoutAndSendFeedback(bookingIdRaw: string, options: {...}, appBaseUrl?: string) {
  const bookingId = parseBookingId(bookingIdRaw);
  return this.performCheckout(bookingId, options, appBaseUrl, undefined);
}
```

Extract the existing inline `Number.parseInt` + validation (lines 227-230) into a small module-level `parseBookingId(raw: string): number` helper shared by both.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `npm test -- bookings.service`
Expected: PASS, 5/5.

- [ ] **Step 5: Commit**

```bash
git add src/server/bookings/bookings.service.ts src/server/bookings/bookings.service.test.ts
git commit -m "feat: add admin-scoped checkout-and-feedback to BookingsService"
```

---

### Task 3: Admin checkout/feedback-invite routes

**Files:**
- Create: `src/server/common/request-origin.ts`
- Create: `src/server/auth/admin.guard.test.ts`
- Modify: `src/server/bookings/bookings.controller.ts` (use the relocated helper instead of its own inline copy)
- Modify: `src/server/admin/admin.controller.ts`
- Test: `src/server/admin/admin.controller.test.ts`

**Interfaces:**
- Consumes: `BookingsService.adminCheckoutAndSendFeedback` (Task 2); new `resolveRequestOrigin(req: AuthenticatedRequest): string`.
- Produces: `POST /api/admin/bookings/:id/checkout` and `POST /api/admin/bookings/:id/feedback-invite`, both returning `{ booking, feedbackDispatches }`, both behind the controller's existing `@UseGuards(AuthGuard, AdminGuard)`.

- [ ] **Step 1: Write the failing tests**

```ts
// src/server/auth/admin.guard.test.ts
import { describe, expect, it } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { AdminGuard } from './admin.guard.ts';

function ctxWith(authUser: unknown) {
  return { switchToHttp: () => ({ getRequest: () => ({ authUser }) }) } as any;
}

describe('AdminGuard', () => {
  it('rejects a request with no admin role', () => {
    const guard = new AdminGuard();
    expect(() => guard.canActivate(ctxWith({ role: 'guest' }))).toThrow(ForbiddenException);
  });

  it('rejects a request with no authUser at all', () => {
    const guard = new AdminGuard();
    expect(() => guard.canActivate(ctxWith(undefined))).toThrow(ForbiddenException);
  });

  it('allows an admin request', () => {
    const guard = new AdminGuard();
    expect(guard.canActivate(ctxWith({ role: 'admin' }))).toBe(true);
  });
});
```

```ts
// src/server/admin/admin.controller.test.ts
import { describe, expect, it, vi } from 'vitest';
import { AdminController } from './admin.controller.ts';

function makeController() {
  const adminService = {} as any;
  const bookingsService = { adminCheckoutAndSendFeedback: vi.fn().mockResolvedValue({ booking: { id: '7' }, feedbackDispatches: [] }) };
  const req = { headers: {}, get: () => 'localhost:3000', protocol: 'http' } as any;
  return { controller: new AdminController(adminService, bookingsService), bookingsService, req };
}

describe('AdminController booking checkout routes', () => {
  it('checkoutBooking marks the booking completed and forwards the request origin', async () => {
    const { controller, bookingsService, req } = makeController();
    const result = await controller.checkoutBooking(req, '7', { channel: 'email', phone: '555-1234' });
    expect(bookingsService.adminCheckoutAndSendFeedback).toHaveBeenCalledWith(
      '7', { channel: 'email', phone: '555-1234', markCompleted: true }, 'http://localhost:3000'
    );
    expect(result).toEqual({ booking: { id: '7' }, feedbackDispatches: [] });
  });

  it('sendFeedbackInvite does not mark the booking completed', async () => {
    const { controller, bookingsService, req } = makeController();
    await controller.sendFeedbackInvite(req, '7', { channel: 'sms' });
    expect(bookingsService.adminCheckoutAndSendFeedback).toHaveBeenCalledWith(
      '7', { channel: 'sms', phone: undefined, markCompleted: false }, 'http://localhost:3000'
    );
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `npm test -- admin.controller admin.guard`
Expected: FAIL — `admin.guard.test.ts` passes already (guard is pre-existing and already correct — confirms no regression risk there); `admin.controller.test.ts` fails on missing methods / wrong constructor arity.

- [ ] **Step 3: Extract `resolveRequestOrigin` into `src/server/common/request-origin.ts`**

Move the function body verbatim from `src/server/bookings/bookings.controller.ts` (currently private to that file) into the new shared file, exported. Update `bookings.controller.ts` to import it from there instead of defining it locally — no behavior change.

- [ ] **Step 4: Implement in `admin.controller.ts`**

- Add `Post`, `HttpCode` to the existing `@nestjs/common` import.
- Import `BookingsService` from `../bookings/bookings.service.ts` and `resolveRequestOrigin` from `../common/request-origin.ts`.
- Add `BookingsService` to the constructor: `@Inject(BookingsService) private readonly bookingsService: BookingsService`.
- Add the two routes, both taking `@Req() req: AuthenticatedRequest` so the feedback dispatch gets a real origin for its action URLs (matching the existing customer-facing routes in `bookings.controller.ts`):

```ts
@Post('bookings/:id/checkout')
@HttpCode(200)
async checkoutBooking(
  @Req() req: AuthenticatedRequest,
  @Param('id') id: string,
  @Body() body: { channel?: string; phone?: string }
) {
  return this.bookingsService.adminCheckoutAndSendFeedback(
    id,
    { channel: body?.channel, phone: body?.phone, markCompleted: true },
    resolveRequestOrigin(req)
  );
}

@Post('bookings/:id/feedback-invite')
@HttpCode(200)
async sendFeedbackInvite(
  @Req() req: AuthenticatedRequest,
  @Param('id') id: string,
  @Body() body: { channel?: string; phone?: string }
) {
  return this.bookingsService.adminCheckoutAndSendFeedback(
    id,
    { channel: body?.channel, phone: body?.phone, markCompleted: false },
    resolveRequestOrigin(req)
  );
}
```

- [ ] **Step 5: Run the tests and verify they pass**

Run: `npm test -- admin.controller admin.guard`
Expected: PASS, 5/5.

- [ ] **Step 6: Verify the app still boots**

`BookingsService` is already in `AppModule`'s `providers` array (`src/server/app.module.ts`) — run `npm run dev`, hit `GET /api/health`, expect 200.

- [ ] **Step 7: Commit**

```bash
git add src/server/common/request-origin.ts src/server/auth/admin.guard.test.ts src/server/bookings/bookings.controller.ts src/server/admin/admin.controller.ts src/server/admin/admin.controller.test.ts
git commit -m "feat: add admin checkout and feedback-invite routes"
```

---

### Task 4: Extract `CheckoutDispatchPanel`

**Files:**
- Create: `src/components/CheckoutDispatchPanel.tsx`
- Test: `src/components/CheckoutDispatchPanel.test.tsx`

**Interfaces:**
- Consumes: `Icon` from `./Icon`; `FeedbackChannelPreference`, `SimulatedFeedbackDispatch` from `../types/stays`.
- Produces:
```ts
export interface CheckoutDispatchPanelProps {
  isCheckout: boolean; // true: booking is Confirmed and this dispatch also marks it Completed; false: resend on an already-Completed booking
  stayName: string;
  confirmationCode: string;
  registeredEmail: string;
  onDispatch: (opts: { channel: FeedbackChannelPreference; phone?: string }) => Promise<{ feedbackDispatches: SimulatedFeedbackDispatch[] }>;
  footer?: React.ReactNode; // rendered only after a successful dispatch, below the results list
}
export const CheckoutDispatchPanel: React.FC<CheckoutDispatchPanelProps>;
```
Used by Task 5 (`BookingsView.tsx`) and Task 6 (`AdminDashboardView.tsx`).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/CheckoutDispatchPanel.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CheckoutDispatchPanel } from './CheckoutDispatchPanel.tsx';

describe('CheckoutDispatchPanel', () => {
  it('dispatches the selected channel and phone, then shows the result', async () => {
    const onDispatch = vi.fn().mockResolvedValue({
      feedbackDispatches: [
        { messageId: '1', channel: 'sms', recipient: '+15551234', recipientName: 'A', bookingId: '1', confirmationCode: 'ABC123', stayName: 'Test Stay', status: 'Simulated (Sent)', messageBody: 'hi', actionUrl: '#' },
      ],
    });
    render(
      <CheckoutDispatchPanel
        isCheckout
        stayName="Test Stay"
        confirmationCode="ABC123"
        registeredEmail="a@b.com"
        onDispatch={onDispatch}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /sms/i }));
    await userEvent.type(screen.getByPlaceholderText(/\+81/i), '+15551234567');
    await userEvent.click(screen.getByRole('button', { name: /Complete Checkout & Send Invite/i }));

    expect(onDispatch).toHaveBeenCalledWith({ channel: 'sms', phone: '+15551234567' });
    expect(await screen.findByText(/Feedback & rating prompt sent via/i)).toBeInTheDocument();
  });

  it('shows the onDispatch rejection message instead of silently failing', async () => {
    const onDispatch = vi.fn().mockRejectedValue(new Error('Please provide a phone number'));
    render(
      <CheckoutDispatchPanel isCheckout stayName="Test Stay" confirmationCode="ABC123" registeredEmail="a@b.com" onDispatch={onDispatch} />
    );
    await userEvent.click(screen.getByRole('button', { name: /Complete Checkout & Send Invite/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please provide a phone number');
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `npm test -- CheckoutDispatchPanel`
Expected: FAIL — module does not exist.

- [ ] **Step 3: Implement `CheckoutDispatchPanel.tsx`**

Lift the JSX and constants from `src/components/BookingsView.tsx:34-39` (`CHANNEL_LABELS`) and `:452-583` (the `modalMode === 'dispatch'` branch) into this new file, as a standalone component with its own `useState` for `selectedChannel`, `phoneInput`, `dispatches`, `busy`, `error`. The button label switches on `isCheckout` (replacing the old `activeModalBooking.status === 'Confirmed'` check) between `"Complete Checkout & Send Invite"` and `"Send Feedback Request"`. On `onDispatch` rejection, catch and set `error` to `(err as Error).message`, rendered in a `role="alert"` element above the form (matching the existing error-banner styling). Render `footer` only when `dispatches.length > 0`.

- [ ] **Step 4: Run the test and verify it passes**

Run: `npm test -- CheckoutDispatchPanel`
Expected: PASS, 2/2.

- [ ] **Step 5: Commit**

```bash
git add src/components/CheckoutDispatchPanel.tsx src/components/CheckoutDispatchPanel.test.tsx
git commit -m "feat: extract CheckoutDispatchPanel from BookingsView"
```

---

### Task 5: Rewire `BookingsView` onto `CheckoutDispatchPanel`

**Files:**
- Modify: `src/components/BookingsView.tsx`
- Test: `src/components/BookingsView.test.tsx`

**Interfaces:**
- Consumes: `CheckoutDispatchPanel` (Task 4).
- No change to `BookingsViewProps` — existing `onCheckoutAndRequestFeedback` / `onSendFeedbackInvite` props are unchanged.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/BookingsView.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BookingsView } from './BookingsView.tsx';

const booking = {
  id: '1', confirmationCode: 'ABC123', stayId: 's1', stayName: 'Test Stay', stayImage: '',
  neighborhood: 'Gion', roomName: 'Suite', checkIn: 'Oct 1', checkOut: 'Oct 3', nights: 2,
  guests: 2, totalPaid: 500, paymentStatus: 'Paid (Demo)', paymentLast4: '4242',
  paymentMethod: 'Card', status: 'Confirmed', freeCancellation: true,
};

describe('BookingsView checkout flow', () => {
  it('submits the checkout dispatch through onCheckoutAndRequestFeedback', async () => {
    const onCheckoutAndRequestFeedback = vi.fn().mockResolvedValue({ booking, feedbackDispatches: [] });
    render(
      <BookingsView
        bookings={[booking as any]}
        authUser={{ id: 1, uid: 'u1', email: 'a@b.com', name: 'A', authProvider: 'local', role: 'guest' }}
        onCancelBooking={vi.fn()}
        onCheckoutAndRequestFeedback={onCheckoutAndRequestFeedback}
        onSendFeedbackInvite={vi.fn()}
        onSubmitFeedback={vi.fn()}
        onGoExplore={vi.fn()}
        onOpenStayById={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /Check Out & Send Feedback/i }));
    await userEvent.click(screen.getByRole('button', { name: /Complete Checkout & Send Invite/i }));

    expect(onCheckoutAndRequestFeedback).toHaveBeenCalledWith('1', { channel: 'email', phone: undefined });
  });

  it('still shows a Completed booking with its status and rating to a guest', () => {
    const completedBooking = {
      ...booking, id: '2', status: 'Completed',
      review: { rating: 5, comment: 'Wonderful stay', channel: 'email' },
    };
    render(
      <BookingsView
        bookings={[completedBooking as any]}
        authUser={{ id: 2, uid: 'u2', email: 'guest@b.com', name: 'Guest', authProvider: 'local', role: 'guest' }}
        onCancelBooking={vi.fn()}
        onCheckoutAndRequestFeedback={vi.fn()}
        onSendFeedbackInvite={vi.fn()}
        onSubmitFeedback={vi.fn()}
        onGoExplore={vi.fn()}
        onOpenStayById={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText(/Your Rating \(5\/5\)/i)).toBeInTheDocument();
  });
});
```

Note: the "Check Out & Send Feedback" button is currently gated to `authUser?.role === 'admin'` (from a prior change) — the first test's `authUser` must have `role: 'guest'` or `'admin'` matching whatever that gate currently requires. Use `role: 'admin'` if the button is still admin-only at the time this task runs; adjust the fixture to whichever role makes the button visible. The second test deliberately uses `role: 'guest'` — it is pinning down that completed-booking visibility (status + rating) is independent of that gate, which is the "still shows completed bookings to customers" requirement from the original request.

- [ ] **Step 2: Run the test and verify it fails**

Run: `npm test -- BookingsView`
Expected: FAIL (component still uses old inline JSX, or button not found).

- [ ] **Step 3: Implement in `BookingsView.tsx`**

Remove `CHANNEL_LABELS`, `selectedChannel`, `phoneInput`, `dispatches` (now owned by `CheckoutDispatchPanel`). Replace the `modalMode === 'dispatch'` branch (lines ~452-583) with:

```tsx
<CheckoutDispatchPanel
  isCheckout={activeModalBooking.status === 'Confirmed'}
  stayName={activeModalBooking.stayName}
  confirmationCode={activeModalBooking.confirmationCode}
  registeredEmail={authUser?.email ?? ''}
  onDispatch={(opts) =>
    activeModalBooking.status === 'Confirmed'
      ? onCheckoutAndRequestFeedback(activeModalBooking.id, opts)
      : onSendFeedbackInvite(activeModalBooking.id, opts)
  }
  footer={
    <button type="button" onClick={() => setModalMode('rate')} className="w-full bg-primary hover:bg-primary-container text-on-primary py-3 rounded-xl text-sm font-semibold shadow-md cursor-pointer">
      Rate &amp; Review Now
    </button>
  }
/>
```

Keep `modalMode`, `rating`, `comment`, `busy`, `modalError` for the Rate branch, unchanged.

- [ ] **Step 4: Run the test and verify it passes**

Run: `npm test -- BookingsView`
Expected: PASS, 2/2.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/BookingsView.tsx src/components/BookingsView.test.tsx
git commit -m "refactor: rewire BookingsView onto CheckoutDispatchPanel"
```

---

### Task 6: Admin booking details modal

**Files:**
- Modify: `src/components/AdminDashboardView.tsx`
- Test: `src/components/AdminDashboardView.test.tsx`

**Interfaces:**
- Consumes: `CheckoutDispatchPanel` (Task 4); `POST /api/admin/bookings/:id/checkout` and `/feedback-invite` (Task 3) via the existing `authFetch` prop.
- Produces: new local state `selectedBooking: AdminBookingRow | null`, handler `handleAdminDispatch(opts: { channel: FeedbackChannelPreference; phone?: string })`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/AdminDashboardView.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminDashboardView } from './AdminDashboardView.tsx';

const overview = {
  stats: { totalUsers: 1, googleUsersCount: 0, localUsersCount: 1, totalBookings: 1, confirmedBookings: 1, completedBookings: 0, cancelledBookings: 0, totalRevenue: 500, totalNightsBooked: 2 },
  users: [],
  bookings: [{
    id: '7', userId: 42, confirmationCode: 'ABC123', stayId: 's1', stayName: 'Aura Villa', stayImage: '',
    neighborhood: 'Gion', roomName: 'Suite', checkIn: 'Oct 1', checkOut: 'Oct 3', nights: 2, guests: 2,
    totalPaid: 500, paymentStatus: 'Paid (Demo)', paymentLast4: '4242', paymentMethod: 'Card',
    status: 'Confirmed', freeCancellation: true, bookedAt: 'Sep 1, 2026',
    guestName: 'Guest Person', guestEmail: 'guest@example.com', guestAuthProvider: 'local',
  }],
};

function mockAuthFetch() {
  return vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => overview })
    .mockResolvedValue({ ok: true, json: async () => ({ booking: { id: '7' }, feedbackDispatches: [] }) });
}

describe('AdminDashboardView booking details modal', () => {
  it('opens a details modal on row click and checks out through the admin endpoint', async () => {
    const authFetch = mockAuthFetch();
    render(
      <AdminDashboardView
        authUser={{ id: 1, uid: 'admin1', email: 'admin@example.com', name: 'Admin', authProvider: 'local', role: 'admin' }}
        authFetch={authFetch}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
        onGoExplore={vi.fn()}
      />
    );

    await userEvent.click(await screen.findByText('ABC123'));
    expect(await screen.findByText(/guest@example.com/i)).toBeInTheDocument();
    expect(screen.getByText(/Oct 1/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Complete Checkout & Send Invite/i }));

    expect(authFetch).toHaveBeenCalledWith(
      '/api/admin/bookings/7/checkout',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('does not open the details modal when clicking Cancel inside the row', async () => {
    const authFetch = mockAuthFetch();
    render(
      <AdminDashboardView
        authUser={{ id: 1, uid: 'admin1', email: 'admin@example.com', name: 'Admin', authProvider: 'local', role: 'admin' }}
        authFetch={authFetch}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
        onGoExplore={vi.fn()}
      />
    );

    await userEvent.click(await screen.findByRole('button', { name: /^Cancel$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `npm test -- AdminDashboardView`
Expected: FAIL — no modal appears on click.

- [ ] **Step 3: Implement in `AdminDashboardView.tsx`**

- Add `const [selectedBooking, setSelectedBooking] = useState<AdminBookingRow | null>(null);`
- On the table row (`:427`), add `onClick={() => setSelectedBooking(b)}` and a `cursor-pointer` class.
- On the Actions cell's buttons (`:476-502`), add `onClick={(e) => { e.stopPropagation(); void handleBookingStatus(b.id, ...); }}` so row-open and row-action don't both fire.
- Remove the `b.status === 'Confirmed'` "Complete" quick-action button (`:475-484`) — checkout now only happens through the modal.
- Add `handleAdminDispatch`:

```ts
const handleAdminDispatch = async (opts: { channel: FeedbackChannelPreference; phone?: string }) => {
  const endpoint = selectedBooking!.status === 'Confirmed' ? 'checkout' : 'feedback-invite';
  const res = await authFetch(`/api/admin/bookings/${selectedBooking!.id}/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts),
  });
  if (!res.ok) throw new Error('Failed to send feedback invite.');
  const data = await res.json();
  await loadOverview();
  return data;
};
```

- Add the modal JSX (mirroring `BookingsView`'s modal shell, including `role="dialog" aria-modal="true"` on the overlay so it is queryable/accessible the same way): header (stay name, confirmation code, close button), a details block (`checkIn`–`checkOut`, `nights`, `guests`, guest name/email, payment info, special request if present), then — only when `selectedBooking.status !== 'Cancelled'` — `<CheckoutDispatchPanel isCheckout={selectedBooking.status === 'Confirmed'} stayName={selectedBooking.stayName} confirmationCode={selectedBooking.confirmationCode} registeredEmail={selectedBooking.guestEmail} onDispatch={handleAdminDispatch} />`.

- [ ] **Step 4: Run the test and verify it passes**

Run: `npm test -- AdminDashboardView`
Expected: PASS, 2/2.

- [ ] **Step 5: Type-check and manual smoke**

Run: `npx tsc --noEmit`, then `npm run dev` and manually click a row in the admin bookings table to confirm the modal opens and Cancel/Restore still work without opening it.

- [ ] **Step 6: Commit**

```bash
git add src/components/AdminDashboardView.tsx src/components/AdminDashboardView.test.tsx
git commit -m "feat: add admin booking details modal with full checkout flow"
```
