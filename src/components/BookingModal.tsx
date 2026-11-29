import React, { useEffect, useState } from 'react';
import {
  AuthUser,
  Booking,
  FeedbackChannelPreference,
  RoomOption,
  SearchParams,
  Stay,
} from '../types/stays';
import { formatDisplayDate } from '../lib/date';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';

export interface CreateBookingInput {
  stayId: string;
  stayName: string;
  stayImage: string;
  neighborhood: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  nights: number;
  guests: number;
  totalPaid: number;
  freeCancellation: boolean;
  specialRequest?: string;
  paymentMethod: 'Card' | 'Wallet';
  cardLast4: string;
  guestPhone?: string;
  feedbackChannel: FeedbackChannelPreference;
}

interface BookingModalProps {
  stay: Stay | null;
  initialRoom?: RoomOption | null;
  searchParams: SearchParams;
  authUser: AuthUser | null;
  onClose: () => void;
  onRequireAuth: (stay: Stay, room?: RoomOption) => void;
  onCreateBooking: (input: CreateBookingInput) => Promise<Booking>;
  onViewBookings?: () => void;
}

type CheckoutStep = 'details' | 'payment' | 'confirmed';

function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  stay,
  initialRoom,
  searchParams,
  authUser,
  onClose,
  onRequireAuth,
  onCreateBooking,
  onViewBookings,
}) => {
  const [step, setStep] = useState<CheckoutStep>('details');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [feedbackChannel, setFeedbackChannel] = useState<FeedbackChannelPreference>('email');
  const [specialRequest, setSpecialRequest] = useState('');
  const [addTeaCeremony, setAddTeaCeremony] = useState(false);

  // Dummy payment fields
  const [paymentMethod, setPaymentMethod] = useState<'Card' | 'Wallet'>('Card');
  const [cardholderName, setCardholderName] = useState('');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('424');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [showEmailPreview, setShowEmailPreview] = useState(false);

  useEffect(() => {
    if (stay) {
      setStep('details');
      setSelectedRoomId(initialRoom?.id ?? stay.rooms[0]?.id ?? '');
      setConfirmedBooking(null);
      setShowEmailPreview(false);
      setSpecialRequest('');
      setAddTeaCeremony(false);
      setErrorMsg(null);
      setIsSubmitting(false);
      setPaymentMethod('Card');
      setGuestName(authUser?.name ?? '');
      setGuestEmail(authUser?.email ?? '');
      setGuestPhone(authUser?.phone ?? '');
      setFeedbackChannel(authUser?.phone ? 'all' : 'email');
      setCardholderName(authUser?.name ?? '');
    }
  }, [stay, initialRoom, authUser]);

  if (!stay) return null;

  const room = stay.rooms.find((r) => r.id === selectedRoomId) ?? stay.rooms[0];
  const nightlyBase = stay.pricePerNight + (room?.priceDelta ?? 0);
  const roomSubtotal = nightlyBase * searchParams.nights * searchParams.rooms;
  const teaFee = addTeaCeremony ? 85 * searchParams.guests : 0;
  const taxesAndFees = Math.round((roomSubtotal + teaFee) * stay.taxRate);
  const grandTotal = roomSubtotal + teaFee + taxesAndFees;

  const handleDetailsNext = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!authUser) {
      onRequireAuth(stay, room);
      return;
    }
    const phoneDigits = guestPhone.replace(/\D/g, '');
    if ((feedbackChannel === 'sms' || feedbackChannel === 'whatsapp') && phoneDigits.length < 7) {
      setErrorMsg('Please enter a valid phone number for SMS or WhatsApp feedback.');
      return;
    }
    if (guestPhone.trim() && (phoneDigits.length < 7 || phoneDigits.length > 15)) {
      setErrorMsg('Phone number should contain 7 to 15 digits (e.g. +81 90-1234-5678).');
      return;
    }
    if (!cardholderName.trim()) {
      setCardholderName(guestName.trim() || authUser.name);
    }
    setStep('payment');
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (paymentMethod === 'Card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12) {
        setErrorMsg('Please enter a valid demo card number (or click Fill Demo Visa).');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        setErrorMsg('Please enter expiry in MM/YY format.');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvc)) {
        setErrorMsg('Please enter a 3 or 4 digit security code.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const cardDigits = cardNumber.replace(/\D/g, '');
      const cardLast4 = cardDigits.slice(-4) || '4242';
      const created = await onCreateBooking({
        stayId: stay.id,
        stayName: stay.name,
        stayImage: stay.images[0],
        neighborhood: `${stay.neighborhood}, Kyoto`,
        roomName: room.name,
        checkIn: searchParams.checkIn,
        checkOut: searchParams.checkOut,
        checkInTime: searchParams.checkInTime,
        nights: searchParams.nights,
        guests: searchParams.guests,
        totalPaid: grandTotal,
        freeCancellation: stay.freeCancellation,
        specialRequest:
          specialRequest.trim() ||
          (addTeaCeremony ? 'Private Tea Ceremony included' : undefined),
        paymentMethod,
        cardLast4,
        guestPhone: guestPhone.trim() || undefined,
        feedbackChannel,
      });
      setConfirmedBooking(created);
      setStep('confirmed');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete booking.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepTitle =
    step === 'confirmed'
      ? 'Reservation Confirmed'
      : step === 'payment'
        ? 'Demo Payment Checkout'
        : 'Complete Your Reservation';

  return (
    <div
      className="fixed inset-0 z-50 bg-inverse-surface/45 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bookingModalTitle"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg bg-surface-container-lowest rounded-t-3xl md:rounded-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 flex items-center justify-between border-b border-surface-container">
          <div className="flex items-center gap-2">
            {step === 'payment' && (
              <button
                type="button"
                aria-label="Back to stay details"
                onClick={() => {
                  setErrorMsg(null);
                  setStep('details');
                }}
                className="w-8 h-8 rounded-full hover:bg-surface-container flex items-center justify-center text-on-surface cursor-pointer"
              >
                <Icon name="arrow_back" className="text-[18px]" />
              </button>
            )}
            <div>
              <h2 id="bookingModalTitle" className="font-display text-lg font-semibold text-on-surface">
                {stepTitle}
              </h2>
              {step !== 'confirmed' && (
                <p className="text-[11px] text-on-surface-variant">
                  Step {step === 'details' ? '1' : '2'} of 2 ·{' '}
                  {step === 'details' ? 'Guest & Suite' : 'Dummy Payment'}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close booking dialog"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
          >
            <Icon name="close" className="text-[18px]" />
          </button>
        </div>

        {step === 'confirmed' && confirmedBooking ? (
          <div className="p-6 flex flex-col items-center text-center gap-4 overflow-y-auto">
            <div className="w-14 h-14 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center">
              <Icon name="check_circle" filled className="text-[32px]" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-secondary tabular-nums">
                {confirmedBooking.confirmationCode}
              </p>
              <h3 className="font-display text-2xl font-semibold text-on-surface mt-1">
                {confirmedBooking.stayName}
              </h3>
              <p className="text-sm text-on-surface-variant mt-1">
                {confirmedBooking.roomName} · {formatDisplayDate(confirmedBooking.checkIn)}–
                {formatDisplayDate(confirmedBooking.checkOut)} ({confirmedBooking.nights} nights)
                {confirmedBooking.checkInTime ? ` · Arrives ${confirmedBooking.checkInTime}` : ''}
              </p>
            </div>
            <div className="w-full bg-surface-container-low rounded-2xl p-4 text-left text-xs text-on-surface-variant space-y-2">
              <div className="flex justify-between">
                <span>Guests</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {confirmedBooking.guests} Guests
                </span>
              </div>
              <div className="flex justify-between">
                <span>Payment Receipt</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {confirmedBooking.paymentStatus ?? 'Paid (Demo)'} ·{' '}
                  {confirmedBooking.paymentMethod === 'Wallet'
                    ? 'Digital Wallet'
                    : `•••• ${confirmedBooking.paymentLast4 ?? '4242'}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Total Paid</span>
                <span className="font-bold text-on-surface tabular-nums">
                  ${confirmedBooking.totalPaid.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Itinerary Saved</span>
                <span className="font-semibold text-secondary">Added to Your Bookings</span>
              </div>
            </div>

            {confirmedBooking.emailConfirmation && (
              <div className="w-full bg-secondary-container/40 border border-secondary/25 rounded-2xl p-4 text-left space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Icon name="mark_email_read" className="text-[18px] text-secondary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface">
                        Confirmation Email Sent (Simulated)
                      </p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        To: {confirmedBooking.emailConfirmation.to}
                      </p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        Subject: {confirmedBooking.emailConfirmation.subject}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEmailPreview((prev) => !prev)}
                    className="text-[11px] font-semibold text-primary hover:underline shrink-0 cursor-pointer"
                  >
                    {showEmailPreview ? 'Hide Email' : 'Preview Email'}
                  </button>
                </div>

                {showEmailPreview && (
                  <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-on-surface bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3 max-h-48 overflow-y-auto">
                    {confirmedBooking.emailConfirmation.textBody}
                  </pre>
                )}
              </div>
            )}

            <div className="w-full flex flex-col sm:flex-row gap-2.5">
              {onViewBookings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewBookings();
                  }}
                  className="flex-1 bg-surface-container hover:bg-surface-container-high text-on-surface py-3 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
                >
                  View Bookings
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 bg-primary hover:bg-primary-container text-on-primary py-3 rounded-xl text-sm font-semibold shadow-md cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : step === 'payment' ? (
          <form onSubmit={(e) => void handlePaymentSubmit(e)} className="flex flex-col flex-1 overflow-hidden">
            <div className="overflow-y-auto px-5 py-4 flex flex-col gap-4">
              {/* Demo Notice */}
              <div className="bg-secondary-container/50 border border-secondary/25 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-on-surface">
                  <Icon name="verified_user" className="text-[18px] text-secondary shrink-0" />
                  <span>
                    <strong>Demo Checkout:</strong> Simulated payment — no real card charge.
                  </span>
                </div>
                {paymentMethod === 'Card' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCardNumber('4242 4242 4242 4242');
                      setCardExpiry('12/28');
                      setCardCvc('424');
                      if (!cardholderName.trim()) {
                        setCardholderName(guestName.trim() || authUser?.name || 'Aura Guest');
                      }
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline shrink-0 cursor-pointer"
                  >
                    Fill Demo Visa
                  </button>
                )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="bg-error-container text-on-error-container px-3.5 py-2.5 rounded-xl text-xs font-medium"
                >
                  {errorMsg}
                </div>
              )}

              {/* Payment Method Selector */}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'Card', label: 'Credit / Debit Card', icon: 'credit_card' },
                    { id: 'Wallet', label: 'Digital Wallet', icon: 'account_balance_wallet' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition-all ${
                      paymentMethod === m.id
                        ? 'bg-primary-fixed/30 border-primary text-on-surface font-semibold'
                        : 'bg-surface-container-low border-transparent text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <Icon name={m.icon} className="text-[18px] text-primary shrink-0" />
                    <span className="text-xs">{m.label}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === 'Card' ? (
                <div className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-on-surface">Cardholder Name</span>
                    <input
                      type="text"
                      required
                      value={cardholderName}
                      onChange={(e) => setCardholderName(e.target.value)}
                      placeholder="Name on card"
                      className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-on-surface">Card Number</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-on-surface">Expiry</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                        placeholder="MM/YY"
                        className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-on-surface">CVC</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={4}
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="424"
                        className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="bg-surface-container-low rounded-2xl p-4 text-center">
                  <Icon name="contactless" className="text-[28px] text-primary mx-auto" />
                  <p className="text-sm font-semibold text-on-surface mt-2">
                    Instant Express Wallet (Demo)
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Click below to simulate instant wallet authorization for{' '}
                    <strong className="text-on-surface">${grandTotal.toLocaleString()}</strong>.
                  </p>
                </div>
              )}

              <div className="bg-surface-container-low rounded-2xl p-3.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-on-surface">{stay.name}</p>
                  <p className="text-on-surface-variant mt-0.5">
                    {room.name} · {formatDisplayDate(searchParams.checkIn)}–
                    {formatDisplayDate(searchParams.checkOut)} · Arrives {searchParams.checkInTime}
                  </p>
                </div>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  ${grandTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 bg-surface-container-lowest border-t border-surface-container flex items-center gap-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-primary hover:bg-primary-container text-on-primary py-3.5 rounded-xl text-sm font-semibold shadow-md active:scale-[0.98] transition-all cursor-pointer tabular-nums disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Authorizing payment…'
                  : `Pay $${grandTotal.toLocaleString()} & Confirm Booking`}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleDetailsNext} className="flex flex-col flex-1 overflow-hidden">
            <div className="overflow-y-auto px-5 py-4 flex flex-col gap-4">
              {/* Stay Summary */}
              <div className="flex items-center gap-3 bg-surface-container-low p-3 rounded-2xl">
                <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-surface-container">
                  <SafeImage
                    src={stay.images[0]}
                    fallbackSrc={stay.fallbackImage}
                    alt={stay.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-base font-semibold text-on-surface truncate">
                    {stay.name}
                  </p>
                  <p className="text-xs text-on-surface-variant truncate">
                    {formatDisplayDate(searchParams.checkIn)}–{formatDisplayDate(searchParams.checkOut)} ·{' '}
                    {searchParams.guests} Guests,{' '}
                    {searchParams.rooms} {searchParams.rooms === 1 ? 'Room' : 'Rooms'}
                  </p>
                  <p className="text-xs font-semibold text-secondary mt-0.5">
                    {stay.freeCancellation
                      ? 'Free cancellation included'
                      : 'Non-refundable atelier rate'}
                  </p>
                </div>
              </div>

              {!authUser && (
                <div className="bg-primary-fixed/30 border border-primary/25 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-on-surface">
                    <Icon name="lock" className="text-[16px] text-primary shrink-0" />
                    <span>Sign in or create an account to save your booking &amp; pay.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequireAuth(stay, room)}
                    className="text-xs font-semibold text-primary hover:underline shrink-0 cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              )}

              {/* Room Choice */}
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Suite / Room Selection</span>
                <select
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {stay.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (${stay.pricePerNight + r.priceDelta}/night)
                    </option>
                  ))}
                </select>
              </label>

              {/* Experience Add-on */}
              <label className="flex items-center justify-between gap-3 bg-surface-container-low p-3.5 rounded-xl cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    Private Tea Ceremony &amp; Matcha Tasting
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Hosted by resident tea master (+$85 / guest)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={addTeaCeremony}
                  onChange={(e) => setAddTeaCeremony(e.target.checked)}
                  className="accent-primary w-4 h-4 rounded cursor-pointer"
                />
              </label>

              {/* Guest Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">Primary Guest</span>
                  <input
                    type="text"
                    required
                    placeholder="Full name"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    Registered Confirmation Email
                  </span>
                  <input
                    type="email"
                    required
                    readOnly={Boolean(authUser)}
                    placeholder="you@example.com"
                    value={authUser ? authUser.email : guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    className={`bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary ${
                      authUser ? 'opacity-80 cursor-not-allowed' : ''
                    }`}
                  />
                  {authUser && (
                    <span className="text-[11px] text-on-surface-variant">
                      Confirmation email will be sent here automatically.
                    </span>
                  )}
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  Phone / WhatsApp Number (for Checkout Feedback)
                </span>
                <input
                  type="tel"
                  placeholder="+81 90-1234-5678"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  Post-Checkout Feedback &amp; Rating Channel
                </span>
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-surface-container rounded-xl">
                  {(
                    [
                      { id: 'email', label: 'Email' },
                      { id: 'sms', label: 'SMS' },
                      { id: 'whatsapp', label: 'WhatsApp' },
                      { id: 'all', label: 'All' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFeedbackChannel(opt.id)}
                      className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        feedbackChannel === opt.id
                          ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-on-surface-variant">
                  We&apos;ll send a rating &amp; feedback prompt via this channel when you check out.
                </span>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  Concierge Note (Optional)
                </span>
                <input
                  type="text"
                  placeholder="Dietary preferences, late arrival, pillow request..."
                  value={specialRequest}
                  onChange={(e) => setSpecialRequest(e.target.value)}
                  className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>

              {/* Price Breakdown */}
              <div className="bg-surface-container-low rounded-2xl p-4 flex flex-col gap-2 text-xs">
                <div className="flex justify-between text-on-surface-variant tabular-nums">
                  <span>
                    ${nightlyBase} × {searchParams.nights} nights × {searchParams.rooms}{' '}
                    {searchParams.rooms === 1 ? 'room' : 'rooms'}
                  </span>
                  <span>${roomSubtotal.toLocaleString()}</span>
                </div>
                {addTeaCeremony && (
                  <div className="flex justify-between text-on-surface-variant tabular-nums">
                    <span>Private Tea Ceremony ({searchParams.guests} guests)</span>
                    <span>${teaFee.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-on-surface-variant tabular-nums">
                  <span>Kyoto accommodation tax &amp; service fees (12%)</span>
                  <span>${taxesAndFees.toLocaleString()}</span>
                </div>
                <div className="pt-2 border-t border-surface-container-high flex justify-between text-sm font-bold text-on-surface tabular-nums">
                  <span>Total (USD)</span>
                  <span>${grandTotal.toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5 bg-surface-container-lowest border-t border-surface-container flex items-center gap-3">
              <button
                type="submit"
                className="w-full bg-primary hover:bg-primary-container text-on-primary py-3.5 rounded-xl text-sm font-semibold shadow-md active:scale-[0.98] transition-all cursor-pointer tabular-nums"
              >
                {authUser
                  ? `Continue to Payment · $${grandTotal.toLocaleString()}`
                  : 'Sign In to Continue to Payment'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
