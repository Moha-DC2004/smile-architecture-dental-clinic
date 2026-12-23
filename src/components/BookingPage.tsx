import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Loader2,
  MessageCircle,
} from 'lucide-react';
import type {
  AppRoute,
  BlockedDate,
  BookingRecord,
  BusinessSettings,
  NotificationStatus,
  ServiceItem,
  StaffMember,
  TimeSlot,
  WorkingHour,
} from '../types.ts';
import {
  buildWhatsAppHref,
  formatDateLong,
  formatInr,
  formatTime12h,
  getTodayClinicDate,
} from '../lib/format.ts';

interface BookingPageProps {
  settings: BusinessSettings;
  workingHours: WorkingHour[];
  blockedDates: BlockedDate[];
  services: ServiceItem[];
  staff: StaffMember[];
  initialServiceId: number | null;
  onNavigate: (route: AppRoute) => void;
}

const STEP_LABELS = [
  'Service',
  'Clinician',
  'Date',
  'Time Slot',
  'Details',
  'Summary',
  'Confirmed',
];

function getMonthDays(year: number, monthIndex: number) {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const totalDays = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return { firstDay, totalDays };
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function BookingPage({
  settings,
  workingHours,
  blockedDates,
  services,
  staff,
  initialServiceId,
  onNavigate,
}: BookingPageProps) {
  const clinicToday = getTodayClinicDate();
  const [todayYear, todayMonth] = clinicToday.split('-').map(Number);

  const [step, setStep] = useState<number>(initialServiceId ? 2 : 1);
  const [serviceId, setServiceId] = useState<number | null>(initialServiceId);
  const [staffId, setStaffId] = useState<number | null>(staff.length === 1 ? staff[0].id : null);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [viewYear, setViewYear] = useState<number>(todayYear);
  const [viewMonth, setViewMonth] = useState<number>(todayMonth - 1);

  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsReason, setSlotsReason] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [notifications, setNotifications] = useState<NotificationStatus | null>(null);

  useEffect(() => {
    if (initialServiceId && services.some((s) => s.id === initialServiceId)) {
      setServiceId(initialServiceId);
      setStep(2);
    }
  }, [initialServiceId, services]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) || null,
    [services, serviceId],
  );

  const selectedStaff = useMemo(
    () => (staffId ? staff.find((st) => st.id === staffId) || null : null),
    [staff, staffId],
  );

  const blockedSet = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of blockedDates) {
      map[b.date] = b.reason;
    }
    return map;
  }, [blockedDates]);

  const closedWeekdays = useMemo(() => {
    const set: Record<number, boolean> = {};
    for (const h of workingHours) {
      set[h.dayOfWeek] = h.isClosed;
    }
    return set;
  }, [workingHours]);

  const maxDateIso = useMemo(() => {
    const baseMs = new Date(`${clinicToday}T00:00:00Z`).getTime();
    return new Date(baseMs + settings.bookingAdvanceDays * 86400_000).toISOString().slice(0, 10);
  }, [clinicToday, settings.bookingAdvanceDays]);

  // Fetch live availability whenever date/service/staff changes
  useEffect(() => {
    if (!selectedDate || !serviceId) return;
    let cancelled = false;
    setSlotsLoading(true);
    setSlotsReason(null);
    setSelectedSlot(null);

    const params = new URLSearchParams({
      date: selectedDate,
      serviceId: String(serviceId),
      staffId: staffId ? String(staffId) : 'any',
    });

    fetch(`/api/availability?${params.toString()}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load time slots.');
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setSlots(data.slots || []);
        setSlotsReason(data.reason || null);
      })
      .catch((err) => {
        if (cancelled) return;
        setSlots([]);
        setSlotsReason(err instanceof Error ? err.message : 'Unable to check availability.');
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate, serviceId, staffId]);

  const morningSlots = slots.filter((s) => s.session === 'morning');
  const eveningSlots = slots.filter((s) => s.session === 'evening');

  const { firstDay, totalDays } = getMonthDays(viewYear, viewMonth);
  const monthLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(viewYear, viewMonth, 1)));

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleValidateDetailsAndContinue = () => {
    setFormError('');
    if (customerName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (customerPhone.replace(/[^\d]/g, '').length < 7) {
      setFormError('Please enter a valid phone number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }
    setStep(6);
  };

  const handleConfirmBooking = async () => {
    if (!selectedService || !selectedDate || !selectedSlot) return;
    setFormError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: selectedService.id,
          staffId: staffId ?? null,
          appointmentDate: selectedDate,
          startTime: selectedSlot.startTime,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Could not complete your booking.');
        if (res.status === 409) {
          // Slot taken concurrently — refresh slots and return to step 4
          setStep(4);
        }
        return;
      }
      setConfirmedBooking(data.booking);
      setNotifications(data.notifications || null);
      setStep(7);
    } catch {
      setFormError('Network error while confirming appointment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const restartBooking = () => {
    setStep(1);
    setServiceId(null);
    setStaffId(staff.length === 1 ? staff[0].id : null);
    setSelectedDate('');
    setSelectedSlot(null);
    setNotes('');
    setFormError('');
    setConfirmedBooking(null);
    setNotifications(null);
  };

  return (
    <div className="view-enter max-w-[1000px] mx-auto px-5 md:px-8 py-12 md:py-16 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E0D6] pb-6">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#767E79] mb-1.5">Online Scheduling</p>
          <h1 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120]">
            Book an appointment
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/manage')}
          className="text-xs font-medium text-[#1F4A42] hover:underline cursor-pointer whitespace-nowrap"
        >
          Already booked? Manage or reschedule
        </button>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-7 gap-1 sm:gap-2" aria-label="Booking progress">
        {STEP_LABELS.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num;
          return (
            <li key={label} className="space-y-2">
              <div
                className={`h-1 w-full transition-colors ${
                  done || active ? 'bg-[#1F4A42]' : 'bg-[#E5E0D6]'
                }`}
              />
              <p
                className={`text-[11px] truncate ${
                  active
                    ? 'font-semibold text-[#1C2120]'
                    : done
                      ? 'text-[#1F4A42]'
                      : 'text-[#969D98]'
                }`}
              >
                <span className="hidden sm:inline">{num}. </span>
                {label}
              </p>
            </li>
          );
        })}
      </ol>

      {formError && step !== 7 && (
        <div className="p-4 text-sm text-red-900 bg-red-50 border border-red-200">{formError}</div>
      )}

      {/* Main Step Card */}
      <div className="bg-white border border-[#E5E0D6] p-6 md:p-10">
        {/* STEP 1: Select Service */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl md:text-3xl text-[#1C2120]">
                1. Choose a service
              </h2>
              <p className="text-sm text-[#58605C] mt-1">
                Available time slots automatically adjust to each treatment&apos;s duration.
              </p>
            </div>

            <div className="divide-y divide-[#E5E0D6] border-y border-[#E5E0D6]">
              {services.map((svc) => {
                const selected = serviceId === svc.id;
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => {
                      setServiceId(svc.id);
                      setSelectedSlot(null);
                    }}
                    className={`w-full text-left py-4 px-3 md:px-4 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      selected ? 'bg-[#1F4A42]/5' : 'hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm md:text-base font-medium text-[#1C2120]">{svc.name}</p>
                      <p className="text-xs text-[#767E79] tabular-nums">
                        {svc.category} · {svc.durationMinutes} min · {formatInr(svc.priceInr, svc.priceLabel)}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 shrink-0 border flex items-center justify-center ${
                        selected
                          ? 'bg-[#1F4A42] border-[#1F4A42] text-white'
                          : 'border-[#C8C2B5]'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={!serviceId}
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-40 cursor-pointer"
              >
                Continue to Clinician
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Select Staff */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl md:text-3xl text-[#1C2120]">
                2. Select a clinician
              </h2>
              <p className="text-sm text-[#58605C] mt-1">
                Choose a preferred specialist or allow the clinic to assign the next available clinician.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {staff.length > 1 && (
                <button
                  type="button"
                  onClick={() => setStaffId(null)}
                  className={`text-left p-5 border transition-colors cursor-pointer ${
                    staffId === null
                      ? 'border-[#1F4A42] bg-[#1F4A42]/5'
                      : 'border-[#E5E0D6] hover:border-[#1C2120]'
                  }`}
                >
                  <p className="font-medium text-[#1C2120]">First Available Clinician</p>
                  <p className="text-xs text-[#58605C] mt-1">
                    Shows combined slot availability across the clinical team.
                  </p>
                </button>
              )}

              {staff.map((st) => {
                const selected = staffId === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStaffId(st.id)}
                    className={`text-left p-5 border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                      selected
                        ? 'border-[#1F4A42] bg-[#1F4A42]/5'
                        : 'border-[#E5E0D6] hover:border-[#1C2120]'
                    }`}
                  >
                    <div>
                      <p className="font-display text-2xl text-[#1C2120]">{st.name}</p>
                      <p className="text-xs text-[#767E79] mt-0.5">{st.title}</p>
                      <p className="text-xs text-[#58605C] mt-2 leading-relaxed">{st.specialty}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] cursor-pointer"
              >
                Choose Date
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Select Date */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl md:text-3xl text-[#1C2120]">
                3. Select appointment date
              </h2>
              <p className="text-sm text-[#58605C] mt-1">
                Weekly holidays and blocked clinic dates are automatically disabled.
              </p>
            </div>

            <div className="max-w-md border border-[#E5E0D6] p-5 bg-[#FAF9F6]">
              <div className="flex items-center justify-between mb-5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="w-9 h-9 border border-[#D4CEC2] flex items-center justify-center hover:border-[#1C2120] cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <p className="font-medium text-sm text-[#1C2120]">{monthLabel}</p>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="w-9 h-9 border border-[#D4CEC2] flex items-center justify-center hover:border-[#1C2120] cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[#767E79] mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstDay }).map((_, idx) => (
                  <div key={`empty-${idx}`} />
                ))}
                {Array.from({ length: totalDays }).map((_, idx) => {
                  const day = idx + 1;
                  const iso = toIsoDate(viewYear, viewMonth, day);
                  const weekday = new Date(Date.UTC(viewYear, viewMonth, day)).getUTCDay();
                  const isPast = iso < clinicToday;
                  const isTooFar = iso > maxDateIso;
                  const isClosed = Boolean(closedWeekdays[weekday]);
                  const blockedReason = blockedSet[iso];
                  const disabled = isPast || isTooFar || isClosed || Boolean(blockedReason);
                  const isSelected = selectedDate === iso;

                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={disabled}
                      title={blockedReason || (isClosed ? 'Clinic closed' : iso)}
                      onClick={() => setSelectedDate(iso)}
                      className={`h-10 text-sm tabular-nums border transition-colors ${
                        isSelected
                          ? 'bg-[#1F4A42] text-white border-[#1F4A42] font-medium cursor-pointer'
                          : disabled
                            ? 'text-[#C2BCB0] border-transparent cursor-not-allowed line-through'
                            : 'bg-white text-[#1C2120] border-[#E5E0D6] hover:border-[#1F4A42] cursor-pointer'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            {blockedDates.length > 0 && (
              <p className="text-xs text-[#767E79]">
                Upcoming clinic holidays:{' '}
                {blockedDates
                  .slice(0, 4)
                  .map((b) => `${formatDateLong(b.date)} (${b.reason})`)
                  .join(' · ')}
              </p>
            )}

            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={!selectedDate}
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-40 cursor-pointer"
              >
                View Available Slots
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Dynamic Time Slots */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl md:text-3xl text-[#1C2120]">
                4. Choose an available time
              </h2>
              <p className="text-sm text-[#58605C] mt-1 tabular-nums">
                {formatDateLong(selectedDate)} · {selectedService?.name} ({selectedService?.durationMinutes} min · IST)
              </p>
            </div>

            {slotsLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#58605C]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Checking live clinic availability...
              </div>
            ) : slots.length === 0 ? (
              <div className="border border-[#E5E0D6] bg-[#FAF9F6] p-8 text-center space-y-3">
                <Calendar className="w-6 h-6 text-[#767E79] mx-auto" />
                <p className="text-sm text-[#1C2120] font-medium">
                  {slotsReason || 'No time slots available on this date.'}
                </p>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="text-sm font-medium text-[#1F4A42] hover:underline cursor-pointer"
                >
                  Choose another date
                </button>
              </div>
            ) : (
              <div className="space-y-7">
                {morningSlots.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-medium tracking-wider text-[#767E79]">
                      Morning Session
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {morningSlots.map((slot) => {
                        const active = selectedSlot?.startTime === slot.startTime;
                        return (
                          <button
                            key={slot.startTime}
                            type="button"
                            onClick={() => setSelectedSlot(slot)}
                            className={`py-3 px-3 text-sm tabular-nums border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1F4A42] text-white border-[#1F4A42] font-medium'
                                : 'bg-[#FAF9F6] text-[#1C2120] border-[#E5E0D6] hover:border-[#1F4A42]'
                            }`}
                          >
                            {formatTime12h(slot.startTime)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {eveningSlots.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-medium tracking-wider text-[#767E79]">
                      Evening Session
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {eveningSlots.map((slot) => {
                        const active = selectedSlot?.startTime === slot.startTime;
                        return (
                          <button
                            key={slot.startTime}
                            type="button"
                            onClick={() => setSelectedSlot(slot)}
                            className={`py-3 px-3 text-sm tabular-nums border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1F4A42] text-white border-[#1F4A42] font-medium'
                                : 'bg-[#FAF9F6] text-[#1C2120] border-[#E5E0D6] hover:border-[#1F4A42]'
                            }`}
                          >
                            {formatTime12h(slot.startTime)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={!selectedSlot}
                onClick={() => setStep(5)}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-40 cursor-pointer"
              >
                Enter Patient Details
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: Customer Information */}
        {step === 5 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl md:text-3xl text-[#1C2120]">
                5. Patient details
              </h2>
              <p className="text-sm text-[#58605C] mt-1">
                Used to confirm your appointment and let you manage or reschedule later.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="sm:col-span-2">
                <label htmlFor="b-name" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="b-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
                  placeholder="Enter patient full name"
                />
              </div>
              <div>
                <label htmlFor="b-phone" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                  Phone / WhatsApp Number *
                </label>
                <input
                  id="b-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
                  placeholder="+91 98XXXXXXXX"
                />
              </div>
              <div>
                <label htmlFor="b-email" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                  Email Address *
                </label>
                <input
                  id="b-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
                  placeholder="you@example.com"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="b-notes" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                  Additional Notes (optional)
                </label>
                <textarea
                  id="b-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none resize-y"
                  placeholder="Share preferred language, symptoms, or brief questions"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={handleValidateDetailsAndContinue}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] cursor-pointer"
              >
                Review Summary
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: Booking Summary */}
        {step === 6 && selectedService && selectedSlot && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl md:text-3xl text-[#1C2120]">
                6. Review &amp; confirm
              </h2>
              <p className="text-sm text-[#58605C] mt-1">
                Please verify your appointment details before submitting.
              </p>
            </div>

            <dl className="divide-y divide-[#E5E0D6] border-y border-[#E5E0D6] text-sm">
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-[#767E79]">Service</dt>
                <dd className="text-right font-medium text-[#1C2120]">{selectedService.name}</dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-[#767E79]">Estimated Fee</dt>
                <dd className="text-right tabular-nums text-[#1C2120]">
                  {formatInr(selectedService.priceInr, selectedService.priceLabel)}
                </dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-[#767E79]">Duration</dt>
                <dd className="text-right tabular-nums text-[#1C2120] inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#767E79]" />
                  {selectedService.durationMinutes} min
                </dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-[#767E79]">Clinician</dt>
                <dd className="text-right text-[#1C2120]">
                  {selectedStaff ? selectedStaff.name : 'First available specialist'}
                </dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-[#767E79]">Date &amp; Time</dt>
                <dd className="text-right font-medium tabular-nums text-[#1C2120]">
                  {formatDateLong(selectedDate)} · {formatTime12h(selectedSlot.startTime)} –{' '}
                  {formatTime12h(selectedSlot.endTime)} IST
                </dd>
              </div>
              <div className="py-3.5 flex justify-between gap-4">
                <dt className="text-[#767E79]">Patient</dt>
                <dd className="text-right text-[#1C2120]">
                  {customerName}
                  <span className="block text-xs text-[#767E79]">{customerPhone} · {customerEmail}</span>
                </dd>
              </div>
              {notes && (
                <div className="py-3.5 flex justify-between gap-4">
                  <dt className="text-[#767E79]">Notes</dt>
                  <dd className="text-right text-[#58605C] max-w-sm">{notes}</dd>
                </div>
              )}
            </dl>

            <p className="text-xs text-[#767E79] leading-relaxed">
              Cancellation and rescheduling online are permitted up to {settings.cancellationNoticeHours} hours before your scheduled time using your Booking ID.
            </p>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(5)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmBooking}
                className="inline-flex items-center gap-2 px-7 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-50 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Confirming...' : 'Confirm Appointment'}
              </button>
            </div>
          </div>
        )}

        {/* STEP 7: Confirmation */}
        {step === 7 && confirmedBooking && (
          <div className="space-y-8">
            <div className="space-y-3 border-b border-[#E5E0D6] pb-6">
              <div className="inline-flex items-center gap-2 text-[#1F4A42] text-sm font-medium">
                <CheckCircle2 className="w-5 h-5" />
                Appointment Request Saved
              </div>
              <h2 className="font-display text-3xl md:text-4xl text-[#1C2120]">
                Thank you, {confirmedBooking.customerName}
              </h2>
              <p className="text-sm text-[#58605C]">
                Your booking has been saved with status <strong className="text-[#1C2120]">Pending clinic confirmation</strong>. Keep your Booking ID handy to view, reschedule, or cancel.
              </p>
            </div>

            <div className="bg-[#FAF9F6] border border-[#E5E0D6] p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs text-[#767E79] mb-1">Unique Booking ID</p>
                <p className="font-mono text-xl font-medium text-[#1F4A42] tabular-nums">
                  {confirmedBooking.bookingCode}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#767E79] mb-1">Appointment Slot</p>
                <p className="text-sm font-medium text-[#1C2120] tabular-nums">
                  {formatDateLong(confirmedBooking.appointmentDate)} ·{' '}
                  {formatTime12h(confirmedBooking.startTime)} – {formatTime12h(confirmedBooking.endTime)} IST
                </p>
              </div>
              <div>
                <p className="text-xs text-[#767E79] mb-1">Service</p>
                <p className="text-sm text-[#1C2120]">{confirmedBooking.serviceName}</p>
              </div>
              <div>
                <p className="text-xs text-[#767E79] mb-1">Location</p>
                <p className="text-sm text-[#1C2120]">
                  {settings.address}, {settings.city}
                </p>
              </div>
            </div>

            {/* Honest Notification Delivery Status */}
            {notifications && (
              <div className="border border-[#E5E0D6] p-5 space-y-2.5 text-xs text-[#58605C]">
                <p className="font-medium text-[#1C2120] inline-flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-[#767E79]" />
                  Notification Delivery Status
                </p>
                <p>
                  <strong className="text-[#1C2120]">Email:</strong>{' '}
                  {notifications.email.status === 'sent'
                    ? 'Sent'
                    : notifications.email.status === 'not_configured'
                      ? 'Not sent (automated email provider not configured)'
                      : `Delivery failed (${notifications.email.detail})`}
                </p>
                <p>
                  <strong className="text-[#1C2120]">WhatsApp API:</strong>{' '}
                  {notifications.whatsapp.status === 'sent'
                    ? 'Sent'
                    : notifications.whatsapp.status === 'not_configured'
                      ? 'Not sent (WhatsApp Business API not configured)'
                      : `Delivery failed (${notifications.whatsapp.detail})`}
                </p>
                {notifications.supabase && (
                  <p>
                    <strong className="text-[#1C2120]">Supabase Sync:</strong>{' '}
                    {notifications.supabase.status === 'synced'
                      ? 'Saved to Supabase'
                      : notifications.supabase.status === 'not_configured'
                        ? 'Pending setup (configure Supabase keys in Settings → Secrets)'
                        : `Sync failed (${notifications.supabase.detail})`}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href={buildWhatsAppHref(
                  settings.whatsappNumber,
                  `Hello ${settings.name}, I submitted booking ${confirmedBooking.bookingCode} for ${confirmedBooking.serviceName} on ${confirmedBooking.appointmentDate} at ${formatTime12h(confirmedBooking.startTime)}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                Share on WhatsApp
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/manage')}
                className="px-5 py-3 text-sm font-medium text-[#1C2120] border border-[#D4CEC2] hover:border-[#1C2120] cursor-pointer whitespace-nowrap"
              >
                Manage Booking
              </button>
              <button
                type="button"
                onClick={restartBooking}
                className="px-4 py-3 text-sm text-[#58605C] hover:text-[#1C2120] cursor-pointer whitespace-nowrap"
              >
                Book Another Visit
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
