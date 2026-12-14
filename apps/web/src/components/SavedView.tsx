import React from 'react';
import { Stay } from '@aura-stays/shared';
import { Icon } from './Icon';
import { StayCard } from './StayCard';

interface SavedViewProps {
  savedStays: Stay[];
  nights: number;
  includeTaxes: boolean;
  onToggleFavorite: (stayId: string) => void;
  onOpenDetail: (stay: Stay) => void;
  onReserve: (stay: Stay) => void;
  onGoExplore: () => void;
}

export const SavedView: React.FC<SavedViewProps> = ({
  savedStays,
  nights,
  includeTaxes,
  onToggleFavorite,
  onOpenDetail,
  onReserve,
  onGoExplore,
}) => {
  return (
    <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-5 pb-10">
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface tracking-tight">
          Saved Sanctuaries
        </h1>
        <p className="text-sm text-on-surface-variant mt-1">
          {savedStays.length === 0
            ? 'Shortlist your favorite Kyoto ryokans and boutique stays here.'
            : `${savedStays.length} curated ${savedStays.length === 1 ? 'stay' : 'stays'} saved for your trip`}
        </p>
      </div>

      {savedStays.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl p-8 sm:p-12 text-center shadow-[0_8px_24px_-4px_rgba(27,27,30,0.05)] max-w-lg mx-auto my-8">
          <div className="w-12 h-12 rounded-full bg-primary-fixed/60 text-primary flex items-center justify-center mx-auto mb-3">
            <Icon name="favorite" className="text-[24px]" />
          </div>
          <h2 className="font-display text-xl font-semibold text-on-surface">
            No saved stays yet
          </h2>
          <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
            Tap the heart icon on any stay while exploring Kyoto to keep track of your favorite
            retreats and compare nightly rates.
          </p>
          <button
            type="button"
            onClick={onGoExplore}
            className="mt-5 bg-primary hover:bg-primary-container text-on-primary px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm cursor-pointer transition-colors"
          >
            Explore Kyoto Stays
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedStays.map((stay) => (
            <StayCard
              key={stay.id}
              stay={stay}
              nights={nights}
              includeTaxes={includeTaxes}
              isFavorite={true}
              onToggleFavorite={onToggleFavorite}
              onOpenDetail={onOpenDetail}
              onReserve={onReserve}
            />
          ))}
        </div>
      )}
    </section>
  );
};
