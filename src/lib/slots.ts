export interface WorkingHoursRow {
  dayOfWeek: number;
  dayName: string;
  isClosed: boolean;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
}

export interface ExistingBookingInterval {
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  staffId: number | null;
  status: string;
}

export function timeToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return -1;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return -1;
  }
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getClinicTodayString(timezone = 'Asia/Kolkata'): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(new Date()); // YYYY-MM-DD
}

export function getClinicNowMinutes(timezone = 'Asia/Kolkata'): number {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const str = fmt.format(new Date()); // HH:MM
  return timeToMinutes(str);
}

export function getDayOfWeekForDate(dateStr: string): number {
  // Parse strictly as UTC midnight of YYYY-MM-DD so server local TZ never shifts weekday
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function computeAvailableSlots(params: {
  dateStr: string;
  durationMinutes: number;
  slotIntervalMinutes: number;
  workingHour: WorkingHoursRow | undefined;
  isBlockedDate: boolean;
  existingBookings: ExistingBookingInterval[];
  selectedStaffId: number | null;
  timezone?: string;
  activeStaffCount?: number;
  ignorePastSlots?: boolean;
}): { startTime: string; endTime: string; session: 'morning' | 'evening' }[] {
  const {
    dateStr,
    durationMinutes,
    slotIntervalMinutes,
    workingHour,
    isBlockedDate,
    existingBookings,
    selectedStaffId,
    timezone = 'Asia/Kolkata',
    activeStaffCount = 1,
    ignorePastSlots = false,
  } = params;

  if (isBlockedDate || !workingHour || workingHour.isClosed) {
    return [];
  }

  const clinicToday = getClinicTodayString(timezone);
  const nowMinutes = getClinicNowMinutes(timezone);

  if (!ignorePastSlots && dateStr < clinicToday) {
    return [];
  }

  const activeBookings = existingBookings.filter(
    (b) => b.status !== 'cancelled' && b.status !== 'rejected',
  );

  const sessions: Array<{ start: string; end: string; label: 'morning' | 'evening' }> = [];
  if (workingHour.morningStart && workingHour.morningEnd) {
    sessions.push({ start: workingHour.morningStart, end: workingHour.morningEnd, label: 'morning' });
  }
  if (workingHour.eveningStart && workingHour.eveningEnd) {
    sessions.push({ start: workingHour.eveningStart, end: workingHour.eveningEnd, label: 'evening' });
  }

  const step = Math.max(15, slotIntervalMinutes || 30);
  const duration = Math.max(15, durationMinutes || 30);
  const slots: { startTime: string; endTime: string; session: 'morning' | 'evening' }[] = [];

  for (const session of sessions) {
    const winStart = timeToMinutes(session.start);
    const winEnd = timeToMinutes(session.end);
    if (winStart < 0 || winEnd <= winStart) continue;

    for (let cursor = winStart; cursor + duration <= winEnd; cursor += step) {
      const slotEnd = cursor + duration;

      // Require at least 30 minutes lead time for same-day bookings
      if (!ignorePastSlots && dateStr === clinicToday && cursor < nowMinutes + 30) {
        continue;
      }

      const conflicting = activeBookings.filter((b) => {
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime);
        if (bStart < 0 || bEnd <= bStart) return false;
        return intervalsOverlap(cursor, slotEnd, bStart, bEnd);
      });

      let unavailable = false;
      if (selectedStaffId !== null) {
        unavailable = conflicting.some(
          (b) => b.staffId === selectedStaffId || b.staffId === null,
        );
      } else {
        // When no specific clinician is chosen, block if clinic capacity (or any unassigned booking) is reached
        const unassignedConflict = conflicting.some((b) => b.staffId === null);
        unavailable = unassignedConflict || conflicting.length >= Math.max(1, activeStaffCount);
      }

      if (!unavailable) {
        slots.push({
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(slotEnd),
          session: session.label,
        });
      }
    }
  }

  return slots;
}

export function canModifyBookingByPolicy(
  appointmentDate: string,
  startTime: string,
  cancellationNoticeHours: number,
  timezone = 'Asia/Kolkata',
): { allowed: boolean; hoursRemaining: number } {
  // Compute approximate epoch for clinic local date/time (IST = +05:30; handle general TZ cleanly)
  const offsetMap: Record<string, string> = {
    'Asia/Kolkata': '+05:30',
    'UTC': '+00:00',
  };
  const offset = offsetMap[timezone] || '+05:30';
  const target = new Date(`${appointmentDate}T${startTime}:00${offset}`);
  const diffMs = target.getTime() - Date.now();
  const hoursRemaining = Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;
  return {
    allowed: hoursRemaining >= cancellationNoticeHours,
    hoursRemaining,
  };
}
