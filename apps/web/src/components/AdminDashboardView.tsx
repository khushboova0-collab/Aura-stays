import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthUser } from '@aura-stays/shared';
import { formatDisplayDate, formatRelativeTime } from '@aura-stays/shared';
import { Icon } from './Icon';

interface AdminStats {
  totalUsers: number;
  googleUsersCount: number;
  localUsersCount: number;
  totalBookings: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  totalRevenue: number;
  totalNightsBooked: number;
}

interface AdminUserRow {
  id: number;
  uid: string;
  email: string;
  name: string;
  authProvider: string;
  role: 'guest' | 'admin';
  bookingsCount: number;
  totalSpent: number;
  createdAt: string;
}

interface AdminBookingRow {
  id: string;
  userId: number;
  confirmationCode: string;
  stayId: string;
  stayName: string;
  stayImage: string;
  neighborhood: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  checkInTime?: string;
  nights: number;
  guests: number;
  totalPaid: number;
  paymentStatus: string;
  paymentLast4: string;
  paymentMethod: string;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  freeCancellation: boolean;
  specialRequest?: string;
  bookedAt: string;
  guestName: string;
  guestEmail: string;
  guestAuthProvider: string;
}

interface AdminNotification {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

interface AdminDashboardViewProps {
  authUser: AuthUser | null;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onShowToast: (message: string) => void;
  onGoExplore: () => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  authUser,
  authFetch,
  onOpenAuth,
  onShowToast,
  onGoExplore,
}) => {
  const [section, setSection] = useState<'bookings' | 'users'>('bookings');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Confirmed' | 'Completed' | 'Cancelled'>(
    'All'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!authUser || authUser.role !== 'admin') return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/admin/overview');
      if (!res.ok) {
        let msg = 'Unable to load admin overview.';
        try {
          const d = await res.json();
          if (typeof d?.message === 'string') msg = d.message;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      const data = await res.json();
      setStats(data.stats);
      setUsers(Array.isArray(data.users) ? data.users : []);
      setBookings(Array.isArray(data.bookings) ? data.bookings : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, [authUser, authFetch]);

  const loadNotifications = useCallback(async () => {
    if (!authUser || authUser.role !== 'admin') return;
    try {
      const res = await authFetch('/api/notifications');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.notifications)) {
        setAdminNotifications(data.notifications);
      }
    } catch {
      // Keep existing state if the request is interrupted
    }
  }, [authUser, authFetch]);

  useEffect(() => {
    void loadOverview();
    void loadNotifications();
  }, [loadOverview, loadNotifications]);

  const handleMarkAllNotificationsRead = async () => {
    setAdminNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await authFetch('/api/notifications/read-all', { method: 'PATCH' });
  };

  const handleBookingStatus = async (
    bookingId: string,
    nextStatus: 'Confirmed' | 'Completed' | 'Cancelled'
  ) => {
    setBusyId(`bk-${bookingId}`);
    try {
      const res = await authFetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        onShowToast('Failed to update booking status');
        return;
      }
      onShowToast(`Booking marked as ${nextStatus}`);
      await loadOverview();
      void loadNotifications();
    } catch {
      onShowToast('Failed to update booking status');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRole = async (targetUser: AdminUserRow) => {
    const nextRole = targetUser.role === 'admin' ? 'guest' : 'admin';
    setBusyId(`usr-${targetUser.id}`);
    try {
      const res = await authFetch(`/api/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      if (!res.ok) {
        let msg = 'Unable to update user role';
        try {
          const d = await res.json();
          if (typeof d?.message === 'string') msg = d.message;
        } catch {
          // ignore
        }
        onShowToast(msg);
        return;
      }
      onShowToast(`${targetUser.name} is now ${nextRole}`);
      await loadOverview();
    } catch {
      onShowToast('Unable to update user role');
    } finally {
      setBusyId(null);
    }
  };

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.confirmationCode.toLowerCase().includes(q) ||
        b.stayName.toLowerCase().includes(q) ||
        b.guestName.toLowerCase().includes(q) ||
        b.guestEmail.toLowerCase().includes(q) ||
        b.roomName.toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.authProvider.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery]);

  if (!authUser || authUser.role !== 'admin') {
    return (
      <section className="max-w-xl mx-auto w-full px-4 sm:px-6 pt-8 pb-12">
        <div className="bg-surface-container-lowest rounded-2xl p-8 text-center shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)]">
          <div className="w-12 h-12 rounded-full bg-surface-container text-primary flex items-center justify-center mx-auto mb-3">
            <Icon name="admin_panel_settings" className="text-[24px]" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-on-surface">
            Admin Access Required
          </h1>
          <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">
            {authUser
              ? `Signed in as ${authUser.email}, which does not have administrator privileges.`
              : 'Sign in with an administrator account (or Google Sign-In) to manage bookings and users.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            {!authUser && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="bg-primary hover:bg-primary-container text-on-primary px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm cursor-pointer"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={onGoExplore}
              className="bg-surface-container hover:bg-surface-container-high text-on-surface px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              Back to Explore
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-5 pb-12 flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-primary">
            Aura Stays Administration
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface tracking-tight mt-0.5">
            Bookings &amp; Guests Dashboard
          </h1>
          <p className="text-xs text-on-surface-variant mt-1">
            Review reservations, payment receipts, and registered member accounts
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="relative">
            <button
              type="button"
              aria-label="Admin notifications"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative w-11 h-11 rounded-xl bg-surface-container-lowest border border-outline-variant/50 hover:bg-surface-container-low flex items-center justify-center text-on-surface cursor-pointer"
            >
              <Icon name="notifications" className="text-[19px]" />
              {adminNotifications.some((n) => !n.read) && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-error" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-[320px] sm:w-[360px] bg-surface-container-lowest rounded-2xl shadow-[0_16px_40px_rgba(27,27,30,0.14)] border border-outline-variant/40 overflow-hidden z-50">
                <div className="px-4 py-3 flex items-center justify-between border-b border-surface-container-high">
                  <span className="font-display text-base font-semibold text-on-surface">
                    Admin Alerts
                  </span>
                  {adminNotifications.some((n) => !n.read) && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllNotificationsRead()}
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-surface-container">
                  {adminNotifications.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-on-surface-variant text-center">
                      No notifications yet.
                    </p>
                  ) : (
                    adminNotifications.map((item) => (
                      <div
                        key={item.id}
                        className={`px-4 py-3 flex gap-3 ${!item.read ? 'bg-primary-fixed/20' : ''}`}
                      >
                        <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center shrink-0 text-primary mt-0.5">
                          <Icon name="notifications_active" className="text-[16px]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-semibold text-on-surface truncate">
                              {item.title}
                            </p>
                            <span className="text-[11px] text-outline shrink-0">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                            {item.body}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/50 hover:bg-surface-container-low text-xs font-semibold text-on-surface shadow-sm cursor-pointer disabled:opacity-60"
          >
            <Icon name="refresh" className={`text-[16px] ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing…' : 'Refresh Data'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="bg-error-container text-on-error-container px-4 py-3 rounded-xl text-xs font-medium"
        >
          {errorMsg}
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-surface-container-lowest rounded-2xl p-4 shadow-[0_6px_20px_-4px_rgba(27,27,30,0.05)] border border-outline-variant/25">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Gross Volume</span>
            <Icon name="payments" className="text-[18px] text-primary" />
          </div>
          <p className="font-display text-2xl font-semibold text-on-surface mt-2 tabular-nums">
            ${(stats?.totalRevenue ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
            Active &amp; completed bookings
          </p>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-4 shadow-[0_6px_20px_-4px_rgba(27,27,30,0.05)] border border-outline-variant/25">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Reservations</span>
            <Icon name="calendar_month" className="text-[18px] text-tertiary" />
          </div>
          <p className="font-display text-2xl font-semibold text-on-surface mt-2 tabular-nums">
            {stats?.totalBookings ?? 0}
          </p>
          <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
            {stats?.confirmedBookings ?? 0} confirmed · {stats?.cancelledBookings ?? 0} cancelled
          </p>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-4 shadow-[0_6px_20px_-4px_rgba(27,27,30,0.05)] border border-outline-variant/25">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Registered Users</span>
            <Icon name="group" className="text-[18px] text-secondary" />
          </div>
          <p className="font-display text-2xl font-semibold text-on-surface mt-2 tabular-nums">
            {stats?.totalUsers ?? 0}
          </p>
          <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
            {stats?.googleUsersCount ?? 0} Google · {stats?.localUsersCount ?? 0} Email
          </p>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl p-4 shadow-[0_6px_20px_-4px_rgba(27,27,30,0.05)] border border-outline-variant/25">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Nights Booked</span>
            <Icon name="nights_stay" className="text-[18px] text-primary" />
          </div>
          <p className="font-display text-2xl font-semibold text-on-surface mt-2 tabular-nums">
            {stats?.totalNightsBooked ?? 0}
          </p>
          <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
            Across Kyoto properties
          </p>
        </div>
      </div>

      {/* Controls Bar: Section Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-surface-container rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSection('bookings')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${
              section === 'bookings'
                ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Bookings ({bookings.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('users')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${
              section === 'users'
                ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Users ({users.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {section === 'bookings' && (
            <div className="flex items-center gap-1 bg-surface-container-low rounded-xl p-1">
              {(['All', 'Confirmed', 'Completed', 'Cancelled'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}

          <div className="relative flex-1 sm:w-72">
            <Icon
              name="search"
              className="text-[16px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                section === 'bookings'
                  ? 'Search code, guest, or property…'
                  : 'Search user name or email…'
              }
              className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-xl pl-9 pr-3.5 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>
      </div>

      {/* Main Content Table / List */}
      {section === 'bookings' ? (
        filteredBookings.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-2xl p-10 text-center border border-outline-variant/30">
            <p className="font-display text-lg font-semibold text-on-surface">
              No matching bookings found
            </p>
            <p className="text-xs text-on-surface-variant mt-1">
              Reservations created through checkout appear here in real time.
            </p>
          </div>
        ) : (
          <div className="bg-surface-container-lowest rounded-2xl shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] border border-outline-variant/30 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-surface-container text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3 px-4">Code &amp; Date</th>
                    <th className="py-3 px-4">Guest</th>
                    <th className="py-3 px-4">Stay &amp; Room</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container text-xs">
                  {filteredBookings.map((b) => {
                    const isBusy = busyId === `bk-${b.id}`;
                    const statusBadge =
                      b.status === 'Cancelled'
                        ? 'bg-error-container text-on-error-container'
                        : b.status === 'Completed'
                          ? 'bg-primary-fixed/50 text-on-primary-fixed-variant'
                          : 'bg-secondary-container text-on-secondary-container';

                    return (
                      <tr key={b.id} className="hover:bg-surface-container-low/50 align-top">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-bold text-on-surface tabular-nums">
                            {b.confirmationCode}
                          </p>
                          <p className="text-[11px] text-on-surface-variant mt-0.5">{b.bookedAt}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-on-surface">{b.guestName}</p>
                          <p className="text-[11px] text-on-surface-variant">{b.guestEmail}</p>
                        </td>
                        <td className="py-3.5 px-4 max-w-[230px]">
                          <p className="font-semibold text-on-surface truncate">{b.stayName}</p>
                          <p className="text-[11px] text-on-surface-variant truncate">
                            {b.roomName}
                          </p>
                          {b.specialRequest && (
                            <p className="text-[11px] text-tertiary mt-1 line-clamp-2">
                              Note: {b.specialRequest}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                          <p className="font-medium text-on-surface">
                            {formatDisplayDate(b.checkIn)} – {formatDisplayDate(b.checkOut)}
                          </p>
                          <p className="text-[11px] text-on-surface-variant mt-0.5">
                            {b.nights} nights · {b.guests} guests
                            {b.checkInTime ? ` · Arrives ${b.checkInTime}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                          <p className="font-bold text-on-surface">
                            ${b.totalPaid.toLocaleString()}
                          </p>
                          <p className="text-[11px] text-on-surface-variant mt-0.5">
                            {b.paymentStatus} ·{' '}
                            {b.paymentMethod === 'Wallet' ? 'Wallet' : `•••• ${b.paymentLast4}`}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${statusBadge}`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {b.status === 'Confirmed' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleBookingStatus(b.id, 'Completed')}
                                className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Complete
                              </button>
                            )}
                            {b.status !== 'Cancelled' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleBookingStatus(b.id, 'Cancelled')}
                                className="px-2.5 py-1.5 rounded-lg bg-error-container/50 hover:bg-error-container text-on-error-container text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleBookingStatus(b.id, 'Confirmed')}
                                className="px-2.5 py-1.5 rounded-lg bg-secondary-container/70 hover:bg-secondary-container text-on-secondary-container text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : filteredUsers.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl p-10 text-center border border-outline-variant/30">
          <p className="font-display text-lg font-semibold text-on-surface">
            No matching users found
          </p>
        </div>
      ) : (
        <div className="bg-surface-container-lowest rounded-2xl shadow-[0_8px_24px_-4px_rgba(27,27,30,0.06)] border border-outline-variant/30 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-surface-container text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Auth Provider</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Bookings</th>
                  <th className="py-3 px-4">Total Spend</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container text-xs">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === authUser.id;
                  const isBusy = busyId === `usr-${u.id}`;
                  return (
                    <tr key={u.id} className="hover:bg-surface-container-low/50">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-on-surface">{u.name}</p>
                        <p className="text-[11px] text-on-surface-variant">{u.email}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface">
                          <Icon
                            name={u.authProvider === 'google' ? 'verified_user' : 'mail'}
                            className="text-[15px] text-tertiary"
                          />
                          {u.authProvider === 'google' ? 'Google OAuth' : 'Email & Password'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide ${
                            u.role === 'admin'
                              ? 'bg-primary-fixed text-on-primary-fixed-variant'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums font-semibold text-on-surface">
                        {u.bookingsCount}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums font-bold text-on-surface">
                        ${u.totalSpent.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-on-surface-variant">
                        {u.createdAt}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <button
                          type="button"
                          disabled={isSelf || isBusy}
                          onClick={() => void handleToggleRole(u)}
                          className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {isSelf
                            ? 'Current Admin'
                            : u.role === 'admin'
                              ? 'Set Guest'
                              : 'Make Admin'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
