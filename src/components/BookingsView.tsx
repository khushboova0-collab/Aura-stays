import React, { useEffect, useState } from 'react';
import {
  AuthUser,
  Booking,
  FeedbackChannelPreference,
  SimulatedFeedbackDispatch,
} from '../types/stays';
import { formatDisplayDate } from '../lib/date';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';

interface BookingsViewProps {
  bookings: Booking[];
  authUser: AuthUser | null;
  onCancelBooking: (bookingId: string) => void;
  onCheckoutAndRequestFeedback: (
    bookingId: string,
    opts: { channel: FeedbackChannelPreference; phone?: string }
  ) => Promise<{ booking: Booking; feedbackDispatches: SimulatedFeedbackDispatch[] }>;
  onSendFeedbackInvite: (
    bookingId: string,
    opts: { channel: FeedbackChannelPreference; phone?: string }
  ) => Promise<{ booking: Booking; feedbackDispatches: SimulatedFeedbackDispatch[] }>;
  onSubmitFeedback: (
    bookingId: string,
    opts: { rating: number; comment: string; channel: string }
  ) => Promise<void>;
  initialFeedbackBookingId?: string | null;
  onClearInitialFeedback?: () => void;
  onGoExplore: () => void;
  onOpenStayById: (stayId: string) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

const CHANNEL_LABELS: Record<FeedbackChannelPreference, string> = {
  email: 'Email',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  all: 'All Channels',
};

const CHANNEL_ICONS: Record<'email' | 'sms' | 'whatsapp', string> = {
  email: 'mail',
  sms: 'sms',
  whatsapp: 'chat',
};

export const BookingsView: React.FC<BookingsViewProps> = ({
  bookings,
  authUser,
  onCancelBooking,
  onCheckoutAndRequestFeedback,
  onSendFeedbackInvite,
  onSubmitFeedback,
  initialFeedbackBookingId,
  onClearInitialFeedback,
  onGoExplore,
  onOpenStayById,
  onOpenAuth,
}) => {
  const [activeModalBooking, setActiveModalBooking] = useState<Booking | null>(null);
  const [modalMode, setModalMode] = useState<'dispatch' | 'rate'>('dispatch');
  const [selectedChannel, setSelectedChannel] = useState<FeedbackChannelPreference>('email');
  const [phoneInput, setPhoneInput] = useState('');
  const [dispatches, setDispatches] = useState<SimulatedFeedbackDispatch[]>([]);
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialFeedbackBookingId || bookings.length === 0) return;
    const match = bookings.find((b) => b.id === initialFeedbackBookingId);
    if (match && match.status !== 'Cancelled') {
      setActiveModalBooking(match);
      setModalMode('rate');
      setRating(match.review?.rating ?? 5);
      setComment(match.review?.comment ?? '');
      setDispatches([]);
      setModalError(null);
      onClearInitialFeedback?.();
    }
  }, [initialFeedbackBookingId, bookings, onClearInitialFeedback]);

  const openDispatchModal = (booking: Booking) => {
    const defaultPhone = booking.guestPhone ?? authUser?.phone ?? '';
    setActiveModalBooking(booking);
    setModalMode('dispatch');
    setPhoneInput(defaultPhone);
    setSelectedChannel(
      booking.feedbackChannel ?? (defaultPhone ? 'all' : 'email')
    );
    setDispatches([]);
    setRating(booking.review?.rating ?? 5);
    setComment(booking.review?.comment ?? '');
    setModalError(null);
  };

  const openRateModal = (booking: Booking) => {
    setActiveModalBooking(booking);
    setModalMode('rate');
    setRating(booking.review?.rating ?? 5);
    setComment(booking.review?.comment ?? '');
    setDispatches([]);
    setModalError(null);
  };

  const closeModal = () => {
    setActiveModalBooking(null);
    setDispatches([]);
    setModalError(null);
    setBusy(false);
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalBooking) return;
    setModalError(null);

    const trimmedPhone = phoneInput.trim();
    const digits = trimmedPhone.replace(/\D/g, '');
    if ((selectedChannel === 'sms' || selectedChannel === 'whatsapp') && digits.length < 7) {
      setModalError('Please enter a valid phone number to send SMS or WhatsApp feedback.');
      return;
    }
    if (trimmedPhone && (digits.length < 7 || digits.length > 15)) {
      setModalError('Phone number should contain 7 to 15 digits (e.g. +81 90-1234-5678).');
      return;
    }

    setBusy(true);
    try {
      const result =
        activeModalBooking.status === 'Confirmed'
          ? await onCheckoutAndRequestFeedback(activeModalBooking.id, {
              channel: selectedChannel,
              phone: trimmedPhone || undefined,
            })
          : await onSendFeedbackInvite(activeModalBooking.id, {
              channel: selectedChannel,
              phone: trimmedPhone || undefined,
            });
      setActiveModalBooking(result.booking);
      setDispatches(result.feedbackDispatches);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to send feedback invite.');
    } finally {
      setBusy(false);
    }
  };

  const handleRatingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalBooking) return;
    setModalError(null);
    if (comment.trim().length < 3) {
      setModalError('Please enter at least a few words of feedback.');
      return;
    }

    setBusy(true);
    try {
      const usedChannel =
        dispatches[0]?.channel ??
        (selectedChannel === 'all' ? 'email' : selectedChannel);
      await onSubmitFeedback(activeModalBooking.id, {
        rating,
        comment: comment.trim(),
        channel: usedChannel,
      });
      closeModal();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to submit your rating.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-4xl mx-auto w-full px-4 sm:px-6 pt-5 pb-10">
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface tracking-tight">
          Your Bookings
        </h1>
        <p className="text-sm text-on-surface-variant mt-1">
          Upcoming itineraries, checkout feedback invites, and verified stay ratings
        </p>
      </div>

      {!authUser ? (
        <div className="bg-surface-container-lowest rounded-2xl p-8 sm:p-12 text-center shadow-[0_8px_24px_-4px_rgba(27,27,30,0.05)] max-w-lg mx-auto my-8">
          <div className="w-12 h-12 rounded-full bg-surface-container text-primary flex items-center justify-center mx-auto mb-3">
            <Icon name="lock" className="text-[24px]" />
          </div>
          <h2 className="font-display text-xl font-semibold text-on-surface">
            Sign in to view your bookings
          </h2>
          <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
            Your confirmed Kyoto reservations and payment receipts are saved to your Aura Stays
            account.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="bg-primary hover:bg-primary-container text-on-primary px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm cursor-pointer transition-colors"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="bg-surface-container hover:bg-surface-container-high text-on-surface px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
            >
              Create Account
            </button>
          </div>
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl p-8 sm:p-12 text-center shadow-[0_8px_24px_-4px_rgba(27,27,30,0.05)] max-w-lg mx-auto my-8">
          <div className="w-12 h-12 rounded-full bg-surface-container text-primary flex items-center justify-center mx-auto mb-3">
            <Icon name="calendar_month" className="text-[24px]" />
          </div>
          <h2 className="font-display text-xl font-semibold text-on-surface">
            No upcoming reservations
          </h2>
          <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
            Reserve a boutique hotel, luxury ryokan, or heritage machiya to see your itinerary here.
          </p>
          <button
            type="button"
            onClick={onGoExplore}
            className="mt-5 bg-primary hover:bg-primary-container text-on-primary px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm cursor-pointer transition-colors"
          >
            Browse Curated Stays
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {bookings.map((booking) => {
            const isCancelled = booking.status === 'Cancelled';
            const isCompleted = booking.status === 'Completed';
            const isAdmin = authUser?.role === 'admin';
            return (
              <article
                key={booking.id}
                className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] p-4 sm:p-5 flex flex-col sm:flex-row gap-4"
              >
                <button
                  type="button"
                  onClick={() => onOpenStayById(booking.stayId)}
                  className="w-full sm:w-44 aspect-[16/10] sm:aspect-square rounded-xl overflow-hidden bg-surface-container shrink-0 cursor-pointer"
                >
                  <SafeImage
                    src={booking.stayImage}
                    alt={booking.stayName}
                    className="w-full h-full object-cover"
                  />
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wider uppercase text-outline tabular-nums">
                        {booking.confirmationCode}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                          isCancelled
                            ? 'bg-error-container text-on-error-container'
                            : isCompleted
                              ? 'bg-primary-fixed text-on-primary-fixed-variant'
                              : 'bg-secondary-container text-on-secondary-container'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>

                    <h2 className="font-display text-xl font-semibold text-on-surface mt-1">
                      {booking.stayName}
                    </h2>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {booking.roomName} · {booking.neighborhood}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-on-surface">
                      {!isAdmin && (
                        <span className="flex items-center gap-1 font-medium">
                          <Icon name="calendar_today" className="text-[14px] text-tertiary" />
                          {formatDisplayDate(booking.checkIn)}–{formatDisplayDate(booking.checkOut)} (
                          {booking.nights} nights)
                          {booking.checkInTime ? ` · Arrives ${booking.checkInTime}` : ''}
                        </span>
                      )}
                      <span className="flex items-center gap-1 font-medium">
                        <Icon name="group" className="text-[14px] text-tertiary" />
                        {booking.guests} Guests
                      </span>
                      <span className="flex items-center gap-1 font-medium text-on-surface-variant">
                        <Icon name="credit_card" className="text-[14px] text-tertiary" />
                        {booking.paymentStatus ?? 'Paid (Demo)'}
                        {booking.paymentMethod === 'Wallet'
                          ? ' · Wallet'
                          : booking.paymentLast4
                            ? ` · •••• ${booking.paymentLast4}`
                            : ''}
                      </span>
                    </div>

                    {booking.specialRequest && (
                      <p className="text-xs text-on-surface-variant bg-surface-container-low rounded-lg px-3 py-2 mt-2.5">
                        Concierge note: {booking.specialRequest}
                      </p>
                    )}

                    {booking.review && (
                      <div className="mt-2.5 bg-primary-fixed/25 border border-primary/20 rounded-xl px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-primary">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Icon
                                key={idx}
                                name="star"
                                filled={idx < booking.review!.rating}
                                className={`text-[15px] ${
                                  idx < booking.review!.rating
                                    ? 'text-primary'
                                    : 'text-outline-variant'
                                }`}
                              />
                            ))}
                            <span className="text-xs font-semibold text-on-surface ml-1">
                              Your Rating ({booking.review.rating}/5)
                            </span>
                          </div>
                          <span className="text-[11px] uppercase tracking-wider font-semibold text-on-surface-variant">
                            via {booking.review.channel}
                          </span>
                        </div>
                        <p className="text-xs text-on-surface mt-1 leading-relaxed">
                          &ldquo;{booking.review.comment}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-surface-container flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-on-surface-variant">Total paid</span>
                      <p className="text-base font-bold text-on-surface tabular-nums">
                        ${booking.totalPaid.toLocaleString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStayById(booking.stayId)}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-surface-container hover:bg-surface-container-high text-on-surface cursor-pointer transition-colors"
                      >
                        View Stay
                      </button>

                      {!isCancelled && isAdmin && (
                        <button
                          type="button"
                          onClick={() => openDispatchModal(booking)}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-primary hover:bg-primary-container text-on-primary cursor-pointer transition-colors inline-flex items-center gap-1.5"
                        >
                          <Icon
                            name={isCompleted ? 'mark_chat_read' : 'logout'}
                            className="text-[15px]"
                          />
                          <span>
                            {isCompleted ? 'Send Feedback Link' : 'Check Out & Send Feedback'}
                          </span>
                        </button>
                      )}

                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => openRateModal(booking)}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-secondary-container/70 hover:bg-secondary-container text-on-secondary-container cursor-pointer transition-colors inline-flex items-center gap-1"
                        >
                          <Icon name="star" className="text-[15px]" />
                          <span>{booking.review ? 'Edit Rating' : 'Rate Stay'}</span>
                        </button>
                      )}

                      {!isCancelled && !isCompleted && (
                        <button
                          type="button"
                          onClick={() => onCancelBooking(booking.id)}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold text-error bg-error-container/40 hover:bg-error-container cursor-pointer transition-colors"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Checkout Feedback Dispatch & Rating Modal */}
      {activeModalBooking && (
        <div
          className="fixed inset-0 z-50 bg-inverse-surface/45 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={closeModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-lg bg-surface-container-lowest rounded-t-3xl md:rounded-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-surface-container">
              <div>
                <h2 className="font-display text-lg font-semibold text-on-surface">
                  {modalMode === 'rate'
                    ? 'Rate & Review Your Stay'
                    : activeModalBooking.status === 'Confirmed'
                      ? 'Check Out & Request Feedback'
                      : 'Send Feedback Request'}
                </h2>
                <p className="text-[11px] text-on-surface-variant">
                  {activeModalBooking.stayName} · {activeModalBooking.confirmationCode}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close feedback dialog"
                onClick={closeModal}
                className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-4">
              {modalError && (
                <div
                  role="alert"
                  className="bg-error-container text-on-error-container px-3.5 py-2.5 rounded-xl text-xs font-medium"
                >
                  {modalError}
                </div>
              )}

              {modalMode === 'dispatch' ? (
                <>
                  {dispatches.length === 0 ? (
                    <form onSubmit={(e) => void handleDispatch(e)} className="flex flex-col gap-4">
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        {activeModalBooking.status === 'Confirmed'
                          ? 'Complete checkout for this stay and immediately dispatch a feedback & star-rating prompt via Email, SMS, or WhatsApp.'
                          : 'Send a rating and feedback link to your registered email or phone number.'}
                      </p>

                      <div>
                        <span className="text-xs font-semibold text-on-surface block mb-1.5">
                          Select Channel
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-surface-container rounded-xl">
                          {(['email', 'sms', 'whatsapp', 'all'] as const).map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => setSelectedChannel(ch)}
                              className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                selectedChannel === ch
                                  ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                                  : 'text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {CHANNEL_LABELS[ch]}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="bg-surface-container-low rounded-xl p-3 text-xs space-y-1">
                        <p className="text-on-surface-variant">
                          Registered Email:{' '}
                          <strong className="text-on-surface">{authUser?.email}</strong>
                        </p>
                      </div>

                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-on-surface">
                          Phone / WhatsApp Number{' '}
                          {selectedChannel === 'sms' || selectedChannel === 'whatsapp'
                            ? '(Required)'
                            : '(Optional for Email-only)'}
                        </span>
                        <input
                          type="tel"
                          placeholder="+81 90-1234-5678"
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full bg-primary hover:bg-primary-container text-on-primary py-3 rounded-xl text-sm font-semibold shadow-md cursor-pointer disabled:opacity-60"
                      >
                        {busy
                          ? 'Sending feedback invite…'
                          : activeModalBooking.status === 'Confirmed'
                            ? 'Complete Checkout & Send Invite'
                            : 'Send Feedback Request'}
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-3.5">
                      <div className="bg-secondary-container/45 border border-secondary/25 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-xs text-on-surface">
                        <Icon name="check_circle" filled className="text-[18px] text-secondary shrink-0" />
                        <span>
                          Feedback &amp; rating prompt sent via{' '}
                          <strong>
                            {dispatches.map((d) => d.channel.toUpperCase()).join(', ')}
                          </strong>
                          .
                        </span>
                      </div>

                      {dispatches.map((d) => (
                        <div
                          key={d.messageId}
                          className="bg-surface-container-low border border-outline-variant/35 rounded-2xl p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface uppercase tracking-wide">
                              <Icon
                                name={CHANNEL_ICONS[d.channel]}
                                className="text-[16px] text-primary"
                              />
                              {d.channel}
                            </span>
                            <span className="text-[11px] font-medium text-secondary">
                              {d.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-on-surface-variant">
                            To: <strong className="text-on-surface">{d.recipient}</strong>
                          </p>
                          {d.subject && (
                            <p className="text-[11px] text-on-surface-variant">
                              Subject: <strong className="text-on-surface">{d.subject}</strong>
                            </p>
                          )}
                          <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-on-surface bg-surface-container-lowest border border-outline-variant/35 rounded-xl p-2.5 max-h-36 overflow-y-auto">
                            {d.messageBody}
                          </pre>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <a
                              href={d.actionUrl}
                              target={d.channel === 'whatsapp' ? '_blank' : undefined}
                              rel={d.channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
                              className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                            >
                              <span>Open in {d.channel.toUpperCase()}</span>
                              <Icon name="open_in_new" className="text-[13px]" />
                            </a>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => setModalMode('rate')}
                        className="w-full bg-primary hover:bg-primary-container text-on-primary py-3 rounded-xl text-sm font-semibold shadow-md cursor-pointer"
                      >
                        Rate &amp; Review Now
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <form onSubmit={(e) => void handleRatingSubmit(e)} className="flex flex-col gap-4">
                  <div>
                    <span className="text-xs font-semibold text-on-surface block mb-2">
                      Overall Stay Rating
                    </span>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} stars`}
                          onClick={() => setRating(star)}
                          className="p-1.5 rounded-lg hover:bg-surface-container cursor-pointer transition-transform active:scale-90"
                        >
                          <Icon
                            name="star"
                            filled={star <= rating}
                            className={`text-[28px] ${
                              star <= rating ? 'text-primary' : 'text-outline-variant'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="text-sm font-semibold text-on-surface ml-2 tabular-nums">
                        {rating} / 5
                      </span>
                    </div>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-on-surface">
                      Your Feedback &amp; Experience
                    </span>
                    <textarea
                      required
                      rows={4}
                      placeholder="Share highlights from your stay, room comfort, hospitality, or Kyoto dining..."
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                    />
                  </label>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setModalMode('dispatch')}
                      className="px-4 py-3 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer"
                    >
                      Send Link Again
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 bg-primary hover:bg-primary-container text-on-primary py-3 rounded-xl text-sm font-semibold shadow-md cursor-pointer disabled:opacity-60"
                    >
                      {busy ? 'Submitting review…' : 'Submit Rating & Feedback'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
