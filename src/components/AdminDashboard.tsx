import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bell,
  Calendar,
  Clock,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  MessageCircle,
  Settings,
  Star,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminStats,
  AppUserProfile,
  BlockedDate,
  BookingRecord,
  BusinessSettings,
  ContactMessageRecord,
  GalleryImage,
  NotificationLogRecord,
  ServiceItem,
  StaffMember,
  TestimonialItem,
  WorkingHour,
} from '../types.ts';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import {
  buildWhatsAppHref,
  formatDateLong,
  formatInr,
  formatTime12h,
} from '../lib/format.ts';
import {
  GalleryAdminPanel,
  MessagesAdminPanel,
  NotificationsAdminPanel,
  ScheduleAdminPanel,
  ServicesAdminPanel,
  SettingsAdminPanel,
  StaffAdminPanel,
  TestimonialsAdminPanel,
} from './admin/AdminSubPanels.tsx';

type AdminTab =
  | 'overview'
  | 'appointments'
  | 'customers'
  | 'services'
  | 'staff'
  | 'schedule'
  | 'gallery'
  | 'testimonials'
  | 'messages'
  | 'settings'
  | 'notifications';

interface AdminDashboardProps {
  onClinicDataChanged: () => void;
  clinicSettings: BusinessSettings;
}

const NAV_TABS: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'services', label: 'Services', icon: Stethoscope },
  { id: 'staff', label: 'Clinicians', icon: Users },
  { id: 'schedule', label: 'Hours & Holidays', icon: Clock },
  { id: 'gallery', label: 'Gallery', icon: ImageIcon },
  { id: 'testimonials', label: 'Reviews', icon: Star },
  { id: 'messages', label: 'Inquiries', icon: Mail },
  { id: 'settings', label: 'Clinic Profile', icon: Settings },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

export default function AdminDashboard({ onClinicDataChanged, clinicSettings }: AdminDashboardProps) {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [toast, setToast] = useState<{ msg: string; isErr?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  // Admin datasets
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [bookingsList, setBookingsList] = useState<BookingRecord[]>([]);
  const [customers, setCustomers] = useState<
    { email: string; name: string; phone: string; totalVisits: number; completedVisits: number; lastDate: string }[]
  >([]);
  const [servicesList, setServicesList] = useState<ServiceItem[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [workingHours, setWorkingHours] = useState<WorkingHour[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [messages, setMessages] = useState<ContactMessageRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationLogRecord[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(clinicSettings);

  // Filters & reschedule modal
  const [statusFilter, setStatusFilter] = useState('all');
  const [todayOnly, setTodayOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('10:30');

  const notify = useCallback((msg: string, isErr = false) => {
    setToast({ msg, isErr });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFbUser(u);
      setAuthError('');
      if (!u) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const res = await authFetch('/api/auth/me');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not verify account.');
        setProfile(data.user);
      } catch (err) {
        setProfile(null);
        setAuthError(err instanceof Error ? err.message : 'Authentication check failed.');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const isAdmin = profile && (profile.role === 'admin' || profile.role === 'staff');

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const bookingParams = new URLSearchParams();
      if (statusFilter !== 'all') bookingParams.set('status', statusFilter);
      if (todayOnly) bookingParams.set('today', 'true');
      if (searchQuery.trim()) bookingParams.set('search', searchQuery.trim());

      const [
        statsRes,
        bookingsRes,
        custRes,
        svcRes,
        staffRes,
        clinicRes,
        blockedRes,
        galRes,
        testRes,
        msgRes,
        notifRes,
      ] = await Promise.all([
        authFetch('/api/admin/stats'),
        authFetch(`/api/admin/bookings?${bookingParams.toString()}`),
        authFetch('/api/admin/customers'),
        authFetch('/api/admin/services'),
        authFetch('/api/admin/staff'),
        fetch('/api/clinic'),
        authFetch('/api/admin/blocked-dates'),
        authFetch('/api/admin/gallery'),
        authFetch('/api/admin/testimonials'),
        authFetch('/api/admin/messages'),
        authFetch('/api/admin/notifications'),
      ]);

      const [
        statsD,
        bookingsD,
        custD,
        svcD,
        staffD,
        clinicD,
        blockedD,
        galD,
        testD,
        msgD,
        notifD,
      ] = await Promise.all([
        statsRes.json(),
        bookingsRes.json(),
        custRes.json(),
        svcRes.json(),
        staffRes.json(),
        clinicRes.json(),
        blockedRes.json(),
        galRes.json(),
        testRes.json(),
        msgRes.json(),
        notifRes.json(),
      ]);

      if (statsRes.ok) setStats(statsD);
      if (bookingsRes.ok) setBookingsList(bookingsD.bookings || []);
      if (custRes.ok) setCustomers(custD.customers || []);
      if (svcRes.ok) setServicesList(svcD.services || []);
      if (staffRes.ok) setStaffList(staffD.staff || []);
      if (clinicRes.ok) {
        if (clinicD.settings) setSettings(clinicD.settings);
        if (clinicD.workingHours) setWorkingHours(clinicD.workingHours);
      }
      if (blockedRes.ok) setBlockedDates(blockedD.blockedDates || []);
      if (galRes.ok) setGallery(galD.gallery || []);
      if (testRes.ok) setTestimonials(testD.testimonials || []);
      if (msgRes.ok) setMessages(msgD.messages || []);
      if (notifRes.ok) setNotifications(notifD.logs || []);
    } catch {
      notify('Some dashboard data could not be loaded.', true);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, statusFilter, todayOnly, searchQuery, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const refreshAllAndPublic = () => {
    loadAll();
    onClinicDataChanged();
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const updateBooking = async (id: number, patch: Record<string, unknown>, label: string) => {
    try {
      const res = await authFetch(`/api/admin/bookings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      notify(label);
      loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', true);
    }
  };

  const sendReminder = async (id: number) => {
    try {
      const res = await authFetch(`/api/admin/bookings/${id}/remind`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reminder failed.');
      const eStatus = data.notifications?.email?.status;
      const wStatus = data.notifications?.whatsapp?.status;
      notify(`Reminder attempted — Email: ${eStatus}, WhatsApp: ${wStatus}`);
      loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reminder failed.', true);
    }
  };

  // Sign-in gate
  if (!authReady) {
    return (
      <div className="py-28 flex items-center justify-center gap-2 text-sm text-[#58605C]">
        <Loader2 className="w-4 h-4 animate-spin" />
        Checking session...
      </div>
    );
  }

  if (!fbUser || !isAdmin) {
    return (
      <div className="view-enter max-w-md mx-auto px-5 py-24 text-center space-y-6">
        <div className="bg-white border border-[#E5E0D6] p-8 space-y-5">
          <p className="text-xs font-medium tracking-wider text-[#767E79]">Protected Access</p>
          <h1 className="font-display text-3xl text-[#1C2120]">Clinic Admin Portal</h1>
          <p className="text-sm text-[#58605C] leading-relaxed">
            Sign in with your authorized clinic administrator Google account to manage appointments, services, hours, and clinic photographs.
          </p>

          {authError && (
            <div className="p-3 text-xs text-red-900 bg-red-50 border border-red-200 text-left">
              {authError}
            </div>
          )}

          {fbUser && !isAdmin && (
            <div className="p-3 text-xs text-amber-950 bg-amber-50 border border-amber-200 text-left space-y-2">
              <p>
                Signed in as <strong>{fbUser.email}</strong>, which does not have administrator privileges.
              </p>
              <button
                type="button"
                onClick={() => logOut()}
                className="underline font-medium cursor-pointer"
              >
                Sign out and try another account
              </button>
            </div>
          )}

          {!fbUser && (
            <button
              type="button"
              disabled={signingIn}
              onClick={handleSignIn}
              className="w-full py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-50 cursor-pointer"
            >
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#FAF9F6] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E5E0D6] flex flex-col justify-between">
        <div>
          <div className="p-5 border-b border-[#E5E0D6]">
            <p className="text-xs text-[#767E79]">Administrator</p>
            <p className="text-sm font-medium text-[#1C2120] truncate mt-0.5">{profile.name}</p>
            <p className="text-xs text-[#58605C] truncate">{profile.email}</p>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {NAV_TABS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-2.5 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1F4A42] text-white'
                      : 'text-[#58605C] hover:bg-[#FAF9F6] hover:text-[#1C2120]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                  {id === 'messages' && stats && stats.unreadMessages > 0 && (
                    <span className="ml-auto font-mono text-[11px] opacity-80">
                      {stats.unreadMessages}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E5E0D6] hidden lg:block">
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#58605C] hover:text-[#1C2120] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 md:p-8 lg:p-10 space-y-6 max-w-[1200px] overflow-x-hidden">
        {toast && (
          <div
            className={`p-3.5 text-xs border flex items-center justify-between ${
              toast.isErr
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-[#1F4A42]/5 border-[#1F4A42]/25 text-[#1F4A42]'
            }`}
          >
            <span>{toast.msg}</span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading && !stats && (
          <div className="py-12 flex items-center gap-2 text-sm text-[#58605C]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading clinic dashboard...
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && stats && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl md:text-4xl text-[#1C2120]">Clinic Overview</h1>
                <p className="text-xs text-[#767E79] mt-1">Live appointment metrics from PostgreSQL.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTodayOnly(true);
                  setStatusFilter('all');
                  setTab('appointments');
                }}
                className="px-4 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer"
              >
                View Today&apos;s Schedule ({stats.today})
              </button>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
              {[
                ['Total', stats.total],
                ['Today', stats.today],
                ['Pending', stats.pending],
                ['Confirmed', stats.confirmed],
                ['Completed', stats.completed],
                ['Cancelled', stats.cancelled],
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-white border border-[#E5E0D6] p-4">
                  <p className="text-xs text-[#767E79]">{label}</p>
                  <p className="font-display text-3xl text-[#1C2120] tabular-nums mt-1">{val}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 bg-white border border-[#E5E0D6] p-6 space-y-4">
                <p className="text-xs font-medium text-[#767E79]">Appointments by Status</p>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.statusBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D6" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#58605C' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#58605C' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#1F4A42" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border border-[#E5E0D6] p-6 space-y-4">
                <p className="text-xs font-medium text-[#767E79]">7-Day Booking Window</p>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.recentDays}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D6" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#58605C' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#58605C' }} />
                      <Tooltip />
                      <Bar dataKey="bookings" fill="#9E7B4F" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-white border border-[#E5E0D6] p-5">
                <p className="text-[#767E79]">Recorded Completed Revenue</p>
                <p className="font-display text-3xl text-[#1C2120] tabular-nums mt-1">
                  {stats.recordedRevenueInr > 0 ? formatInr(stats.recordedRevenueInr) : '₹0 (consultation-priced items excluded)'}
                </p>
              </div>
              <div className="bg-white border border-[#E5E0D6] p-5 space-y-1.5">
                <p className="font-medium text-[#1C2120]">Notification Providers</p>
                <p className="text-[#58605C]">
                  Email API: {stats.providerStatus.emailConfigured ? 'Configured' : 'Not configured'} · WhatsApp API:{' '}
                  {stats.providerStatus.whatsappConfigured ? 'Configured' : 'Not configured'} · Supabase:{' '}
                  {stats.providerStatus.supabaseConfigured ? 'Configured' : 'Not configured'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* APPOINTMENTS */}
        {tab === 'appointments' && (
          <div className="space-y-6">
            <h2 className="font-display text-3xl text-[#1C2120]">Appointments</h2>

            <div className="bg-white border border-[#E5E0D6] p-4 flex flex-wrap items-center gap-3">
              <input
                type="search"
                placeholder="Search booking ID, name, phone, email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 min-w-[220px] px-3 py-2 text-xs bg-[#FAF9F6] border border-[#D4CEC2] outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-[#FAF9F6] border border-[#D4CEC2] outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="rejected">Rejected</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#1C2120] cursor-pointer px-2">
                <input
                  type="checkbox"
                  checked={todayOnly}
                  onChange={(e) => setTodayOnly(e.target.checked)}
                />
                Today only
              </label>
            </div>

            <div className="bg-white border border-[#E5E0D6] overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#E5E0D6] bg-[#FAF9F6] text-[#767E79]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Booking ID</th>
                    <th className="py-3 px-4 font-medium">Patient</th>
                    <th className="py-3 px-4 font-medium">Service</th>
                    <th className="py-3 px-4 font-medium">Date &amp; Time</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D6]">
                  {bookingsList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-[#767E79]">
                        No appointments match the current filter.
                      </td>
                    </tr>
                  ) : (
                    bookingsList.map((b) => (
                      <tr key={b.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4 font-mono tabular-nums text-[#1F4A42] whitespace-nowrap">
                          {b.bookingCode}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#1C2120]">{b.customerName}</p>
                          <p className="text-[#767E79]">{b.customerPhone}</p>
                        </td>
                        <td className="py-3 px-4 text-[#1C2120]">{b.serviceName}</td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          <p className="text-[#1C2120]">{formatDateLong(b.appointmentDate)}</p>
                          <p className="text-[#767E79]">{formatTime12h(b.startTime)} – {formatTime12h(b.endTime)}</p>
                        </td>
                        <td className="py-3 px-4 capitalize font-medium text-[#1C2120]">{b.status}</td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {b.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => updateBooking(b.id, { status: 'confirmed' }, 'Appointment confirmed.')}
                                className="text-[#1F4A42] font-medium hover:underline cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => updateBooking(b.id, { status: 'rejected' }, 'Appointment rejected.')}
                                className="text-red-800 hover:underline cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {b.status === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => updateBooking(b.id, { status: 'completed' }, 'Marked completed.')}
                              className="text-[#1F4A42] font-medium hover:underline cursor-pointer"
                            >
                              Complete
                            </button>
                          )}
                          {(b.status === 'pending' || b.status === 'confirmed') && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRescheduleTarget(b);
                                  setRescheduleDate(b.appointmentDate);
                                  setRescheduleTime(b.startTime);
                                }}
                                className="text-[#58605C] hover:underline cursor-pointer"
                              >
                                Reschedule
                              </button>
                              <button
                                type="button"
                                onClick={() => sendReminder(b.id)}
                                className="text-[#58605C] hover:underline cursor-pointer"
                              >
                                Remind
                              </button>
                              <button
                                type="button"
                                onClick={() => updateBooking(b.id, { status: 'cancelled' }, 'Appointment cancelled.')}
                                className="text-red-800 hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          <a
                            href={buildWhatsAppHref(
                              b.customerPhone,
                              `Hello ${b.customerName}, regarding your appointment ${b.bookingCode} at ${settings.name} on ${b.appointmentDate} at ${formatTime12h(b.startTime)}.`,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center text-[#1F4A42] align-middle"
                            title="Message patient on WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CUSTOMERS */}
        {tab === 'customers' && (
          <div className="space-y-6">
            <h2 className="font-display text-3xl text-[#1C2120]">Patients Directory</h2>
            <div className="bg-white border border-[#E5E0D6] overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#E5E0D6] bg-[#FAF9F6] text-[#767E79]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Name</th>
                    <th className="py-3 px-4 font-medium">Phone</th>
                    <th className="py-3 px-4 font-medium">Email</th>
                    <th className="py-3 px-4 font-medium text-right">Bookings</th>
                    <th className="py-3 px-4 font-medium text-right">Completed</th>
                    <th className="py-3 px-4 font-medium text-right">Latest Visit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D6]">
                  {customers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-[#767E79]">
                        Patients will appear here automatically after the first booking.
                      </td>
                    </tr>
                  ) : (
                    customers.map((c) => (
                      <tr key={c.email}>
                        <td className="py-3 px-4 font-medium text-[#1C2120]">{c.name}</td>
                        <td className="py-3 px-4 tabular-nums text-[#58605C]">{c.phone}</td>
                        <td className="py-3 px-4 text-[#58605C]">{c.email}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{c.totalVisits}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{c.completedVisits}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-[#58605C]">{c.lastDate}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'services' && (
          <ServicesAdminPanel services={servicesList} onRefresh={refreshAllAndPublic} notify={notify} />
        )}
        {tab === 'staff' && (
          <StaffAdminPanel staff={staffList} onRefresh={refreshAllAndPublic} notify={notify} />
        )}
        {tab === 'schedule' && (
          <ScheduleAdminPanel workingHours={workingHours} blockedDates={blockedDates} onRefresh={refreshAllAndPublic} notify={notify} />
        )}
        {tab === 'gallery' && (
          <GalleryAdminPanel images={gallery} onRefresh={refreshAllAndPublic} notify={notify} />
        )}
        {tab === 'testimonials' && (
          <TestimonialsAdminPanel items={testimonials} onRefresh={refreshAllAndPublic} notify={notify} />
        )}
        {tab === 'messages' && (
          <MessagesAdminPanel messages={messages} onRefresh={loadAll} notify={notify} />
        )}
        {tab === 'settings' && (
          <SettingsAdminPanel settings={settings} onRefresh={refreshAllAndPublic} notify={notify} />
        )}
        {tab === 'notifications' && (
          <NotificationsAdminPanel
            logs={notifications}
            providerStatus={
              stats?.providerStatus || {
                emailConfigured: false,
                whatsappConfigured: false,
                supabaseConfigured: false,
                supabaseKeyMode: 'none',
                supabaseProjectHost: null,
              }
            }
            notify={notify}
          />
        )}
      </main>

      {/* Admin Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E5E0D6] p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-medium text-sm text-[#1C2120]">
                Reschedule {rescheduleTarget.bookingCode}
              </p>
              <button type="button" onClick={() => setRescheduleTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#767E79] mb-1">New Date</label>
                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D4CEC2] bg-[#FAF9F6]"
                />
              </div>
              <div>
                <label className="block text-[#767E79] mb-1">New Start Time (IST)</label>
                <input
                  type="time"
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D4CEC2] bg-[#FAF9F6]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRescheduleTarget(null)} className="px-4 py-2 text-xs border border-[#E5E0D6] cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateBooking(
                    rescheduleTarget.id,
                    { appointmentDate: rescheduleDate, startTime: rescheduleTime },
                    'Appointment rescheduled.',
                  );
                  setRescheduleTarget(null);
                }}
                className="px-4 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer"
              >
                Save New Time
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
