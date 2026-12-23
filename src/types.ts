export interface CoreValue {
  title: string;
  description: string;
}

export interface BusinessSettings {
  id: number;
  name: string;
  tagline: string;
  category: string;
  address: string;
  landmark: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  latitude: string;
  longitude: string;
  googleMapsUrl: string;
  phoneMobile: string;
  phoneLandline: string;
  phoneEmergency: string;
  whatsappNumber: string;
  email: string;
  description: string;
  aboutStory: string;
  mission: string;
  valuesText: string;
  ratingText: string;
  reviewCountText: string;
  timezone: string;
  cancellationNoticeHours: number;
  bookingAdvanceDays: number;
  slotIntervalMinutes: number;
  updatedAt?: string;
}

export interface WorkingHour {
  id: number;
  dayOfWeek: number;
  dayName: string;
  isClosed: boolean;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
}

export interface BlockedDate {
  id: number;
  date: string;
  reason: string;
  createdAt: string;
}

export interface StaffMember {
  id: number;
  name: string;
  title: string;
  specialty: string;
  bio: string;
  experience: string;
  isActive: boolean;
  displayOrder: number;
}

export interface ServiceItem {
  id: number;
  name: string;
  category: string;
  description: string;
  priceInr: number | null;
  priceLabel: string;
  durationMinutes: number;
  imageUrl: string;
  isFeatured: boolean;
  isActive: boolean;
  displayOrder: number;
}

export interface GalleryImage {
  id: number;
  title: string;
  category: string;
  imageUrl: string;
  caption: string;
  isPlaceholder: boolean;
  displayOrder: number;
}

export interface TestimonialItem {
  id: number;
  authorName: string;
  treatment: string;
  rating: number;
  quote: string;
  source: string;
  isPlaceholder: boolean;
  isVisible: boolean;
  displayOrder: number;
}

export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected';

export interface BookingRecord {
  id: number;
  bookingCode: string;
  serviceId: number;
  staffId: number | null;
  serviceName?: string;
  staffName?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  priceSnapshotInr: number | null;
  status: BookingStatus;
  notes: string;
  cancellationReason: string;
  rescheduledFrom: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  session: 'morning' | 'evening';
}

export interface ContactMessageRecord {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationLogRecord {
  id: number;
  bookingCode: string;
  channel: 'email' | 'whatsapp' | 'supabase';
  event: string;
  recipient: string;
  status: 'sent' | 'not_configured' | 'failed';
  detail: string;
  createdAt: string;
}

export interface SupabaseSyncStatus {
  status: 'synced' | 'not_configured' | 'failed';
  detail: string;
}

export interface NotificationStatus {
  email: { status: 'sent' | 'not_configured' | 'failed'; detail: string };
  whatsapp: { status: 'sent' | 'not_configured' | 'failed'; detail: string };
  supabase?: SupabaseSyncStatus;
}

export interface AdminStats {
  total: number;
  today: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  rejected: number;
  recordedRevenueInr: number;
  unreadMessages: number;
  statusBreakdown: { name: string; count: number; color: string }[];
  recentDays: { date: string; bookings: number }[];
  providerStatus: {
    emailConfigured: boolean;
    whatsappConfigured: boolean;
    supabaseConfigured: boolean;
    supabaseKeyMode: string;
    supabaseProjectHost: string | null;
  };
}

export interface ClinicBootstrap {
  settings: BusinessSettings;
  workingHours: WorkingHour[];
  blockedDates: BlockedDate[];
  staff: StaffMember[];
  services: ServiceItem[];
  gallery: GalleryImage[];
  testimonials: TestimonialItem[];
}

export interface AppUserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: string;
}

export type AppRoute =
  | '/'
  | '/about'
  | '/services'
  | '/book'
  | '/gallery'
  | '/contact'
  | '/manage'
  | '/admin';
