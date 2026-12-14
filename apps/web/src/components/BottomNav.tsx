import React from 'react';
import { ActiveTab, AuthUser } from '@aura-stays/shared';
import { Icon } from './Icon';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  savedCount: number;
  bookingsCount: number;
  authUser: AuthUser | null;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  savedCount,
  bookingsCount,
  authUser,
}) => {
  const items: { id: ActiveTab; label: string; icon: string; badge?: number }[] = authUser
    ? [
        { id: 'explore', label: 'Explore', icon: 'search' },
        { id: 'saved', label: 'Saved', icon: 'favorite', badge: savedCount },
        { id: 'bookings', label: 'Bookings', icon: 'calendar_month', badge: bookingsCount },
        { id: 'profile', label: 'Profile', icon: 'person' },
      ]
    : [{ id: 'explore', label: 'Explore', icon: 'search' }];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-surface/90 backdrop-blur-xl shadow-[0_-4px_24px_rgba(27,27,30,0.06)] border-t border-surface-container-high/70"
    >
      <div className="flex justify-around items-center h-18 px-3">
        {items.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[48px] rounded-lg transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'text-primary font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <div className="relative">
                <Icon name={item.icon} filled={isActive} className="text-[23px]" />
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-4 tracking-[0.02em] font-semibold whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
