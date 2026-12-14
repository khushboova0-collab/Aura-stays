import React, { useEffect, useRef, useState } from 'react';
import { BRAND_LOGO_URL } from '../data/stays';
import { ActiveTab, AuthUser, NotificationItem } from '@aura-stays/shared';
import { Icon } from './Icon';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onSelectNotificationStay: (stayId?: string) => void;
  savedCount: number;
  bookingsCount: number;
  authUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
}

const TAB_LABELS: Record<ActiveTab, string> = {
  explore: 'Explore',
  saved: 'Saved',
  bookings: 'Bookings',
  profile: 'Profile',
  admin: 'Admin',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'AU';
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  notifications,
  onMarkAllRead,
  onSelectNotificationStay,
  savedCount,
  bookingsCount,
  authUser,
  onOpenAuth,
  onLogout,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => n.unread).length;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    if (notifOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [notifOpen]);

  const navItems: { id: ActiveTab; label: string }[] = authUser
    ? [
        { id: 'explore', label: 'Explore' },
        { id: 'saved', label: `Saved${savedCount > 0 ? ` (${savedCount})` : ''}` },
        { id: 'bookings', label: `Bookings${bookingsCount > 0 ? ` (${bookingsCount})` : ''}` },
        { id: 'profile', label: 'Profile' },
        ...(authUser.role === 'admin' ? [{ id: 'admin' as ActiveTab, label: 'Admin' }] : []),
      ]
    : [{ id: 'explore', label: 'Explore' }];

  return (
    <header className="fixed top-0 inset-x-0 z-50 pt-safe bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(27,27,30,0.04)]">
      <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Brand Zone */}
        <button
          type="button"
          onClick={() => onSelectTab('explore')}
          className="flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg py-1 pr-2 shrink-0"
        >
          {!logoError ? (
            <img
              alt="Aura Stays Logo"
              src={BRAND_LOGO_URL}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="h-8 w-8 rounded-lg object-contain shrink-0"
            />
          ) : (
            <span className="h-8 w-8 rounded-lg bg-primary text-on-primary flex items-center justify-center font-display font-bold text-base shrink-0">
              A
            </span>
          )}
          <span className="font-display text-[22px] leading-7 font-semibold text-on-surface tracking-tight whitespace-nowrap shrink-0">
            Aura Stays
          </span>
          <span className="text-xs font-semibold text-on-surface-variant ml-1 whitespace-nowrap shrink-0 hidden sm:inline">
            | {TAB_LABELS[activeTab]}
          </span>
        </button>

        {/* Desktop Tab Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-primary font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-primary rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Notifications & Auth / Profile */}
        <div className="flex items-center gap-2 shrink-0 relative" ref={popoverRef}>
          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={notifOpen}
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-container-high transition-colors text-on-surface cursor-pointer"
          >
            <Icon name="notifications" className="text-[21px]" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-primary ring-2 ring-surface" />
            )}
          </button>

          {authUser ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Open profile"
                onClick={() => onSelectTab('profile')}
                className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-surface-container-low hover:bg-surface-container transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center text-[11px] font-bold shrink-0">
                  {getInitials(authUser.name)}
                </span>
                <span className="text-xs font-semibold text-on-surface max-w-[100px] truncate hidden sm:inline">
                  {authUser.name.split(' ')[0]}
                </span>
              </button>

              <button
                type="button"
                aria-label="Sign out"
                onClick={onLogout}
                className="px-3 py-2 rounded-full text-xs font-semibold text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors cursor-pointer whitespace-nowrap"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-3 py-2 rounded-full text-xs font-semibold text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-3.5 py-2 rounded-full text-xs font-semibold bg-primary hover:bg-primary-container text-on-primary shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Register
              </button>
            </div>
          )}

          {/* Notifications Popover */}
          {notifOpen && (
            <div className="absolute right-0 top-14 w-[320px] sm:w-[360px] bg-surface-container-lowest rounded-2xl shadow-[0_16px_40px_rgba(27,27,30,0.14)] border border-outline-variant/40 overflow-hidden z-50">
              <div className="px-4 py-3 flex items-center justify-between border-b border-surface-container-high">
                <span className="font-display text-base font-semibold text-on-surface">
                  Stay Alerts
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-surface-container">
                {notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNotificationStay(item.stayId);
                      setNotifOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-surface-container-low transition-colors cursor-pointer flex gap-3 ${
                      item.unread ? 'bg-primary-fixed/20' : ''
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center shrink-0 text-primary mt-0.5">
                      <Icon name="notifications_active" className="text-[16px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-xs font-semibold text-on-surface truncate">
                          {item.title}
                        </p>
                        <span className="text-[11px] text-outline shrink-0">{item.time}</span>
                      </div>
                      <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                        {item.body}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

function handleOutsideCleanup(fn: (e: MouseEvent) => void) {
  return () => document.removeEventListener('mousedown', fn);
}
