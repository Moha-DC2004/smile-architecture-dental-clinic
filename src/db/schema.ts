import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull().default(''),
  role: text('role').notNull().default('customer'), // 'admin' | 'staff' | 'customer'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const businessSettings = pgTable('business_settings', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  tagline: text('tagline').notNull(),
  category: text('category').notNull(),
  address: text('address').notNull(),
  landmark: text('landmark').notNull().default(''),
  city: text('city').notNull(),
  state: text('state').notNull(),
  postalCode: text('postal_code').notNull(),
  country: text('country').notNull(),
  latitude: text('latitude').notNull(),
  longitude: text('longitude').notNull(),
  googleMapsUrl: text('google_maps_url').notNull(),
  phoneMobile: text('phone_mobile').notNull(),
  phoneLandline: text('phone_landline').notNull().default(''),
  phoneEmergency: text('phone_emergency').notNull().default(''),
  whatsappNumber: text('whatsapp_number').notNull(),
  email: text('email').notNull(),
  description: text('description').notNull(),
  aboutStory: text('about_story').notNull(),
  mission: text('mission').notNull(),
  valuesText: text('values_text').notNull(), // JSON array of { title, description }
  ratingText: text('rating_text').notNull().default('4.9'),
  reviewCountText: text('review_count_text').notNull().default('600+ verified listings'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  cancellationNoticeHours: integer('cancellation_notice_hours').notNull().default(24),
  bookingAdvanceDays: integer('booking_advance_days').notNull().default(60),
  slotIntervalMinutes: integer('slot_interval_minutes').notNull().default(30),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workingHours = pgTable('working_hours', {
  id: serial('id').primaryKey(),
  dayOfWeek: integer('day_of_week').notNull().unique(), // 0 = Sunday, 1 = Monday ... 6 = Saturday
  dayName: text('day_name').notNull(),
  isClosed: boolean('is_closed').notNull().default(false),
  morningStart: text('morning_start').notNull().default('10:30'),
  morningEnd: text('morning_end').notNull().default('13:00'),
  eveningStart: text('evening_start').notNull().default('16:30'),
  eveningEnd: text('evening_end').notNull().default('19:30'),
});

export const blockedDates = pgTable('blocked_dates', {
  id: serial('id').primaryKey(),
  date: text('date').notNull().unique(), // YYYY-MM-DD
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const staff = pgTable('staff', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  title: text('title').notNull(),
  specialty: text('specialty').notNull(),
  bio: text('bio').notNull(),
  experience: text('experience').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  priceInr: integer('price_inr'), // Nullable when pricing is determined on consultation
  priceLabel: text('price_label').notNull().default('Price on consultation'),
  durationMinutes: integer('duration_minutes').notNull().default(30),
  imageUrl: text('image_url').notNull().default(''),
  isFeatured: boolean('is_featured').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  bookingCode: text('booking_code').notNull().unique(),
  serviceId: integer('service_id')
    .references(() => services.id, { onDelete: 'restrict' })
    .notNull(),
  staffId: integer('staff_id').references(() => staff.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  customerEmail: text('customer_email').notNull(),
  appointmentDate: text('appointment_date').notNull(), // YYYY-MM-DD
  startTime: text('start_time').notNull(), // HH:MM (24-hour, clinic timezone)
  endTime: text('end_time').notNull(), // HH:MM (24-hour, clinic timezone)
  durationMinutes: integer('duration_minutes').notNull(),
  priceSnapshotInr: integer('price_snapshot_inr'),
  status: text('status').notNull().default('pending'), // 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected'
  notes: text('notes').notNull().default(''),
  cancellationReason: text('cancellation_reason').notNull().default(''),
  rescheduledFrom: text('rescheduled_from').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const galleryImages = pgTable('gallery_images', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  imageUrl: text('image_url').notNull(),
  caption: text('caption').notNull().default(''),
  isPlaceholder: boolean('is_placeholder').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  authorName: text('author_name').notNull(),
  treatment: text('treatment').notNull(),
  rating: integer('rating').notNull().default(5),
  quote: text('quote').notNull(),
  source: text('source').notNull().default('Verified Patient Feedback Summary'),
  isPlaceholder: boolean('is_placeholder').notNull().default(true),
  isVisible: boolean('is_visible').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull().default(''),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notificationLogs = pgTable('notification_logs', {
  id: serial('id').primaryKey(),
  bookingCode: text('booking_code').notNull(),
  channel: text('channel').notNull(), // 'email' | 'whatsapp'
  event: text('event').notNull(), // 'confirmation' | 'reminder' | 'cancellation' | 'reschedule'
  recipient: text('recipient').notNull(),
  status: text('status').notNull(), // 'sent' | 'not_configured' | 'failed'
  detail: text('detail').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bookingsRelations = relations(bookings, ({ one }) => ({
  service: one(services, {
    fields: [bookings.serviceId],
    references: [services.id],
  }),
  staffMember: one(staff, {
    fields: [bookings.staffId],
    references: [staff.id],
  }),
}));
