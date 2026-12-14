import React, { useState } from 'react';
import { Stay } from '@aura-stays/shared';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';

interface StayCardProps {
  stay: Stay;
  nights: number;
  includeTaxes: boolean;
  isFavorite: boolean;
  onToggleFavorite: (stayId: string) => void;
  onOpenDetail: (stay: Stay) => void;
  onReserve: (stay: Stay) => void;
}

export const StayCard: React.FC<StayCardProps> = ({
  stay,
  nights,
  includeTaxes,
  isFavorite,
  onToggleFavorite,
  onOpenDetail,
  onReserve,
}) => {
  const [imageIndex, setImageIndex] = useState(0);

  const nightlyDisplay = includeTaxes
    ? Math.round(stay.pricePerNight * (1 + stay.taxRate))
    : stay.pricePerNight;

  const originalNightlyDisplay = stay.originalPricePerNight
    ? includeTaxes
      ? Math.round(stay.originalPricePerNight * (1 + stay.taxRate))
      : stay.originalPricePerNight
    : undefined;

  const totalDisplay = nightlyDisplay * nights;

  const handlePrevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageIndex((prev) => (prev === 0 ? stay.images.length - 1 : prev - 1));
  };

  const handleNextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageIndex((prev) => (prev === stay.images.length - 1 ? 0 : prev + 1));
  };

  return (
    <article
      onClick={() => onOpenDetail(stay)}
      className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] hover:shadow-[0_12px_32px_-4px_rgba(27,27,30,0.1)] flex flex-col group transition-all duration-300 cursor-pointer"
    >
      {/* Media Carousel Slot */}
      <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-container">
        <SafeImage
          src={stay.images[imageIndex]}
          fallbackSrc={stay.fallbackImage}
          alt={`${stay.name} — photo ${imageIndex + 1}`}
          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
        />

        {/* Top Media Badges */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 items-center z-10 pointer-events-none">
          {stay.badge && (
            <span
              className={`flex items-center gap-1 bg-surface-container-lowest/90 backdrop-blur-md px-2.5 py-1 rounded-md text-[11px] leading-[14px] font-bold uppercase tracking-[0.08em] shadow-sm ${
                stay.badge.tone === 'primary' ? 'text-primary' : 'text-on-surface'
              }`}
            >
              <Icon
                name={stay.badge.icon}
                filled={stay.badge.tone === 'primary'}
                className={`text-[13px] ${
                  stay.badge.tone === 'primary' ? 'text-primary' : 'text-tertiary'
                }`}
              />
              {stay.badge.label}
            </span>
          )}
          {stay.freeCancellation && stay.badge?.tone === 'primary' && (
            <span className="bg-secondary-container text-on-secondary-container px-2 py-0.5 rounded-md text-[11px] leading-[14px] font-bold tracking-[0.04em] flex items-center gap-1 shadow-sm">
              <Icon name="verified" className="text-[12px]" />
              Free cancel
            </span>
          )}
          {stay.discountPercent && (
            <span className="bg-primary-fixed text-on-primary-fixed-variant px-2 py-0.5 rounded-md text-[11px] leading-[14px] font-bold tracking-[0.04em] flex items-center gap-1 shadow-sm">
              {stay.discountPercent}% Off
            </span>
          )}
        </div>

        {/* Wishlist Button */}
        <button
          type="button"
          aria-label={isFavorite ? `Remove ${stay.name} from saved` : `Save ${stay.name} to favorites`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(stay.id);
          }}
          className={`absolute top-2.5 right-2.5 w-10 h-10 rounded-full bg-surface-container-lowest/85 backdrop-blur-md flex items-center justify-center shadow-sm hover:scale-110 active:scale-95 transition-all z-10 cursor-pointer ${
            isFavorite ? 'text-primary' : 'text-on-surface-variant hover:text-primary'
          }`}
        >
          <Icon name="favorite" filled={isFavorite} className="text-[20px]" />
        </button>

        {/* Carousel Prev/Next Controls */}
        {stay.images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={handlePrevImage}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface-container-lowest/85 backdrop-blur-sm text-on-surface flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shadow-sm hover:bg-surface-container-lowest cursor-pointer z-10"
            >
              <Icon name="chevron_left" className="text-[18px]" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={handleNextImage}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface-container-lowest/85 backdrop-blur-sm text-on-surface flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shadow-sm hover:bg-surface-container-lowest cursor-pointer z-10"
            >
              <Icon name="chevron_right" className="text-[18px]" />
            </button>
          </>
        )}

        {/* Carousel Counter */}
        <div className="absolute bottom-3 right-3 bg-inverse-surface/75 backdrop-blur-sm px-2 py-0.5 rounded-full text-inverse-on-surface text-[11px] leading-[14px] font-bold tracking-widest z-10 tabular-nums">
          {imageIndex + 1}/{Math.max(stay.photoTotalLabel, stay.images.length)}
        </div>
      </div>

      {/* Card Details */}
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-[22px] leading-[28px] font-semibold text-on-surface tracking-tight truncate">
              {stay.name}
            </h2>
            <p className="text-xs leading-[18px] text-on-surface-variant flex items-center gap-1 mt-0.5 truncate">
              <Icon name={stay.locationIcon} className="text-[15px] text-tertiary shrink-0" />
              <span className="truncate">
                {stay.neighborhood} • {stay.landmarkDistance}
              </span>
            </p>
          </div>

          <div className="flex flex-col items-end shrink-0">
            <div className="flex items-center gap-1 bg-surface-container-high px-2 py-1 rounded-lg">
              <Icon name="star" filled className="text-[14px] text-primary" />
              <span className="text-xs font-semibold text-on-surface tabular-nums">
                {stay.rating.toFixed(2)}
              </span>
            </div>
            <span className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
              ({stay.reviewCount})
            </span>
          </div>
        </div>

        {/* Curated Amenities Highlights */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {stay.highlights.map((item) => (
            <span
              key={item.label}
              className="flex items-center gap-1 bg-surface-container px-2 py-1 rounded-md text-xs text-on-surface-variant"
            >
              <Icon name={item.icon} className="text-[14px] text-tertiary" />
              <span>{item.label}</span>
            </span>
          ))}
        </div>

        {/* Scarcity or Cancellation Note */}
        {stay.scarcityNote && (
          <div className="flex items-center gap-1.5 text-primary text-[11px] leading-[14px] font-bold tracking-[0.04em] pt-0.5">
            <Icon name="alarm" className="text-[14px]" />
            <span>{stay.scarcityNote}</span>
          </div>
        )}
        {!stay.scarcityNote && stay.freeCancellationNote && (
          <p className="text-xs text-secondary flex items-center gap-1 pt-0.5 font-medium">
            <Icon name="check_circle" className="text-[15px]" />
            <span>{stay.freeCancellationNote}</span>
          </p>
        )}
        {stay.photoAttribution && (
          <p className="text-[11px] text-outline truncate">
            Photo by{' '}
            {stay.photoAttribution.uri ? (
              <a
                href={stay.photoAttribution.uri}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="underline hover:text-on-surface"
              >
                {stay.photoAttribution.displayName}
              </a>
            ) : (
              stay.photoAttribution.displayName
            )}
          </p>
        )}

        {/* Pricing / Live Place Footer */}
        <div className="pt-2 mt-auto flex items-baseline justify-between gap-3 border-t border-surface-container/80">
          {stay.isLivePlaceResult ? (
            <>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface">Google Maps Place</p>
                <p className="text-xs text-on-surface-variant truncate">
                  {stay.rating > 0
                    ? `Rated ${stay.rating.toFixed(1)} (${stay.reviewCount.toLocaleString()} reviews)`
                    : 'Verified location'}
                </p>
              </div>
              {stay.googleMapsURI ? (
                <a
                  href={stay.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold px-3.5 py-2.5 rounded-lg active:scale-95 transition-all shadow-sm shrink-0 inline-flex items-center gap-1"
                >
                  <span>View on Maps</span>
                  <Icon name="open_in_new" className="text-[14px]" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetail(stay);
                  }}
                  className="bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold px-4 py-2.5 rounded-lg active:scale-95 transition-all shadow-sm shrink-0 cursor-pointer"
                >
                  Details
                </button>
              )}
            </>
          ) : (
            <>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[18px] leading-6 font-bold text-on-surface tabular-nums">
                    ${nightlyDisplay.toLocaleString()}
                  </span>
                  {originalNightlyDisplay && (
                    <span className="text-xs text-outline line-through tabular-nums">
                      ${originalNightlyDisplay.toLocaleString()}
                    </span>
                  )}
                  <span className="text-xs text-on-surface-variant">/ night</span>
                </div>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  ${totalDisplay.toLocaleString()} total for {nights}{' '}
                  {nights === 1 ? 'night' : 'nights'}
                  {includeTaxes ? ' • Incl. taxes & fees' : ' • Excl. taxes'}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReserve(stay);
                }}
                className="bg-primary hover:bg-primary-container text-on-primary text-sm font-semibold px-4 py-2.5 rounded-lg active:scale-95 transition-all shadow-sm shrink-0 cursor-pointer"
              >
                Reserve
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
};
