import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AuthUser } from '@aura-stays/shared';
import { Icon } from './Icon';

interface ProfileViewProps {
  includeTaxes: boolean;
  onToggleIncludeTaxes: (next: boolean) => void;
  savedCount: number;
  bookingsCount: number;
  authUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenAdmin?: () => void;
  onShowToast?: (message: string) => void;
  onLogout: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'AU';
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  includeTaxes,
  onToggleIncludeTaxes,
  savedCount,
  bookingsCount,
  authUser,
  onOpenAuth,
  onOpenAdmin,
  onShowToast,
  onLogout,
}) => {
  const { updateProfile } = useAuth();
  const [conciergeDigest, setConciergeDigest] = useState(true);
  const [preferredCurrency, setPreferredCurrency] = useState<'USD' | 'JPY'>('USD');
  const [phoneInput, setPhoneInput] = useState(authUser?.phone ?? '');
  const [savingPhone, setSavingPhone] = useState(false);

  useEffect(() => {
    setPhoneInput(authUser?.phone ?? '');
  }, [authUser?.phone]);

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPhone(true);
    try {
      await updateProfile({ phone: phoneInput.trim() || null });
      onShowToast?.('Contact phone saved for SMS & WhatsApp feedback');
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'Unable to save phone number');
    } finally {
      setSavingPhone(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-5 pb-10 flex flex-col gap-5">
      {/* Traveler Header Card */}
      {authUser ? (
        <div className="bg-surface-container-lowest rounded-2xl p-5 sm:p-6 shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-full bg-primary text-on-primary flex items-center justify-center text-lg font-bold shrink-0 shadow-sm">
              {getInitials(authUser.name)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-semibold text-on-surface truncate">
                  {authUser.name}
                </h1>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-primary-fixed text-on-primary-fixed-variant">
                  {authUser.authProvider === 'google' ? 'Google Member' : 'Aura Select'}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5 truncate">{authUser.email}</p>
              <div className="flex items-center gap-4 mt-2.5 text-xs text-on-surface-variant tabular-nums">
                <span>
                  <strong className="text-on-surface">{savedCount}</strong> saved stays
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-on-surface">{bookingsCount}</strong> active{' '}
                  {bookingsCount === 1 ? 'booking' : 'bookings'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-container hover:bg-error-container hover:text-on-error-container text-on-surface text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            <Icon name="logout" className="text-[16px]" />
            <span>Sign out</span>
          </button>
        </div>
      ) : (
        <div className="bg-surface-container-lowest rounded-2xl p-5 sm:p-6 shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-on-surface">
              Sign in to Aura Stays
            </h1>
            <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
              Save favorite Kyoto stays, confirm reservations, and manage your itineraries.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer transition-colors"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold shadow-sm cursor-pointer transition-colors"
            >
              Create Account
            </button>
          </div>
        </div>
      )}

      {authUser?.role === 'admin' && onOpenAdmin && (
        <div className="bg-primary-fixed/30 border border-primary/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Icon name="admin_panel_settings" className="text-[20px]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-on-surface">
                Admin Bookings &amp; User Directory
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Inspect all guest reservations, payment statuses, and registered accounts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold shadow-sm cursor-pointer transition-colors shrink-0"
          >
            Open Admin Dashboard
          </button>
        </div>
      )}

      {authUser && (
        <form
          onSubmit={(e) => void handleSavePhone(e)}
          className="bg-surface-container-lowest rounded-2xl p-5 shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] flex flex-col sm:flex-row sm:items-end justify-between gap-3"
        >
          <label className="flex-1 flex flex-col gap-1">
            <span className="text-xs font-semibold text-on-surface">
              Registered Phone / WhatsApp Number
            </span>
            <input
              type="tel"
              placeholder="+81 90-1234-5678"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <span className="text-[11px] text-on-surface-variant">
              Used for SMS and WhatsApp rating &amp; feedback invites after checkout.
            </span>
          </label>
          <button
            type="submit"
            disabled={savingPhone}
            className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold shadow-sm cursor-pointer transition-colors disabled:opacity-60 shrink-0"
          >
            {savingPhone ? 'Saving…' : 'Save Phone'}
          </button>
        </form>
      )}

      {/* Stay Preferences */}
      <div className="bg-surface-container-lowest rounded-2xl shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] overflow-hidden divide-y divide-surface-container">
        <div className="px-5 py-3.5 bg-surface-container-low">
          <h2 className="text-sm font-semibold text-on-surface">Display &amp; Travel Preferences</h2>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Icon name="receipt_long" className="text-tertiary text-[20px]" />
            <div>
              <p className="text-sm font-medium text-on-surface">
                Always display total price with taxes &amp; fees
              </p>
              <p className="text-xs text-on-surface-variant">
                Includes 12% Kyoto accommodation tax &amp; service charge
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={includeTaxes}
              onChange={(e) => onToggleIncludeTaxes(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-surface-container-highest rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
          </label>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Icon name="notifications_active" className="text-tertiary text-[20px]" />
            <div>
              <p className="text-sm font-medium text-on-surface">
                Seasonal rate &amp; availability alerts
              </p>
              <p className="text-xs text-on-surface-variant">
                Notify when saved Kyoto ryokans drop in price
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={conciergeDigest}
              onChange={(e) => setConciergeDigest(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-surface-container-highest rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
          </label>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Icon name="payments" className="text-tertiary text-[20px]" />
            <div>
              <p className="text-sm font-medium text-on-surface">Preferred Currency</p>
              <p className="text-xs text-on-surface-variant">Used for rate comparisons</p>
            </div>
          </div>
          <div className="flex items-center gap-1 p-1 bg-surface-container rounded-lg">
            {(['USD', 'JPY'] as const).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setPreferredCurrency(curr)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  preferredCurrency === curr
                    ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {curr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Membership Perks */}
      <div className="bg-surface-container-lowest rounded-2xl p-5 shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)]">
        <h2 className="font-display text-lg font-semibold text-on-surface mb-3">
          Aura Select Concierge Benefits
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              icon: 'bakery_dining',
              title: 'Complimentary Kaiseki',
              desc: 'Morning tea & seasonal breakfast at select ryokans',
            },
            {
              icon: 'schedule',
              title: 'Priority Late Checkout',
              desc: 'Guaranteed 1:00 PM departure subject to villa pace',
            },
            {
              icon: 'hot_tub',
              title: 'Private Onsen Booking',
              desc: 'Reserved twilight bathing slots upon arrival',
            },
          ].map((perk) => (
            <div key={perk.title} className="bg-surface-container-low rounded-xl p-3.5">
              <Icon name={perk.icon} className="text-primary text-[20px]" />
              <p className="text-xs font-semibold text-on-surface mt-2">{perk.title}</p>
              <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">{perk.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
