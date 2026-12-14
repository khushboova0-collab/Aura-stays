import React, { useState } from 'react';
import { addDaysISO, diffDaysISO, todayISO } from '@aura-stays/shared';
import { Icon } from './Icon';

interface DateRangeCalendarProps {
  checkIn: string;
  checkOut: string;
  minDate?: string;
  onChange: (next: { checkIn: string; checkOut: string; nights: number }) => void;
}

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function startOfMonth(iso: string): Date {
  const d = new Date(`${iso}T00:00:00`);
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export const DateRangeCalendar: React.FC<DateRangeCalendarProps> = ({
  checkIn,
  checkOut,
  minDate,
  onChange,
}) => {
  const floor = minDate ?? todayISO();
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(checkIn || floor));

  const monthLabel = viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const firstWeekday = viewMonth.getDay();
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();

  const cells: (string | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => {
      const y = viewMonth.getFullYear();
      const m = String(viewMonth.getMonth() + 1).padStart(2, '0');
      const d = String(i + 1).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }),
  ];

  const handleDayClick = (iso: string) => {
    if (iso < floor) return;
    const startingNewRange = !checkIn || iso <= checkIn;
    if (startingNewRange) {
      onChange({ checkIn: iso, checkOut: addDaysISO(iso, 1), nights: 1 });
    } else {
      onChange({ checkIn, checkOut: iso, nights: diffDaysISO(checkIn, iso) });
    }
  };

  return (
    <div className="bg-surface-container-low rounded-xl p-3">
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
          className="w-8 h-8 rounded-full hover:bg-surface-container flex items-center justify-center cursor-pointer"
        >
          <Icon name="chevron_left" className="text-[18px]" />
        </button>
        <span className="text-sm font-semibold text-on-surface">{monthLabel}</span>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
          className="w-8 h-8 rounded-full hover:bg-surface-container flex items-center justify-center cursor-pointer"
        >
          <Icon name="chevron_right" className="text-[18px]" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-on-surface-variant mb-1">
        {WEEKDAY_LABELS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((iso, idx) => {
          if (!iso) return <span key={idx} />;
          const disabled = iso < floor;
          const inRange = checkIn && checkOut ? iso >= checkIn && iso <= checkOut : false;
          const isEdge = iso === checkIn || iso === checkOut;
          return (
            <button
              key={iso}
              type="button"
              disabled={disabled}
              onClick={() => handleDayClick(iso)}
              aria-pressed={isEdge}
              className={`aspect-square rounded-lg text-xs font-medium flex items-center justify-center cursor-pointer tabular-nums ${
                disabled
                  ? 'text-outline-variant cursor-not-allowed'
                  : isEdge
                    ? 'bg-primary text-on-primary'
                    : inRange
                      ? 'bg-primary-fixed/40 text-on-surface'
                      : 'hover:bg-surface-container text-on-surface'
              }`}
            >
              {Number(iso.slice(-2))}
            </button>
          );
        })}
      </div>
    </div>
  );
};
