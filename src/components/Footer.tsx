import { ExternalLink, MapPin, MessageCircle, Phone } from 'lucide-react';
import type { AppRoute, BusinessSettings, WorkingHour } from '../types.ts';
import { buildWhatsAppHref, formatTime12h } from '../lib/format.ts';

interface FooterProps {
  settings: BusinessSettings;
  workingHours: WorkingHour[];
  onNavigate: (route: AppRoute) => void;
}

export default function Footer({ settings, workingHours, onNavigate }: FooterProps) {
  const sampleOpen = workingHours.find((h) => !h.isClosed);
  const closedDays = workingHours.filter((h) => h.isClosed).map((h) => h.dayName);

  const whatsappHref = buildWhatsAppHref(
    settings.whatsappNumber,
    `Hello ${settings.name}, I would like to inquire about an appointment.`,
  );

  return (
    <footer className="bg-[#1C2120] text-[#E8E4DC] border-t border-[#2E3533]">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-12 border-b border-white/10">
          {/* Brand Column */}
          <div className="md:col-span-4 space-y-4">
            <p className="font-display text-3xl text-white tracking-tight">{settings.name}</p>
            <p className="text-sm text-[#B7BDB9] leading-relaxed max-w-xs">
              {settings.tagline}. Serving families across Jayanagar and South Bengaluru.
            </p>
            <div className="flex items-center gap-4 pt-2 text-sm">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#D8D3C9] hover:text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
              <span className="text-white/20" aria-hidden="true">·</span>
              <a
                href={settings.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#D8D3C9] hover:text-white transition-colors"
              >
                <MapPin className="w-4 h-4" />
                Directions
                <ExternalLink className="w-3 h-3 opacity-70" />
              </a>
            </div>
          </div>

          {/* Navigation */}
          <div className="md:col-span-2 space-y-3">
            <p className="text-xs font-medium tracking-wider text-[#9FA6A2]">Explore</p>
            <ul className="space-y-2.5 text-sm text-[#D8D3C9]">
              {(
                [
                  ['Home', '/'],
                  ['About Clinic', '/about'],
                  ['Services', '/services'],
                  ['Gallery', '/gallery'],
                  ['Contact', '/contact'],
                ] as [string, AppRoute][]
              ).map(([label, route]) => (
                <li key={route}>
                  <button
                    type="button"
                    onClick={() => onNavigate(route)}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Patients */}
          <div className="md:col-span-2 space-y-3">
            <p className="text-xs font-medium tracking-wider text-[#9FA6A2]">Patients</p>
            <ul className="space-y-2.5 text-sm text-[#D8D3C9]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/book')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Book Appointment
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/manage')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Manage Booking
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Admin Portal
                </button>
              </li>
            </ul>
          </div>

          {/* Contact & Hours */}
          <div className="md:col-span-4 space-y-3">
            <p className="text-xs font-medium tracking-wider text-[#9FA6A2]">Visit & Hours</p>
            <p className="text-sm text-[#D8D3C9] leading-relaxed">
              {settings.address}, {settings.city}, {settings.state} {settings.postalCode}
            </p>
            <div className="text-sm text-[#B7BDB9] space-y-1 tabular-nums">
              {sampleOpen && (
                <p>
                  Mon – Sat: {formatTime12h(sampleOpen.morningStart)} – {formatTime12h(sampleOpen.morningEnd)} &amp;{' '}
                  {formatTime12h(sampleOpen.eveningStart)} – {formatTime12h(sampleOpen.eveningEnd)}
                </p>
              )}
              {closedDays.length > 0 && <p>Closed: {closedDays.join(', ')}</p>}
            </div>
            <div className="pt-1 space-y-1 text-sm tabular-nums">
              <a
                href={`tel:${settings.phoneMobile.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-2 text-[#D8D3C9] hover:text-white transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                {settings.phoneMobile}
              </a>
              {settings.email && (
                <p>
                  <a
                    href={`mailto:${settings.email}`}
                    className="text-[#B7BDB9] hover:text-white transition-colors"
                  >
                    {settings.email}
                  </a>
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#9FA6A2]">
          <p>© {new Date().getFullYear()} {settings.name}. All rights reserved.</p>
          <p>Jayanagar, Bengaluru · Google Maps Terms Apply</p>
        </div>
      </div>
    </footer>
  );
}
