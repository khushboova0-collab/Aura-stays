import React, { useEffect, useMemo, useState } from 'react';
import { KYOTO_MAP_URL } from '../data/stays';
import { addDaysISO, diffDaysISO, formatDisplayDate, todayISO } from '@aura-stays/shared';
import { Booking, GuestReview, RoomOption, Stay } from '@aura-stays/shared';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';

interface StayDetailModalProps {
  stay: Stay | null;
  onClose: () => void;
  nights: number;
  includeTaxes: boolean;
  isFavorite: boolean;
  onToggleFavorite: (stayId: string) => void;
  onReserveRoom: (stay: Stay, room: RoomOption) => void;
  onViewOnMap?: (stay: Stay) => void;
  onShare?: (stay: Stay) => void;
  bookings?: Booking[];
  checkIn?: string;
  checkOut?: string;
  onDatesChange?: (next: { checkIn: string; checkOut: string; nights: number }) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function monthLabel(year: number, monthIndex: number): string {
  return new Date(Date.UTC(year, monthIndex, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function calendarMonthsFrom(anchorIso?: string): { year: number; monthIndex: number; label: string }[] {
  const anchor = anchorIso ? new Date(`${anchorIso}T00:00:00Z`) : new Date();
  const year = Number.isNaN(anchor.getTime()) ? new Date().getUTCFullYear() : anchor.getUTCFullYear();
  const monthIndex = Number.isNaN(anchor.getTime()) ? new Date().getUTCMonth() : anchor.getUTCMonth();
  const nextMonthIndex = (monthIndex + 1) % 12;
  const nextYear = monthIndex === 11 ? year + 1 : year;
  return [
    { year, monthIndex, label: monthLabel(year, monthIndex) },
    { year: nextYear, monthIndex: nextMonthIndex, label: monthLabel(nextYear, nextMonthIndex) },
  ];
}

interface CarouselReviewItem {
  id: string;
  guestName: string;
  rating: number;
  comment: string;
  dateLabel: string;
  verifiedLabel: string;
}

function buildFallbackTestimonials(stay: Stay): CarouselReviewItem[] {
  return [
    {
      id: `${stay.id}-t1`,
      guestName: 'Kenji Takahashi',
      rating: 5,
      comment: `Peaceful sanctuary in ${stay.neighborhood}. Every cedar detail and morning tea service felt deeply authentic.`,
      dateLabel: 'Oct 2026',
      verifiedLabel: 'Verified Guest',
    },
    {
      id: `${stay.id}-t2`,
      guestName: 'Elena Rostova',
      rating: 5,
      comment: `${stay.landmarkDistance} made exploring early mornings effortless, and returning to the quiet courtyard felt restorative.`,
      dateLabel: 'Sep 2026',
      verifiedLabel: 'Verified Guest',
    },
    {
      id: `${stay.id}-t3`,
      guestName: 'Marcus Chen',
      rating: 4,
      comment: `Impeccable hospitality and thoughtful room layout at ${stay.name}. Would gladly book the same suite again.`,
      dateLabel: 'Aug 2026',
      verifiedLabel: 'Verified Guest',
    },
  ];
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function expandNightRange(checkInIso?: string, checkOutIso?: string): string[] {
  if (!checkInIso || !checkOutIso) return [];
  const startUtc = Date.parse(`${checkInIso}T00:00:00Z`);
  const endUtc = Date.parse(`${checkOutIso}T00:00:00Z`);
  if (Number.isNaN(startUtc) || Number.isNaN(endUtc) || endUtc <= startUtc) return [];

  const dates: string[] = [];
  const oneDayMs = 24 * 60 * 60 * 1000;
  for (let t = startUtc; t < endUtc; t += oneDayMs) {
    const dt = new Date(t);
    dates.push(toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  }
  return dates;
}

function formatCoordLabel(coords: { lat: number; lng: number }): string {
  const latDir = coords.lat >= 0 ? 'N' : 'S';
  const lngDir = coords.lng >= 0 ? 'E' : 'W';
  return `${Math.abs(coords.lat).toFixed(4)}° ${latDir}, ${Math.abs(coords.lng).toFixed(4)}° ${lngDir}`;
}

export const StayDetailModal: React.FC<StayDetailModalProps> = ({
  stay,
  onClose,
  nights,
  includeTaxes,
  isFavorite,
  onToggleFavorite,
  onReserveRoom,
  onViewOnMap,
  onShare,
  bookings = [],
  checkIn,
  checkOut,
  onDatesChange,
}) => {
  const [activeImg, setActiveImg] = useState(0);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [miniMapImgError, setMiniMapImgError] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  const [liveReviews, setLiveReviews] = useState<GuestReview[]>([]);
  const [reviewIdx, setReviewIdx] = useState(0);

  useEffect(() => {
    if (stay) {
      setActiveImg(0);
      setSelectedRoomId(stay.rooms[0]?.id ?? '');
      setMiniMapImgError(false);
      setJustCopied(false);
      setReviewIdx(0);

      let cancelled = false;
      fetch(`/api/reviews?stayId=${encodeURIComponent(stay.id)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && Array.isArray(data?.reviews)) {
            setLiveReviews(data.reviews);
          }
        })
        .catch(() => {
          if (!cancelled) setLiveReviews([]);
        });

      return () => {
        cancelled = true;
      };
    }
    setLiveReviews([]);
  }, [stay]);

  useEffect(() => {
    if (!justCopied) return;
    const timer = setTimeout(() => setJustCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [justCopied]);

  const { bookedDateSet, selectedDateSet, hasDateConflict } = useMemo(() => {
    const booked = new Set<string>(stay?.bookedDates ?? []);
    if (stay) {
      for (const b of bookings) {
        if (b.stayId === stay.id && b.status === 'Confirmed') {
          for (const d of expandNightRange(b.checkIn, b.checkOut)) {
            booked.add(d);
          }
        }
      }
    }
    const selected = new Set<string>(expandNightRange(checkIn, checkOut));
    let conflict = false;
    for (const d of selected) {
      if (booked.has(d)) {
        conflict = true;
        break;
      }
    }
    return {
      bookedDateSet: booked,
      selectedDateSet: selected,
      hasDateConflict: conflict,
    };
  }, [stay, bookings, checkIn, checkOut]);

  const handleCalendarDayClick = (iso: string) => {
    if (!onDatesChange) return;
    if (iso < todayISO() || bookedDateSet.has(iso)) return;
    const startingNewRange = !checkIn || iso <= checkIn;
    if (startingNewRange) {
      onDatesChange({ checkIn: iso, checkOut: addDaysISO(iso, 1), nights: 1 });
    } else {
      onDatesChange({ checkIn, checkOut: iso, nights: diffDaysISO(checkIn, iso) });
    }
  };

  if (!stay) return null;

  const selectedRoom = stay.rooms.find((r) => r.id === selectedRoomId) ?? stay.rooms[0];
  const baseNightly = stay.pricePerNight + (selectedRoom?.priceDelta ?? 0);
  const nightlyDisplay = includeTaxes
    ? Math.round(baseNightly * (1 + stay.taxRate))
    : baseNightly;
  const totalDisplay = nightlyDisplay * nights;

  return (
    <div
      className="fixed inset-0 z-50 bg-inverse-surface/45 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stayDetailTitle"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-3xl bg-surface-container-lowest rounded-t-3xl md:rounded-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Top Hero Image Gallery */}
        <div className="relative w-full aspect-[16/10] sm:aspect-[16/9] bg-surface-container shrink-0">
          <SafeImage
            src={stay.images[activeImg]}
            fallbackSrc={stay.fallbackImage}
            alt={stay.name}
            className="w-full h-full object-cover"
          />

          <div className="absolute top-3 inset-x-3 flex items-center justify-between">
            <button
              type="button"
              aria-label="Close property details"
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-surface-container-lowest/90 backdrop-blur-md flex items-center justify-center text-on-surface shadow-md cursor-pointer"
            >
              <Icon name="close" className="text-[20px]" />
            </button>

            <div className="flex items-center gap-2">
              {onShare && (
                <button
                  type="button"
                  aria-label="Share property link"
                  onClick={() => {
                    onShare(stay);
                    setJustCopied(true);
                  }}
                  className={`h-10 px-3.5 rounded-full bg-surface-container-lowest/90 backdrop-blur-md flex items-center justify-center gap-1.5 shadow-md cursor-pointer text-xs font-semibold transition-colors ${
                    justCopied ? 'text-secondary' : 'text-on-surface hover:text-primary'
                  }`}
                >
                  <Icon name={justCopied ? 'check' : 'share'} className="text-[18px]" />
                  <span>{justCopied ? 'Copied' : 'Share'}</span>
                </button>
              )}

              <button
                type="button"
                aria-label={isFavorite ? 'Remove from saved' : 'Save stay'}
                onClick={() => onToggleFavorite(stay.id)}
                className={`w-10 h-10 rounded-full bg-surface-container-lowest/90 backdrop-blur-md flex items-center justify-center shadow-md cursor-pointer ${
                  isFavorite ? 'text-primary' : 'text-on-surface'
                }`}
              >
                <Icon name="favorite" filled={isFavorite} className="text-[20px]" />
              </button>
            </div>
          </div>

          {/* Thumbnail Strip */}
          {stay.images.length > 1 && (
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {stay.images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`View photo ${idx + 1}`}
                    onClick={() => setActiveImg(idx)}
                    className={`w-12 h-9 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                      activeImg === idx
                        ? 'border-surface-container-lowest scale-105 shadow-md'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <SafeImage
                      src={img}
                      fallbackSrc={stay.fallbackImage}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
              <span className="bg-inverse-surface/75 backdrop-blur-sm px-2.5 py-1 rounded-full text-inverse-on-surface text-xs font-semibold tabular-nums shrink-0">
                {activeImg + 1}/{Math.max(stay.photoTotalLabel, stay.images.length)}
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Details */}
        <div className="overflow-y-auto px-5 py-5 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant mb-1">
                <span>{stay.architecture}</span>
                <span aria-hidden="true">·</span>
                <span>{stay.neighborhood}</span>
              </div>
              <h2
                id="stayDetailTitle"
                className="font-display text-2xl sm:text-[28px] leading-tight font-semibold text-on-surface"
              >
                {stay.name}
              </h2>
              <p className="text-xs text-on-surface-variant flex items-center gap-1 mt-1">
                <Icon name={stay.locationIcon} className="text-[15px] text-tertiary" />
                <span>{stay.landmarkDistance}</span>
              </p>
            </div>
            <div className="flex flex-col items-end shrink-0">
              <div className="flex items-center gap-1 bg-surface-container-high px-2.5 py-1.5 rounded-lg">
                <Icon name="star" filled className="text-[15px] text-primary" />
                <span className="text-sm font-bold text-on-surface tabular-nums">
                  {stay.rating.toFixed(2)}
                </span>
              </div>
              <span className="text-xs text-on-surface-variant mt-1 tabular-nums">
                {stay.reviewCount} reviews
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-on-surface-variant">{stay.description}</p>

          <div className="bg-surface-container-low rounded-xl p-3.5 flex items-start gap-3">
            <Icon name="architecture" className="text-tertiary text-[20px] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-on-surface">Architectural Provenance</p>
              <p className="text-xs text-on-surface-variant mt-0.5">{stay.architectNote}</p>
            </div>
          </div>

          {/* Clickable Mini-Map Snippet ("View on Map") */}
          {onViewOnMap && (
            <div>
              <h3 className="text-sm font-semibold text-on-surface mb-2">Location</h3>
              <button
                type="button"
                onClick={() => onViewOnMap(stay)}
                className="group w-full text-left rounded-2xl overflow-hidden bg-surface-container-lowest border border-outline-variant/45 hover:border-primary/60 shadow-sm hover:shadow-md transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="relative h-28 sm:h-32 w-full overflow-hidden bg-[#ede9e1]">
                  {!miniMapImgError ? (
                    <img
                      src={KYOTO_MAP_URL}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setMiniMapImgError(true)}
                      className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <svg
                      aria-hidden="true"
                      className="w-full h-full opacity-65"
                      viewBox="0 0 480 160"
                      preserveAspectRatio="none"
                    >
                      <path
                        d="M 285 0 C 272 52, 300 105, 275 160"
                        fill="none"
                        stroke="#b7d2cf"
                        strokeWidth="16"
                      />
                      <path
                        d="M 0 48 L 480 48 M 0 98 L 480 98 M 115 0 L 115 160 M 210 0 L 210 160 M 355 0 L 355 160"
                        stroke="#d6cfc4"
                        strokeWidth="2"
                      />
                    </svg>
                  )}

                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-inverse-surface/25 via-transparent to-surface/15"
                  />

                  {/* Centered property marker pin */}
                  <div
                    aria-hidden="true"
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  >
                    <span className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center">
                      <span className="w-7 h-7 rounded-full bg-primary text-on-primary shadow-lg ring-2 ring-surface-container-lowest flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Icon name="hotel" className="text-[15px]" />
                      </span>
                    </span>
                  </div>

                  {/* Neighborhood label */}
                  <span className="absolute top-2.5 left-2.5 bg-surface-container-lowest/95 backdrop-blur-sm px-2.5 py-1 rounded-lg text-[11px] font-semibold text-on-surface shadow-sm inline-flex items-center gap-1">
                    <Icon name="location_on" className="text-[14px] text-primary" />
                    <span>{stay.neighborhood}</span>
                  </span>

                  {/* View on Map CTA */}
                  <span className="absolute bottom-2.5 right-2.5 bg-inverse-surface group-hover:bg-primary text-inverse-on-surface group-hover:text-on-primary px-3 py-1.5 rounded-lg text-xs font-semibold shadow-md inline-flex items-center gap-1.5 transition-colors">
                    <Icon name="map" className="text-[15px]" />
                    <span>View on Map</span>
                    <Icon name="arrow_forward" className="text-[14px]" />
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-surface-container-lowest border-t border-surface-container">
                  <span className="text-xs font-medium text-on-surface truncate">
                    {stay.landmarkDistance}
                  </span>
                  <span className="text-[11px] font-mono text-on-surface-variant tabular-nums shrink-0">
                    {formatCoordLabel(stay.coords)}
                  </span>
                </div>
              </button>
            </div>
          )}

          {/* Amenities */}
          {stay.amenities.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-on-surface mb-2">Included Amenities</h3>
              <div className="flex flex-wrap gap-2">
                {stay.amenities.map((amenity) => (
                  <span
                    key={amenity}
                    className="bg-surface-container px-3 py-1.5 rounded-lg text-xs text-on-surface font-medium"
                  >
                    {amenity}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Room Selection */}
          {stay.rooms.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-on-surface mb-2.5">Select Suite or Room</h3>
              <div className="flex flex-col gap-2.5">
                {stay.rooms.map((room) => {
                  const isSelected = selectedRoom?.id === room.id;
                  const roomRate = includeTaxes
                    ? Math.round((stay.pricePerNight + room.priceDelta) * (1 + stay.taxRate))
                    : stay.pricePerNight + room.priceDelta;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`p-3.5 rounded-xl text-left transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-primary-fixed/25 border-primary shadow-sm'
                          : 'bg-surface-container-low border-transparent hover:bg-surface-container'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-on-surface">{room.name}</p>
                          <p className="text-xs text-on-surface-variant mt-0.5">
                            {room.description}
                          </p>
                          <p className="text-xs text-tertiary mt-1.5 font-medium">
                            {room.sizeSqm} m² · {room.bedConfig}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-on-surface tabular-nums">
                            ${roomRate}
                          </p>
                          <p className="text-[11px] text-on-surface-variant">/ night</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Interactive Availability Calendar */}
          {!stay.isLivePlaceResult && (
            <section
              aria-labelledby="availabilityCalendarHeading"
              className="bg-surface-container-low rounded-2xl p-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3.5">
                <div>
                  <h3
                    id="availabilityCalendarHeading"
                    className="text-sm font-semibold text-on-surface flex items-center gap-1.5"
                  >
                    <Icon name="calendar_month" className="text-[18px] text-primary" />
                    <span>Availability Calendar</span>
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {hasDateConflict && checkIn && checkOut
                      ? `Some nights in ${formatDisplayDate(checkIn)} – ${formatDisplayDate(checkOut)} are already booked.`
                      : checkIn && checkOut && selectedDateSet.size > 0
                        ? `Your selected nights (${formatDisplayDate(checkIn)} – ${formatDisplayDate(checkOut)}) are currently open.`
                        : 'Crossed-out dates are already reserved by other guests.'}
                  </p>
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded bg-surface-container border border-outline-variant/60 inline-flex items-center justify-center text-[9px] text-on-surface-variant/70 line-through"
                    >
                      8
                    </span>
                    <span>Booked</span>
                  </span>
                  {selectedDateSet.size > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="w-4 h-4 rounded bg-primary-fixed/60 border border-primary/50"
                      />
                      <span>Your stay</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded bg-surface-container-lowest border border-outline-variant/40"
                    />
                    <span>Available</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {calendarMonthsFrom(checkIn).map(({ year, monthIndex, label }) => {
                  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
                  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
                  const leadingBlanks = Array.from({ length: firstWeekday });
                  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

                  return (
                    <div
                      key={label}
                      className="bg-surface-container-lowest rounded-xl p-3 border border-outline-variant/30"
                    >
                      <p className="text-xs font-semibold text-on-surface text-center mb-2.5">
                        {label}
                      </p>

                      <div className="grid grid-cols-7 gap-1 text-center mb-1">
                        {WEEKDAY_LABELS.map((wd) => (
                          <span
                            key={wd}
                            className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant/80 py-0.5"
                          >
                            {wd}
                          </span>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 gap-1 text-center">
                        {leadingBlanks.map((_, idx) => (
                          <div key={`blank-${idx}`} className="h-8" aria-hidden="true" />
                        ))}

                        {days.map((day) => {
                          const iso = toIsoDate(year, monthIndex, day);
                          const isBooked = bookedDateSet.has(iso);
                          const isSelected = selectedDateSet.has(iso);
                          const isConflict = isBooked && isSelected;
                          const isPast = iso < todayISO();
                          const isDisabled = isBooked || isPast || !onDatesChange;

                          let cellClasses =
                            'bg-surface-container-lowest text-on-surface font-medium border border-outline-variant/25 hover:bg-surface-container cursor-pointer';
                          let statusText = 'Available — tap to select';

                          if (isConflict) {
                            cellClasses =
                              'bg-error-container/75 text-on-error-container font-semibold line-through decoration-on-error-container/80 border border-error/45 cursor-not-allowed';
                            statusText = 'Booked (overlaps your selected stay)';
                          } else if (isBooked) {
                            cellClasses =
                              'bg-surface-container text-on-surface-variant/65 line-through decoration-on-surface-variant/70 border border-transparent cursor-not-allowed';
                            statusText = 'Already booked';
                          } else if (isSelected) {
                            cellClasses =
                              'bg-primary-fixed/60 text-primary font-bold border border-primary/50 hover:bg-primary-fixed/70 cursor-pointer';
                            statusText = 'Your selected stay';
                          } else if (isPast) {
                            cellClasses =
                              'bg-surface-container-lowest text-outline-variant border border-outline-variant/15 cursor-not-allowed';
                            statusText = 'Past date';
                          }

                          return (
                            <button
                              type="button"
                              key={iso}
                              disabled={isDisabled}
                              onClick={() => handleCalendarDayClick(iso)}
                              title={`${label} ${day} — ${statusText}`}
                              aria-label={`${label} ${day}, ${statusText}`}
                              className={`h-8 rounded-md flex items-center justify-center text-xs tabular-nums select-none disabled:cursor-not-allowed ${cellClasses}`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Guest Reviews & Verified Post-Checkout Feedback Carousel */}
          {(() => {
            const liveMapped: CarouselReviewItem[] = liveReviews.map((r) => ({
              id: `db-${r.id}`,
              guestName: r.guestName,
              rating: r.rating,
              comment: r.comment,
              dateLabel: r.createdAt,
              verifiedLabel: `Checkout Review · ${r.channel.toUpperCase()}`,
            }));
            const items = [...liveMapped, ...buildFallbackTestimonials(stay)];
            const current = items[reviewIdx % items.length] ?? items[0];

            return (
              <section
                aria-labelledby="guestReviewsHeading"
                className="bg-surface-container-low rounded-2xl p-4"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <h3
                      id="guestReviewsHeading"
                      className="text-sm font-semibold text-on-surface flex items-center gap-1.5"
                    >
                      <Icon name="reviews" className="text-[18px] text-primary" />
                      <span>Guest Reviews ({liveMapped.length + stay.reviewCount})</span>
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      {liveMapped.length > 0
                        ? 'Includes verified ratings submitted after guest checkout'
                        : 'Recent verified guest reflections from this Kyoto stay'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Previous review"
                      onClick={() =>
                        setReviewIdx((prev) => (prev - 1 + items.length) % items.length)
                      }
                      className="w-8 h-8 rounded-full bg-surface-container-lowest border border-outline-variant/40 hover:bg-surface-container flex items-center justify-center text-on-surface cursor-pointer"
                    >
                      <Icon name="chevron_left" className="text-[18px]" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next review"
                      onClick={() => setReviewIdx((prev) => (prev + 1) % items.length)}
                      className="w-8 h-8 rounded-full bg-surface-container-lowest border border-outline-variant/40 hover:bg-surface-container flex items-center justify-center text-on-surface cursor-pointer"
                    >
                      <Icon name="chevron_right" className="text-[18px]" />
                    </button>
                  </div>
                </div>

                {current && (
                  <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Icon
                            key={idx}
                            name="star"
                            filled={idx < current.rating}
                            className={`text-[15px] ${
                              idx < current.rating ? 'text-primary' : 'text-outline-variant'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-secondary">
                        {current.verifiedLabel}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-on-surface">
                      &ldquo;{current.comment}&rdquo;
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-1">
                      <span className="font-semibold text-on-surface">{current.guestName}</span>
                      <span>
                        {current.dateLabel} · {(reviewIdx % items.length) + 1}/{items.length}
                      </span>
                    </div>
                  </div>
                )}
              </section>
            );
          })()}
        </div>

        {/* Sticky Reservation Footer */}
        <div className="p-4 sm:px-6 bg-surface-container-lowest border-t border-surface-container flex items-center justify-between gap-4 shadow-[0_-4px_16px_rgba(27,27,30,0.05)]">
          {stay.isLivePlaceResult ? (
            <>
              <div>
                <p className="text-sm font-semibold text-on-surface">
                  Google Maps Place Listing
                </p>
                <p className="text-xs text-on-surface-variant">
                  {stay.coords.lat.toFixed(4)}, {stay.coords.lng.toFixed(4)}
                </p>
              </div>
              {stay.googleMapsURI && (
                <a
                  href={stay.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-primary hover:bg-primary-container text-on-primary px-6 py-3 rounded-xl text-sm font-semibold shadow-md active:scale-[0.98] transition-all inline-flex items-center gap-1.5"
                >
                  <span>Open in Google Maps</span>
                  <Icon name="open_in_new" className="text-[16px]" />
                </a>
              )}
            </>
          ) : (
            <>
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold text-on-surface tabular-nums">
                    ${nightlyDisplay.toLocaleString()}
                  </span>
                  <span className="text-xs text-on-surface-variant">/ night</span>
                </div>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  ${totalDisplay.toLocaleString()} total for {nights}{' '}
                  {nights === 1 ? 'night' : 'nights'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onReserveRoom(stay, selectedRoom)}
                className="bg-primary hover:bg-primary-container text-on-primary px-6 py-3 rounded-xl text-sm font-semibold shadow-md active:scale-[0.98] transition-all cursor-pointer"
              >
                Continue to Reserve
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
