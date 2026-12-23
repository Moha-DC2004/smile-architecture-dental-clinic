import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, CheckCircle2, Loader2, Search } from 'lucide-react';
import type { BookingRecord, BusinessSettings, TimeSlot } from '../types.ts';
import { formatDateLong, formatTime12h, getTodayClinicDate } from '../lib/format.ts';

interface ManageBookingPageProps {
  settings: BusinessSettings;
}

export default function ManageBookingPage({ settings }: ManageBookingPageProps) {
  const [bookingCode, setBookingCode] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [canModify, setCanModify] = useState(false);
  const [noticeHours, setNoticeHours] = useState(settings.cancellationNoticeHours);

  const [mode, setMode] = useState<'view' | 'cancel' | 'reschedule'>('view');
  const [cancelReason, setCancelReason] = useState('');
  const [newDate, setNewDate] = useState(getTodayClinicDate());
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsReason, setSlotsReason] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setLoading(true);
    setMode('view');
    try {
      const res = await fetch('/api/bookings/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingCode, contact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBooking(null);
        setError(data.error || 'Booking not found.');
        return;
      }
      setBooking(data.booking);
      setCanModify(Boolean(data.policy?.canModify));
      setNoticeHours(data.policy?.cancellationNoticeHours ?? settings.cancellationNoticeHours);
    } catch {
      setError('Unable to look up booking. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mode !== 'reschedule' || !booking || !newDate) return;
    let cancelled = false;
    setSlotsLoading(true);
    setSlotsReason(null);
    setSelectedSlot('');

    const params = new URLSearchParams({
      date: newDate,
      serviceId: String(booking.serviceId),
      staffId: booking.staffId ? String(booking.staffId) : 'any',
    });

    fetch(`/api/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setSlots(data.slots || []);
        setSlotsReason(data.reason || null);
      })
      .catch(() => {
        if (!cancelled) setSlotsReason('Could not load available slots.');
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, booking, newDate]);

  const handleCancel = async () => {
    if (!booking) return;
    setActionBusy(true);
    setError('');
    try {
      const res = await fetch('/api/bookings/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingCode: booking.bookingCode,
          contact,
          reason: cancelReason.trim() || 'Cancelled by patient',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not cancel booking.');
        return;
      }
      setBooking(data.booking);
      setCanModify(false);
      setMode('view');
      setFeedback('Your appointment has been cancelled.');
    } catch {
      setError('Network error while cancelling.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReschedule = async () => {
    if (!booking || !newDate || !selectedSlot) return;
    setActionBusy(true);
    setError('');
    try {
      const res = await fetch('/api/bookings/reschedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingCode: booking.bookingCode,
          contact,
          newDate,
          newStartTime: selectedSlot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reschedule appointment.');
        return;
      }
      setBooking(data.booking);
      setMode('view');
      setFeedback('Your appointment has been rescheduled and marked pending confirmation.');
    } catch {
      setError('Network error while rescheduling.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="view-enter max-w-[780px] mx-auto px-5 md:px-8 py-14 md:py-20 space-y-10">
      <div className="space-y-2 border-b border-[#E5E0D6] pb-6">
        <p className="text-xs font-medium tracking-wider text-[#767E79]">Patient Self-Service</p>
        <h1 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120]">
          Manage your appointment
        </h1>
        <p className="text-sm text-[#58605C]">
          Look up your visit using your unique Booking ID and matching email or phone number. Online changes are allowed up to {noticeHours} hours before your visit.
        </p>
      </div>

      <form onSubmit={handleLookup} className="bg-white border border-[#E5E0D6] p-6 md:p-8 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="m-code" className="block text-xs font-medium text-[#1C2120] mb-1.5">
              Booking ID *
            </label>
            <input
              id="m-code"
              type="text"
              required
              value={bookingCode}
              onChange={(e) => setBookingCode(e.target.value)}
              placeholder="e.g., SA-261224-AB12"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
            />
          </div>
          <div>
            <label htmlFor="m-contact" className="block text-xs font-medium text-[#1C2120] mb-1.5">
              Email or Phone *
            </label>
            <input
              id="m-contact"
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Matching email or phone"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-50 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Find Appointment
        </button>
      </form>

      {error && (
        <div className="p-4 text-sm text-red-900 bg-red-50 border border-red-200">{error}</div>
      )}

      {feedback && (
        <div className="p-4 text-sm text-[#1F4A42] bg-[#1F4A42]/5 border border-[#1F4A42]/25 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {feedback}
        </div>
      )}

      {booking && (
        <div className="bg-white border border-[#E5E0D6] p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E0D6] pb-5">
            <div>
              <p className="font-mono text-sm text-[#1F4A42] tabular-nums">{booking.bookingCode}</p>
              <h2 className="font-display text-3xl text-[#1C2120] mt-1">{booking.serviceName}</h2>
            </div>
            <span className="text-xs font-medium capitalize text-[#1C2120] border border-[#D4CEC2] px-3 py-1 bg-[#FAF9F6]">
              {booking.status}
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-[#767E79]">Date &amp; Time</dt>
              <dd className="font-medium text-[#1C2120] tabular-nums mt-0.5">
                {formatDateLong(booking.appointmentDate)} · {formatTime12h(booking.startTime)} –{' '}
                {formatTime12h(booking.endTime)} IST
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#767E79]">Clinician</dt>
              <dd className="text-[#1C2120] mt-0.5">{booking.staffName || 'Clinic assigned'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#767E79]">Patient</dt>
              <dd className="text-[#1C2120] mt-0.5">{booking.customerName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#767E79]">Location</dt>
              <dd className="text-[#58605C] mt-0.5">{settings.address}</dd>
            </div>
          </dl>

          {mode === 'view' && (
            <div className="pt-4 border-t border-[#E5E0D6]">
              {canModify ? (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('reschedule')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] cursor-pointer"
                  >
                    <Calendar className="w-4 h-4" />
                    Reschedule
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('cancel')}
                    className="px-5 py-2.5 text-sm font-medium text-red-900 border border-red-200 hover:bg-red-50 cursor-pointer"
                  >
                    Cancel Appointment
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#767E79]">
                  {booking.status === 'pending' || booking.status === 'confirmed'
                    ? `Online changes require ${noticeHours} hours notice. Please call ${settings.phoneMobile} for assistance.`
                    : `This appointment is ${booking.status} and cannot be modified online.`}
                </p>
              )}
            </div>
          )}

          {mode === 'cancel' && (
            <div className="pt-5 border-t border-[#E5E0D6] space-y-4">
              <label htmlFor="c-reason" className="block text-xs font-medium text-[#1C2120]">
                Reason for cancellation (optional)
              </label>
              <input
                id="c-reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] outline-none"
                placeholder="Schedule change, feeling better, etc."
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleCancel}
                  className="px-5 py-2.5 text-sm font-medium bg-red-800 text-white hover:bg-red-900 disabled:opacity-50 cursor-pointer"
                >
                  {actionBusy ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="px-4 py-2.5 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer"
                >
                  Keep Appointment
                </button>
              </div>
            </div>
          )}

          {mode === 'reschedule' && (
            <div className="pt-5 border-t border-[#E5E0D6] space-y-4">
              <div>
                <label htmlFor="r-date" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                  New Appointment Date
                </label>
                <input
                  id="r-date"
                  type="date"
                  min={getTodayClinicDate()}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2] outline-none"
                />
              </div>

              {slotsLoading ? (
                <p className="text-xs text-[#58605C]">Checking available slots...</p>
              ) : slots.length === 0 ? (
                <p className="text-xs text-[#767E79]">{slotsReason || 'No slots available.'}</p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {slots.map((s) => (
                    <button
                      key={s.startTime}
                      type="button"
                      onClick={() => setSelectedSlot(s.startTime)}
                      className={`py-2 px-2 text-xs tabular-nums border cursor-pointer ${
                        selectedSlot === s.startTime
                          ? 'bg-[#1F4A42] text-white border-[#1F4A42]'
                          : 'bg-[#FAF9F6] border-[#E5E0D6] text-[#1C2120]'
                      }`}
                    >
                      {formatTime12h(s.startTime)}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={!selectedSlot || actionBusy}
                  onClick={handleReschedule}
                  className="px-5 py-2.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-40 cursor-pointer"
                >
                  {actionBusy ? 'Updating...' : 'Confirm New Slot'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="px-4 py-2.5 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
