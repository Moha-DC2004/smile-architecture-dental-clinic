import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { asc, desc, eq, ne, and, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  blockedDates,
  bookings,
  businessSettings,
  contactMessages,
  galleryImages,
  notificationLogs,
  services,
  staff,
  testimonials,
  workingHours,
} from './src/db/schema.ts';
import { requireAuth, requireAdmin, type AuthRequest } from './src/middleware/auth.ts';
import { ensureClinicSeeded } from './src/lib/seedData.ts';
import {
  canModifyBookingByPolicy,
  computeAvailableSlots,
  getClinicTodayString,
  getDayOfWeekForDate,
  intervalsOverlap,
  isValidDateString,
  minutesToTime,
  timeToMinutes,
} from './src/lib/slots.ts';
import {
  dispatchBookingNotifications,
  getNotificationProviderStatus,
} from './src/lib/notifications.ts';
import {
  getSupabaseConfigStatus,
  syncAppointmentInsertToSupabase,
  syncAppointmentUpdateToSupabase,
  testSupabaseConnection,
} from './src/lib/supabase.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '3mb' }));

// Security headers (iframe-friendly for AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Track seeding once per server process (lazy on first request, never on boot)
let seedPromise: Promise<void> | null = null;
async function ensureSeededLazy(): Promise<void> {
  if (!seedPromise) {
    seedPromise = ensureClinicSeeded().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

function isSafeImageInput(val: string): boolean {
  if (!val) return true;
  if (val.startsWith('/src/assets/')) return true;
  if (val.startsWith('/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) {
    return val.length <= 2_200_000;
  }
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

function generateBookingCode(dateStr: string): string {
  const compact = dateStr.replace(/-/g, '').slice(2); // YYMMDD
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SA-${compact}-${rand}`;
}

function dateLockKey(dateStr: string): number {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i += 1) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) | 0;
  }
  return hash;
}

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, err);
  res.status(500).json({ error: fallbackMessage });
}

// Validation schemas
const createBookingSchema = z.object({
  serviceId: z.coerce.number().int().positive(),
  staffId: z.coerce.number().int().positive().nullable().optional(),
  appointmentDate: z.string().refine(isValidDateString, 'Invalid appointment date.'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time slot format.'),
  customerName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  customerPhone: z
    .string()
    .trim()
    .refine((v) => normalizePhoneDigits(v).length >= 7 && normalizePhoneDigits(v).length <= 15, {
      message: 'Please enter a valid phone number.',
    }),
  customerEmail: z.string().trim().email('Please enter a valid email address.').max(160),
  notes: z.string().trim().max(800).optional().default(''),
});

const lookupBookingSchema = z.object({
  bookingCode: z.string().trim().min(4).max(40),
  contact: z.string().trim().min(4).max(160),
});

const cancelBookingSchema = z.object({
  bookingCode: z.string().trim().min(4).max(40),
  contact: z.string().trim().min(4).max(160),
  reason: z.string().trim().max(400).optional().default('Cancelled by patient'),
});

const rescheduleBookingSchema = z.object({
  bookingCode: z.string().trim().min(4).max(40),
  contact: z.string().trim().min(4).max(160),
  newDate: z.string().refine(isValidDateString, 'Invalid appointment date.'),
  newStartTime: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time slot format.'),
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(30).optional().default(''),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(5).max(2000),
});

const serviceSchema = z.object({
  name: z.string().trim().min(2).max(140),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().min(5).max(1200),
  priceInr: z.number().int().min(0).max(5_000_000).nullable().optional(),
  priceLabel: z.string().trim().max(80).optional().default('Price on consultation'),
  durationMinutes: z.number().int().min(15).max(240),
  imageUrl: z.string().trim().refine(isSafeImageInput, 'Invalid image URL or unsupported file format.').optional().default(''),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  displayOrder: z.number().int().min(0).max(999).optional().default(0),
});

const staffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(140),
  specialty: z.string().trim().min(2).max(200),
  bio: z.string().trim().min(5).max(1200),
  experience: z.string().trim().max(120).optional().default(''),
  isActive: z.boolean().optional().default(true),
  displayOrder: z.number().int().min(0).max(999).optional().default(0),
});

const workingHoursSchema = z.object({
  hours: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        isClosed: z.boolean(),
        morningStart: z.string().regex(/^(\d{2}:\d{2})?$/),
        morningEnd: z.string().regex(/^(\d{2}:\d{2})?$/),
        eveningStart: z.string().regex(/^(\d{2}:\d{2})?$/),
        eveningEnd: z.string().regex(/^(\d{2}:\d{2})?$/),
      }),
    )
    .min(1)
    .max(7),
});

const blockedDateSchema = z.object({
  date: z.string().refine(isValidDateString, 'Invalid date format (YYYY-MM-DD).'),
  reason: z.string().trim().min(2).max(160),
});

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(140),
  tagline: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  landmark: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(3).max(20),
  country: z.string().trim().min(2).max(80),
  latitude: z.string().trim().min(1).max(30),
  longitude: z.string().trim().min(1).max(30),
  googleMapsUrl: z.string().trim().refine((u) => {
    try {
      const p = new URL(u);
      return p.protocol === 'https:' || p.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Valid Google Maps URL required.'),
  phoneMobile: z.string().trim().min(6).max(30),
  phoneLandline: z.string().trim().max(30).optional().default(''),
  phoneEmergency: z.string().trim().max(30).optional().default(''),
  whatsappNumber: z.string().trim().min(6).max(25),
  email: z.string().trim().email().max(160),
  description: z.string().trim().min(10).max(1500),
  aboutStory: z.string().trim().min(10).max(3000),
  mission: z.string().trim().min(5).max(1000),
  valuesText: z.string().trim().min(2).max(4000),
  ratingText: z.string().trim().max(20).optional().default('4.9'),
  reviewCountText: z.string().trim().max(120).optional().default(''),
  timezone: z.string().trim().min(3).max(60).optional().default('Asia/Kolkata'),
  cancellationNoticeHours: z.number().int().min(0).max(168).optional().default(24),
  bookingAdvanceDays: z.number().int().min(1).max(365).optional().default(60),
  slotIntervalMinutes: z.number().int().min(15).max(120).optional().default(30),
});

const gallerySchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  imageUrl: z.string().trim().min(5).refine(isSafeImageInput, 'Provide a valid image URL or uploaded JPEG/PNG/WebP image.'),
  caption: z.string().trim().max(300).optional().default(''),
  isPlaceholder: z.boolean().optional().default(false),
  displayOrder: z.number().int().min(0).max(999).optional().default(0),
});

const testimonialSchema = z.object({
  authorName: z.string().trim().min(2).max(120),
  treatment: z.string().trim().min(2).max(120),
  rating: z.number().int().min(1).max(5).default(5),
  quote: z.string().trim().min(10).max(800),
  source: z.string().trim().max(140).optional().default('Verified Patient Review'),
  isPlaceholder: z.boolean().optional().default(false),
  isVisible: z.boolean().optional().default(true),
  displayOrder: z.number().int().min(0).max(999).optional().default(0),
});

const adminUpdateBookingSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'completed', 'cancelled', 'rejected']).optional(),
  appointmentDate: z.string().refine(isValidDateString, 'Invalid date.').optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time.').optional(),
  staffId: z.number().int().positive().nullable().optional(),
  cancellationReason: z.string().trim().max(400).optional(),
  notes: z.string().trim().max(800).optional(),
  notify: z.boolean().optional().default(true),
});

// Helper to verify booking ownership for public lookup/cancel/reschedule
function matchesCustomerContact(booking: { customerEmail: string; customerPhone: string }, contact: string): boolean {
  const cleaned = contact.trim().toLowerCase();
  if (booking.customerEmail.trim().toLowerCase() === cleaned) return true;
  const inputDigits = normalizePhoneDigits(contact);
  const storedDigits = normalizePhoneDigits(booking.customerPhone);
  if (inputDigits.length >= 7 && storedDigits.length >= 7) {
    return storedDigits.endsWith(inputDigits.slice(-10)) || inputDigits.endsWith(storedDigits.slice(-10));
  }
  return false;
}

// ---------- PUBLIC ROUTES ----------

app.get('/api/clinic', async (_req: Request, res: Response) => {
  try {
    await ensureSeededLazy();
    const [settingsRows, hoursRows, blockedRows, staffRows, serviceRows, galleryRows, testimonialRows] =
      await Promise.all([
        db.select().from(businessSettings).limit(1),
        db.select().from(workingHours).orderBy(asc(workingHours.dayOfWeek)),
        db.select().from(blockedDates).orderBy(asc(blockedDates.date)),
        db.select().from(staff).where(eq(staff.isActive, true)).orderBy(asc(staff.displayOrder), asc(staff.id)),
        db.select().from(services).where(eq(services.isActive, true)).orderBy(asc(services.displayOrder), asc(services.id)),
        db.select().from(galleryImages).orderBy(asc(galleryImages.displayOrder), asc(galleryImages.id)),
        db
          .select()
          .from(testimonials)
          .where(eq(testimonials.isVisible, true))
          .orderBy(asc(testimonials.displayOrder), asc(testimonials.id)),
      ]);

    const today = getClinicTodayString(settingsRows[0]?.timezone || 'Asia/Kolkata');
    const upcomingBlocked = blockedRows.filter((b) => b.date >= today);

    res.json({
      settings: settingsRows[0],
      workingHours: hoursRows,
      blockedDates: upcomingBlocked,
      staff: staffRows,
      services: serviceRows,
      gallery: galleryRows,
      testimonials: testimonialRows,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load clinic details.');
  }
});

app.get('/api/availability', async (req: Request, res: Response) => {
  try {
    await ensureSeededLazy();
    const dateStr = String(req.query['date'] || '');
    const serviceId = Number(req.query['serviceId'] || 0);
    const staffIdRaw = req.query['staffId'];
    const selectedStaffId =
      staffIdRaw && staffIdRaw !== 'any' && Number(staffIdRaw) > 0 ? Number(staffIdRaw) : null;

    if (!isValidDateString(dateStr)) {
      res.status(400).json({ error: 'Please select a valid date.' });
      return;
    }
    if (!Number.isInteger(serviceId) || serviceId <= 0) {
      res.status(400).json({ error: 'Please select a service first.' });
      return;
    }

    const [settingsRows, serviceRows, hoursRows, blockedRows, staffRows, dayBookings] =
      await Promise.all([
        db.select().from(businessSettings).limit(1),
        db.select().from(services).where(eq(services.id, serviceId)).limit(1),
        db.select().from(workingHours),
        db.select().from(blockedDates).where(eq(blockedDates.date, dateStr)).limit(1),
        db.select().from(staff).where(eq(staff.isActive, true)),
        db.select().from(bookings).where(eq(bookings.appointmentDate, dateStr)),
      ]);

    const settings = settingsRows[0];
    const svc = serviceRows[0];
    if (!svc || !svc.isActive) {
      res.status(404).json({ error: 'Selected service was not found.' });
      return;
    }

    const dayOfWeek = getDayOfWeekForDate(dateStr);
    const wh = hoursRows.find((h) => h.dayOfWeek === dayOfWeek);
    const isBlocked = blockedRows.length > 0;
    const clinicToday = getClinicTodayString(settings.timezone);

    // Compute max booking date check
    const todayUtc = new Date(`${clinicToday}T00:00:00Z`).getTime();
    const targetUtc = new Date(`${dateStr}T00:00:00Z`).getTime();
    const diffDays = Math.floor((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      res.json({ slots: [], reason: 'Cannot book appointments on past dates.' });
      return;
    }
    if (diffDays > settings.bookingAdvanceDays) {
      res.json({
        slots: [],
        reason: `Appointments may be booked up to ${settings.bookingAdvanceDays} days in advance.`,
      });
      return;
    }
    if (isBlocked) {
      res.json({
        slots: [],
        reason: `Clinic closed: ${blockedRows[0].reason}`,
      });
      return;
    }
    if (!wh || wh.isClosed) {
      res.json({
        slots: [],
        reason: `The clinic is closed on ${wh?.dayName || 'this day'}.`,
      });
      return;
    }

    const slots = computeAvailableSlots({
      dateStr,
      durationMinutes: svc.durationMinutes,
      slotIntervalMinutes: settings.slotIntervalMinutes,
      workingHour: wh,
      isBlockedDate: false,
      existingBookings: dayBookings,
      selectedStaffId,
      timezone: settings.timezone,
      activeStaffCount: Math.max(1, staffRows.length),
    });

    res.json({
      date: dateStr,
      durationMinutes: svc.durationMinutes,
      timezone: settings.timezone,
      slots,
      reason: slots.length === 0 ? 'All time slots for this date are booked or past.' : null,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to check available slots.');
  }
});

app.post('/api/bookings', async (req: Request, res: Response) => {
  try {
    await ensureSeededLazy();
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking details.' });
      return;
    }
    const input = parsed.data;
    const requestedStaffId = input.staffId ?? null;

    const result = await db.transaction(async (tx) => {
      // Acquire per-date advisory lock to eliminate concurrent double-booking race conditions
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${dateLockKey(input.appointmentDate)})`);

      const [settingsRows, serviceRows, hoursRows, blockedRows, staffRows, dayBookings] =
        await Promise.all([
          tx.select().from(businessSettings).limit(1),
          tx.select().from(services).where(eq(services.id, input.serviceId)).limit(1),
          tx.select().from(workingHours),
          tx.select().from(blockedDates).where(eq(blockedDates.date, input.appointmentDate)).limit(1),
          tx.select().from(staff).where(eq(staff.isActive, true)),
          tx.select().from(bookings).where(eq(bookings.appointmentDate, input.appointmentDate)),
        ]);

      const settings = settingsRows[0];
      const svc = serviceRows[0];
      if (!svc || !svc.isActive) {
        return { error: 'Selected service is no longer available.', status: 404 as const };
      }
      if (requestedStaffId !== null && !staffRows.some((s) => s.id === requestedStaffId)) {
        return { error: 'Selected clinician is unavailable.', status: 400 as const };
      }

      const dayOfWeek = getDayOfWeekForDate(input.appointmentDate);
      const wh = hoursRows.find((h) => h.dayOfWeek === dayOfWeek);
      if (blockedRows.length > 0) {
        return { error: `Clinic closed on this date: ${blockedRows[0].reason}`, status: 409 as const };
      }
      if (!wh || wh.isClosed) {
        return { error: `Clinic is closed on ${wh?.dayName || 'this day'}.`, status: 409 as const };
      }

      const available = computeAvailableSlots({
        dateStr: input.appointmentDate,
        durationMinutes: svc.durationMinutes,
        slotIntervalMinutes: settings.slotIntervalMinutes,
        workingHour: wh,
        isBlockedDate: false,
        existingBookings: dayBookings,
        selectedStaffId: requestedStaffId,
        timezone: settings.timezone,
        activeStaffCount: Math.max(1, staffRows.length),
      });

      const chosenSlot = available.find((s) => s.startTime === input.startTime);
      if (!chosenSlot) {
        return {
          error: 'That time slot is no longer available. Please choose another slot.',
          status: 409 as const,
        };
      }

      const bookingCode = generateBookingCode(input.appointmentDate);
      const [created] = await tx
        .insert(bookings)
        .values({
          bookingCode,
          serviceId: svc.id,
          staffId: requestedStaffId,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          customerEmail: normalizeEmail(input.customerEmail),
          appointmentDate: input.appointmentDate,
          startTime: chosenSlot.startTime,
          endTime: chosenSlot.endTime,
          durationMinutes: svc.durationMinutes,
          priceSnapshotInr: svc.priceInr,
          status: 'pending',
          notes: input.notes || '',
        })
        .returning();

      const staffMember = requestedStaffId ? staffRows.find((s) => s.id === requestedStaffId) || null : null;
      return {
        status: 201 as const,
        booking: created,
        service: svc,
        staffMember,
        settings,
      };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const [notifications, supabaseSync] = await Promise.all([
      dispatchBookingNotifications({
        bookingCode: result.booking.bookingCode,
        customerName: result.booking.customerName,
        customerEmail: result.booking.customerEmail,
        customerPhone: result.booking.customerPhone,
        serviceName: result.service.name,
        staffName: result.staffMember?.name ?? null,
        appointmentDate: result.booking.appointmentDate,
        startTime: result.booking.startTime,
        endTime: result.booking.endTime,
        clinicName: result.settings.name,
        clinicAddress: `${result.settings.address}, ${result.settings.city} ${result.settings.postalCode}`,
        clinicPhone: result.settings.phoneMobile,
        event: 'confirmation',
        extraNote: 'Status: Pending clinic confirmation.',
      }),
      syncAppointmentInsertToSupabase({
        bookingCode: result.booking.bookingCode,
        serviceName: result.service.name,
        staffName: result.staffMember?.name ?? null,
        customerName: result.booking.customerName,
        customerPhone: result.booking.customerPhone,
        customerEmail: result.booking.customerEmail,
        appointmentDate: result.booking.appointmentDate,
        startTime: result.booking.startTime,
        endTime: result.booking.endTime,
        durationMinutes: result.booking.durationMinutes,
        priceInr: result.booking.priceSnapshotInr,
        status: result.booking.status,
        notes: result.booking.notes,
      }),
    ]);

    res.status(201).json({
      booking: {
        ...result.booking,
        serviceName: result.service.name,
        staffName: result.staffMember?.name ?? null,
      },
      notifications: {
        ...notifications,
        supabase: supabaseSync,
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Could not complete your booking. Please try again.');
  }
});

app.post('/api/bookings/lookup', async (req: Request, res: Response) => {
  try {
    await ensureSeededLazy();
    const parsed = lookupBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide your Booking ID and matching email or phone.' });
      return;
    }

    const code = parsed.data.bookingCode.toUpperCase();
    const rows = await db
      .select({
        booking: bookings,
        serviceName: services.name,
        staffName: staff.name,
      })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(staff, eq(bookings.staffId, staff.id))
      .where(eq(bookings.bookingCode, code))
      .limit(1);

    if (rows.length === 0 || !matchesCustomerContact(rows[0].booking, parsed.data.contact)) {
      res.status(404).json({
        error: 'No appointment matched that Booking ID and contact detail.',
      });
      return;
    }

    const [settings] = await db.select().from(businessSettings).limit(1);
    const b = rows[0].booking;
    const policy = canModifyBookingByPolicy(
      b.appointmentDate,
      b.startTime,
      settings.cancellationNoticeHours,
      settings.timezone,
    );

    res.json({
      booking: {
        ...b,
        serviceName: rows[0].serviceName,
        staffName: rows[0].staffName,
      },
      policy: {
        cancellationNoticeHours: settings.cancellationNoticeHours,
        canModify:
          (b.status === 'pending' || b.status === 'confirmed') && policy.allowed,
        hoursRemaining: policy.hoursRemaining,
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to look up appointment.');
  }
});

app.post('/api/bookings/cancel', async (req: Request, res: Response) => {
  try {
    await ensureSeededLazy();
    const parsed = cancelBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid cancellation details.' });
      return;
    }
    const code = parsed.data.bookingCode.toUpperCase();

    const rows = await db
      .select({
        booking: bookings,
        serviceName: services.name,
        staffName: staff.name,
      })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(staff, eq(bookings.staffId, staff.id))
      .where(eq(bookings.bookingCode, code))
      .limit(1);

    if (rows.length === 0 || !matchesCustomerContact(rows[0].booking, parsed.data.contact)) {
      res.status(404).json({ error: 'Appointment not found or contact detail did not match.' });
      return;
    }

    const b = rows[0].booking;
    if (b.status !== 'pending' && b.status !== 'confirmed') {
      res.status(409).json({ error: `This appointment cannot be cancelled (current status: ${b.status}).` });
      return;
    }

    const [settings] = await db.select().from(businessSettings).limit(1);
    const policy = canModifyBookingByPolicy(
      b.appointmentDate,
      b.startTime,
      settings.cancellationNoticeHours,
      settings.timezone,
    );
    if (!policy.allowed) {
      res.status(409).json({
        error: `Online cancellation requires at least ${settings.cancellationNoticeHours} hours notice. Please call the clinic at ${settings.phoneMobile}.`,
      });
      return;
    }

    const [updated] = await db
      .update(bookings)
      .set({
        status: 'cancelled',
        cancellationReason: parsed.data.reason || 'Cancelled by patient',
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, b.id))
      .returning();

    const [notifications, supabaseSync] = await Promise.all([
      dispatchBookingNotifications({
        bookingCode: updated.bookingCode,
        customerName: updated.customerName,
        customerEmail: updated.customerEmail,
        customerPhone: updated.customerPhone,
        serviceName: rows[0].serviceName,
        staffName: rows[0].staffName ?? null,
        appointmentDate: updated.appointmentDate,
        startTime: updated.startTime,
        endTime: updated.endTime,
        clinicName: settings.name,
        clinicAddress: `${settings.address}, ${settings.city} ${settings.postalCode}`,
        clinicPhone: settings.phoneMobile,
        event: 'cancellation',
        extraNote: updated.cancellationReason,
      }),
      syncAppointmentUpdateToSupabase(updated.bookingCode, {
        status: updated.status,
        cancellationReason: updated.cancellationReason,
      }),
    ]);

    res.json({
      booking: { ...updated, serviceName: rows[0].serviceName, staffName: rows[0].staffName },
      notifications: { ...notifications, supabase: supabaseSync },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to cancel appointment.');
  }
});

app.post('/api/bookings/reschedule', async (req: Request, res: Response) => {
  try {
    await ensureSeededLazy();
    const parsed = rescheduleBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reschedule details.' });
      return;
    }
    const code = parsed.data.bookingCode.toUpperCase();

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${dateLockKey(parsed.data.newDate)})`);

      const rows = await tx
        .select({
          booking: bookings,
          serviceName: services.name,
          staffName: staff.name,
        })
        .from(bookings)
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(staff, eq(bookings.staffId, staff.id))
        .where(eq(bookings.bookingCode, code))
        .limit(1);

      if (rows.length === 0 || !matchesCustomerContact(rows[0].booking, parsed.data.contact)) {
        return { error: 'Appointment not found or contact detail did not match.', status: 404 as const };
      }

      const b = rows[0].booking;
      if (b.status !== 'pending' && b.status !== 'confirmed') {
        return { error: `This appointment cannot be rescheduled (status: ${b.status}).`, status: 409 as const };
      }

      const [settings] = await tx.select().from(businessSettings).limit(1);
      const policy = canModifyBookingByPolicy(
        b.appointmentDate,
        b.startTime,
        settings.cancellationNoticeHours,
        settings.timezone,
      );
      if (!policy.allowed) {
        return {
          error: `Online rescheduling requires ${settings.cancellationNoticeHours} hours notice. Please call ${settings.phoneMobile}.`,
          status: 409 as const,
        };
      }

      const [hoursRows, blockedRows, staffRows, dayBookings] = await Promise.all([
        tx.select().from(workingHours),
        tx.select().from(blockedDates).where(eq(blockedDates.date, parsed.data.newDate)).limit(1),
        tx.select().from(staff).where(eq(staff.isActive, true)),
        tx
          .select()
          .from(bookings)
          .where(and(eq(bookings.appointmentDate, parsed.data.newDate), ne(bookings.id, b.id))),
      ]);

      const dayOfWeek = getDayOfWeekForDate(parsed.data.newDate);
      const wh = hoursRows.find((h) => h.dayOfWeek === dayOfWeek);
      if (blockedRows.length > 0 || !wh || wh.isClosed) {
        return { error: 'Selected date is unavailable or clinic is closed.', status: 409 as const };
      }

      const slots = computeAvailableSlots({
        dateStr: parsed.data.newDate,
        durationMinutes: b.durationMinutes,
        slotIntervalMinutes: settings.slotIntervalMinutes,
        workingHour: wh,
        isBlockedDate: false,
        existingBookings: dayBookings,
        selectedStaffId: b.staffId,
        timezone: settings.timezone,
        activeStaffCount: Math.max(1, staffRows.length),
      });

      const slot = slots.find((s) => s.startTime === parsed.data.newStartTime);
      if (!slot) {
        return { error: 'That time slot is no longer available.', status: 409 as const };
      }

      const previousSlot = `${b.appointmentDate} ${b.startTime}`;
      const [updated] = await tx
        .update(bookings)
        .set({
          appointmentDate: parsed.data.newDate,
          startTime: slot.startTime,
          endTime: slot.endTime,
          rescheduledFrom: previousSlot,
          status: 'pending',
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, b.id))
        .returning();

      return {
        status: 200 as const,
        updated,
        serviceName: rows[0].serviceName,
        staffName: rows[0].staffName ?? null,
        settings,
      };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const [notifications, supabaseSync] = await Promise.all([
      dispatchBookingNotifications({
        bookingCode: result.updated.bookingCode,
        customerName: result.updated.customerName,
        customerEmail: result.updated.customerEmail,
        customerPhone: result.updated.customerPhone,
        serviceName: result.serviceName,
        staffName: result.staffName,
        appointmentDate: result.updated.appointmentDate,
        startTime: result.updated.startTime,
        endTime: result.updated.endTime,
        clinicName: result.settings.name,
        clinicAddress: `${result.settings.address}, ${result.settings.city} ${result.settings.postalCode}`,
        clinicPhone: result.settings.phoneMobile,
        event: 'reschedule',
        extraNote: `Moved from ${result.updated.rescheduledFrom}.`,
      }),
      syncAppointmentUpdateToSupabase(result.updated.bookingCode, {
        appointmentDate: result.updated.appointmentDate,
        startTime: result.updated.startTime,
        endTime: result.updated.endTime,
        status: result.updated.status,
        rescheduledFrom: result.updated.rescheduledFrom,
      }),
    ]);

    res.json({
      booking: {
        ...result.updated,
        serviceName: result.serviceName,
        staffName: result.staffName,
      },
      notifications: { ...notifications, supabase: supabaseSync },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to reschedule appointment.');
  }
});

app.post('/api/contact', async (req: Request, res: Response) => {
  try {
    await ensureSeededLazy();
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all required fields.' });
      return;
    }
    const [saved] = await db
      .insert(contactMessages)
      .values({
        name: parsed.data.name,
        email: normalizeEmail(parsed.data.email),
        phone: parsed.data.phone || '',
        subject: parsed.data.subject,
        message: parsed.data.message,
      })
      .returning();

    res.status(201).json({
      message: 'Thank you. Your inquiry has been received by the clinic desk.',
      id: saved.id,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to submit inquiry.');
  }
});

// ---------- AUTH PROFILE ----------

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.appUser });
});

// ---------- PROTECTED ADMIN ROUTES ----------

app.get('/api/admin/stats', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeededLazy();
    const [settingsRows, allBookings, unreadMsgs] = await Promise.all([
      db.select().from(businessSettings).limit(1),
      db.select().from(bookings),
      db.select().from(contactMessages).where(eq(contactMessages.isRead, false)),
    ]);

    const tz = settingsRows[0]?.timezone || 'Asia/Kolkata';
    const todayStr = getClinicTodayString(tz);

    const statusCounts = {
      pending: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
      rejected: 0,
    };
    let todayCount = 0;
    let recordedRevenueInr = 0;

    for (const b of allBookings) {
      if (b.appointmentDate === todayStr && b.status !== 'cancelled' && b.status !== 'rejected') {
        todayCount += 1;
      }
      if (b.status in statusCounts) {
        statusCounts[b.status as keyof typeof statusCounts] += 1;
      }
      if (b.status === 'completed' && b.priceSnapshotInr) {
        recordedRevenueInr += b.priceSnapshotInr;
      }
    }

    // Build last 7 days booking volume (upcoming + today window centered on clinic date)
    const recentDays: { date: string; bookings: number }[] = [];
    const baseMs = new Date(`${todayStr}T00:00:00Z`).getTime();
    for (let offset = -3; offset <= 3; offset += 1) {
      const dt = new Date(baseMs + offset * 86400_000);
      const iso = dt.toISOString().slice(0, 10);
      const countForDay = allBookings.filter(
        (b) => b.appointmentDate === iso && b.status !== 'cancelled' && b.status !== 'rejected',
      ).length;
      recentDays.push({ date: iso.slice(5), bookings: countForDay });
    }

    res.json({
      total: allBookings.length,
      today: todayCount,
      pending: statusCounts.pending,
      confirmed: statusCounts.confirmed,
      completed: statusCounts.completed,
      cancelled: statusCounts.cancelled,
      rejected: statusCounts.rejected,
      recordedRevenueInr,
      unreadMessages: unreadMsgs.length,
      statusBreakdown: [
        { name: 'Pending', count: statusCounts.pending, color: '#B45309' },
        { name: 'Confirmed', count: statusCounts.confirmed, color: '#1F4A42' },
        { name: 'Completed', count: statusCounts.completed, color: '#334155' },
        { name: 'Cancelled', count: statusCounts.cancelled, color: '#991B1B' },
        { name: 'Rejected', count: statusCounts.rejected, color: '#78716C' },
      ],
      recentDays,
      providerStatus: {
        ...getNotificationProviderStatus(),
        ...getSupabaseConfigStatus(),
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load dashboard statistics.');
  }
});

app.get('/api/admin/bookings', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeededLazy();
    const statusFilter = String(req.query['status'] || '').trim();
    const todayOnly = req.query['today'] === 'true';
    const search = String(req.query['search'] || '').trim().toLowerCase();

    const [settings] = await db.select().from(businessSettings).limit(1);
    const todayStr = getClinicTodayString(settings.timezone);

    const rows = await db
      .select({
        booking: bookings,
        serviceName: services.name,
        staffName: staff.name,
      })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(staff, eq(bookings.staffId, staff.id))
      .orderBy(desc(bookings.appointmentDate), desc(bookings.startTime), desc(bookings.id));

    const filtered = rows
      .filter(({ booking: b }) => {
        if (todayOnly && b.appointmentDate !== todayStr) return false;
        if (statusFilter && statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (search) {
          const hay = `${b.bookingCode} ${b.customerName} ${b.customerEmail} ${b.customerPhone}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map(({ booking, serviceName, staffName }) => ({
        ...booking,
        serviceName,
        staffName,
      }));

    res.json({ bookings: filtered, today: todayStr });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load appointments.');
  }
});

app.patch('/api/admin/bookings/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const parsed = adminUpdateBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
      return;
    }
    const input = parsed.data;

    const result = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({
          booking: bookings,
          serviceName: services.name,
        })
        .from(bookings)
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .where(eq(bookings.id, id))
        .limit(1);

      if (existingRows.length === 0) {
        return { error: 'Booking not found.', status: 404 as const };
      }

      const current = existingRows[0].booking;
      const targetDate = input.appointmentDate ?? current.appointmentDate;
      const targetStart = input.startTime ?? current.startTime;
      const targetStaffId = input.staffId !== undefined ? input.staffId : current.staffId;
      const isTimeChange = targetDate !== current.appointmentDate || targetStart !== current.startTime;

      let endTime = current.endTime;
      if (isTimeChange || targetStaffId !== current.staffId) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${dateLockKey(targetDate)})`);
        const startMins = timeToMinutes(targetStart);
        if (startMins < 0) {
          return { error: 'Invalid start time.', status: 400 as const };
        }
        const endMins = startMins + current.durationMinutes;
        endTime = minutesToTime(endMins);

        const dayBookings = await tx
          .select()
          .from(bookings)
          .where(and(eq(bookings.appointmentDate, targetDate), ne(bookings.id, current.id)));

        const conflict = dayBookings.some((other) => {
          if (other.status === 'cancelled' || other.status === 'rejected') return false;
          const oStart = timeToMinutes(other.startTime);
          const oEnd = timeToMinutes(other.endTime);
          if (!intervalsOverlap(startMins, endMins, oStart, oEnd)) return false;
          if (targetStaffId === null || other.staffId === null) return true;
          return other.staffId === targetStaffId;
        });

        if (conflict) {
          return { error: 'Selected date/time conflicts with another appointment.', status: 409 as const };
        }
      }

      const [updated] = await tx
        .update(bookings)
        .set({
          status: input.status ?? current.status,
          appointmentDate: targetDate,
          startTime: targetStart,
          endTime,
          staffId: targetStaffId,
          cancellationReason: input.cancellationReason ?? current.cancellationReason,
          notes: input.notes ?? current.notes,
          rescheduledFrom: isTimeChange ? `${current.appointmentDate} ${current.startTime}` : current.rescheduledFrom,
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, id))
        .returning();

      const staffRow = updated.staffId
        ? (await tx.select().from(staff).where(eq(staff.id, updated.staffId)).limit(1))[0] || null
        : null;
      const [settings] = await tx.select().from(businessSettings).limit(1);

      return {
        status: 200 as const,
        updated,
        serviceName: existingRows[0].serviceName,
        staffName: staffRow?.name ?? null,
        settings,
        isTimeChange,
        previousStatus: current.status,
      };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    let notifications = null;
    if (input.notify) {
      let event: 'confirmation' | 'cancellation' | 'reschedule' | null = null;
      if (result.isTimeChange) event = 'reschedule';
      else if (result.updated.status === 'confirmed' && result.previousStatus !== 'confirmed') event = 'confirmation';
      else if (
        (result.updated.status === 'cancelled' || result.updated.status === 'rejected') &&
        result.previousStatus !== result.updated.status
      ) {
        event = 'cancellation';
      }

      if (event) {
        notifications = await dispatchBookingNotifications({
          bookingCode: result.updated.bookingCode,
          customerName: result.updated.customerName,
          customerEmail: result.updated.customerEmail,
          customerPhone: result.updated.customerPhone,
          serviceName: result.serviceName,
          staffName: result.staffName,
          appointmentDate: result.updated.appointmentDate,
          startTime: result.updated.startTime,
          endTime: result.updated.endTime,
          clinicName: result.settings.name,
          clinicAddress: `${result.settings.address}, ${result.settings.city} ${result.settings.postalCode}`,
          clinicPhone: result.settings.phoneMobile,
          event,
          extraNote: result.updated.status === 'confirmed' ? 'Your appointment is confirmed.' : result.updated.cancellationReason,
        });
      }
    }

    const supabaseSync = await syncAppointmentUpdateToSupabase(result.updated.bookingCode, {
      status: result.updated.status,
      appointmentDate: result.updated.appointmentDate,
      startTime: result.updated.startTime,
      endTime: result.updated.endTime,
      staffName: result.staffName,
      notes: result.updated.notes,
      cancellationReason: result.updated.cancellationReason,
      rescheduledFrom: result.updated.rescheduledFrom,
    });

    res.json({
      booking: {
        ...result.updated,
        serviceName: result.serviceName,
        staffName: result.staffName,
      },
      notifications: notifications ? { ...notifications, supabase: supabaseSync } : { supabase: supabaseSync },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update appointment.');
  }
});

app.post('/api/admin/bookings/:id/remind', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const rows = await db
      .select({
        booking: bookings,
        serviceName: services.name,
        staffName: staff.name,
      })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .leftJoin(staff, eq(bookings.staffId, staff.id))
      .where(eq(bookings.id, id))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const [settings] = await db.select().from(businessSettings).limit(1);
    const b = rows[0].booking;

    const notifications = await dispatchBookingNotifications({
      bookingCode: b.bookingCode,
      customerName: b.customerName,
      customerEmail: b.customerEmail,
      customerPhone: b.customerPhone,
      serviceName: rows[0].serviceName,
      staffName: rows[0].staffName ?? null,
      appointmentDate: b.appointmentDate,
      startTime: b.startTime,
      endTime: b.endTime,
      clinicName: settings.name,
      clinicAddress: `${settings.address}, ${settings.city} ${settings.postalCode}`,
      clinicPhone: settings.phoneMobile,
      event: 'reminder',
    });

    res.json({ notifications });
  } catch (err) {
    handleRouteError(res, err, 'Failed to trigger reminder.');
  }
});

app.get('/api/admin/customers', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const allBookings = await db
      .select()
      .from(bookings)
      .orderBy(desc(bookings.appointmentDate), desc(bookings.id));

    const map: Record<
      string,
      {
        email: string;
        name: string;
        phone: string;
        totalVisits: number;
        completedVisits: number;
        lastDate: string;
      }
    > = {};

    for (const b of allBookings) {
      const key = b.customerEmail.toLowerCase();
      if (!map[key]) {
        map[key] = {
          email: b.customerEmail,
          name: b.customerName,
          phone: b.customerPhone,
          totalVisits: 0,
          completedVisits: 0,
          lastDate: b.appointmentDate,
        };
      }
      map[key].totalVisits += 1;
      if (b.status === 'completed') map[key].completedVisits += 1;
      if (b.appointmentDate > map[key].lastDate) map[key].lastDate = b.appointmentDate;
    }

    const customers = Object.values(map).sort((a, b) => b.lastDate.localeCompare(a.lastDate));
    res.json({ customers });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load customers.');
  }
});

// Services CRUD
app.get('/api/admin/services', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db.select().from(services).orderBy(asc(services.displayOrder), asc(services.id));
    res.json({ services: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load services.');
  }
});

app.post('/api/admin/services', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = serviceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid service data.' });
      return;
    }
    const d = parsed.data;
    const priceLabel =
      d.priceInr !== null && d.priceInr !== undefined
        ? `₹${d.priceInr.toLocaleString('en-IN')}`
        : d.priceLabel || 'Price on consultation';

    const [created] = await db
      .insert(services)
      .values({
        name: d.name,
        category: d.category,
        description: d.description,
        priceInr: d.priceInr ?? null,
        priceLabel,
        durationMinutes: d.durationMinutes,
        imageUrl: d.imageUrl || '',
        isFeatured: d.isFeatured,
        isActive: d.isActive,
        displayOrder: d.displayOrder,
      })
      .returning();

    res.status(201).json({ service: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to create service.');
  }
});

app.put('/api/admin/services/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const parsed = serviceSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid service update data.' });
      return;
    }
    const d = parsed.data;
    const priceLabel =
      d.priceInr !== null && d.priceInr !== undefined
        ? `₹${d.priceInr.toLocaleString('en-IN')}`
        : d.priceLabel || 'Price on consultation';

    const [updated] = await db
      .update(services)
      .set({
        name: d.name,
        category: d.category,
        description: d.description,
        priceInr: d.priceInr ?? null,
        priceLabel,
        durationMinutes: d.durationMinutes,
        imageUrl: d.imageUrl || '',
        isFeatured: d.isFeatured,
        isActive: d.isActive,
        displayOrder: d.displayOrder,
        updatedAt: new Date(),
      })
      .where(eq(services.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    res.json({ service: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update service.');
  }
});

app.delete('/api/admin/services/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid service ID.' });
      return;
    }
    const linked = await db.select().from(bookings).where(eq(bookings.serviceId, id)).limit(1);
    if (linked.length > 0) {
      // Soft-deactivate to preserve appointment history integrity
      await db.update(services).set({ isActive: false, updatedAt: new Date() }).where(eq(services.id, id));
      res.json({ deleted: false, deactivated: true, message: 'Service has existing bookings, so it was deactivated instead of deleted.' });
      return;
    }
    await db.delete(services).where(eq(services.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete service.');
  }
});

// Staff CRUD
app.get('/api/admin/staff', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db.select().from(staff).orderBy(asc(staff.displayOrder), asc(staff.id));
    res.json({ staff: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load staff members.');
  }
});

app.post('/api/admin/staff', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = staffSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid staff details.' });
      return;
    }
    const [created] = await db.insert(staff).values(parsed.data).returning();
    res.status(201).json({ staffMember: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to add staff member.');
  }
});

app.put('/api/admin/staff/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const parsed = staffSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid staff update payload.' });
      return;
    }
    const [updated] = await db.update(staff).set(parsed.data).where(eq(staff.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    res.json({ staffMember: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update staff member.');
  }
});

app.delete('/api/admin/staff/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid staff ID.' });
      return;
    }
    await db.delete(staff).where(eq(staff.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to remove staff member.');
  }
});

// Working hours & blocked dates
app.put('/api/admin/working-hours', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = workingHoursSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid working hours format.' });
      return;
    }

    for (const h of parsed.data.hours) {
      await db
        .update(workingHours)
        .set({
          isClosed: h.isClosed,
          morningStart: h.morningStart,
          morningEnd: h.morningEnd,
          eveningStart: h.eveningStart,
          eveningEnd: h.eveningEnd,
        })
        .where(eq(workingHours.dayOfWeek, h.dayOfWeek));
    }

    const updated = await db.select().from(workingHours).orderBy(asc(workingHours.dayOfWeek));
    res.json({ workingHours: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update working hours.');
  }
});

app.get('/api/admin/blocked-dates', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db.select().from(blockedDates).orderBy(asc(blockedDates.date));
    res.json({ blockedDates: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load blocked dates.');
  }
});

app.post('/api/admin/blocked-dates', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = blockedDateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid blocked date.' });
      return;
    }
    const [created] = await db
      .insert(blockedDates)
      .values(parsed.data)
      .onConflictDoUpdate({
        target: blockedDates.date,
        set: { reason: parsed.data.reason },
      })
      .returning();
    res.status(201).json({ blockedDate: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to block date.');
  }
});

app.delete('/api/admin/blocked-dates/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid blocked date ID.' });
      return;
    }
    await db.delete(blockedDates).where(eq(blockedDates.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to unblock date.');
  }
});

// Business settings
app.put('/api/admin/settings', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid business information.' });
      return;
    }
    const [updated] = await db
      .update(businessSettings)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(businessSettings.id, 1))
      .returning();
    res.json({ settings: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update business settings.');
  }
});

// Gallery CRUD
app.get('/api/admin/gallery', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db.select().from(galleryImages).orderBy(asc(galleryImages.displayOrder), asc(galleryImages.id));
    res.json({ gallery: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load gallery.');
  }
});

app.post('/api/admin/gallery', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = gallerySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid image entry.' });
      return;
    }
    const [created] = await db.insert(galleryImages).values(parsed.data).returning();
    res.status(201).json({ image: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to add photograph.');
  }
});

app.put('/api/admin/gallery/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const parsed = gallerySchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid gallery update payload.' });
      return;
    }
    const [updated] = await db
      .update(galleryImages)
      .set(parsed.data)
      .where(eq(galleryImages.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.json({ image: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update photograph.');
  }
});

app.delete('/api/admin/gallery/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid image ID.' });
      return;
    }
    await db.delete(galleryImages).where(eq(galleryImages.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete photograph.');
  }
});

// Testimonials CRUD
app.get('/api/admin/testimonials', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(testimonials)
      .orderBy(asc(testimonials.displayOrder), asc(testimonials.id));
    res.json({ testimonials: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load testimonials.');
  }
});

app.post('/api/admin/testimonials', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = testimonialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid testimonial.' });
      return;
    }
    const [created] = await db.insert(testimonials).values(parsed.data).returning();
    res.status(201).json({ testimonial: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to add testimonial.');
  }
});

app.put('/api/admin/testimonials/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const parsed = testimonialSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid testimonial update.' });
      return;
    }
    const [updated] = await db
      .update(testimonials)
      .set(parsed.data)
      .where(eq(testimonials.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Testimonial not found.' });
      return;
    }
    res.json({ testimonial: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update testimonial.');
  }
});

app.delete('/api/admin/testimonials/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid testimonial ID.' });
      return;
    }
    await db.delete(testimonials).where(eq(testimonials.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete testimonial.');
  }
});

// Messages & notification logs
app.get('/api/admin/messages', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
    res.json({ messages: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load messages.');
  }
});

app.patch('/api/admin/messages/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const isRead = Boolean(req.body?.isRead);
    const [updated] = await db
      .update(contactMessages)
      .set({ isRead })
      .where(eq(contactMessages.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    res.json({ message: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update message.');
  }
});

app.delete('/api/admin/messages/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(contactMessages).where(eq(contactMessages.id, id));
    res.json({ deleted: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete message.');
  }
});

app.get('/api/admin/notifications', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notificationLogs)
      .orderBy(desc(notificationLogs.createdAt))
      .limit(100);
    res.json({
      logs: rows,
      providerStatus: {
        ...getNotificationProviderStatus(),
        ...getSupabaseConfigStatus(),
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load notification history.');
  }
});

app.post('/api/admin/supabase/test', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const result = await testSupabaseConnection();
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    handleRouteError(res, err, 'Failed to verify Supabase connection.');
  }
});

// Unknown API routes return clean JSON 404
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// ---------- VITE DEV MIDDLEWARE / PROD STATIC ----------

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  const port = Number(process.env['PORT'] || 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Smile Architect server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
