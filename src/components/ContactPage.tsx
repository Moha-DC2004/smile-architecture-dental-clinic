import { useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import type { BusinessSettings, WorkingHour } from '../types.ts';
import ClinicMap from './ClinicMap.tsx';
import { buildWhatsAppHref, formatTime12h } from '../lib/format.ts';

interface ContactPageProps {
  settings: BusinessSettings;
  workingHours: WorkingHour[];
}

export default function ContactPage({ settings, workingHours }: ContactPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const whatsappHref = buildWhatsAppHref(
    settings.whatsappNumber,
    `Hello ${settings.name}, I would like to get in touch regarding a consultation.`,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit inquiry.');
      } else {
        setSubmitted(true);
        setName('');
        setEmail('');
        setPhone('');
        setSubject('');
        setMessage('');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="view-enter max-w-[1200px] mx-auto px-5 md:px-8 py-14 md:py-20 space-y-16">
      <div className="space-y-3 max-w-2xl border-b border-[#E5E0D6] pb-8">
        <p className="text-xs font-medium tracking-wider text-[#767E79]">Contact &amp; Directions</p>
        <h1 className="font-display text-[clamp(2.3rem,4vw,3.5rem)] font-medium leading-[1.08] text-[#1C2120]">
          Reach our Jayanagar clinic desk
        </h1>
        <p className="text-sm md:text-base text-[#58605C]">
          Call us directly during consultation hours, message via WhatsApp, or send an inquiry below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Direct Info */}
        <div className="lg:col-span-5 space-y-8">
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#1F4A42] shrink-0 mt-0.5" strokeWidth={1.6} />
              <div className="space-y-1 text-sm">
                <p className="font-medium text-[#1C2120]">Clinic Address</p>
                <p className="text-[#58605C] leading-relaxed">
                  {settings.address}, {settings.city}, {settings.state} – {settings.postalCode}
                </p>
                {settings.landmark && <p className="text-xs text-[#767E79]">{settings.landmark}</p>}
                <a
                  href={settings.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F4A42] hover:underline pt-1"
                >
                  Get Directions on Google Maps
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-[#E5E0D6]">
              <Phone className="w-5 h-5 text-[#1F4A42] shrink-0 mt-0.5" strokeWidth={1.6} />
              <div className="space-y-1 text-sm tabular-nums">
                <p className="font-medium text-[#1C2120]">Telephone</p>
                <p>
                  <a href={`tel:${settings.phoneMobile.replace(/\s+/g, '')}`} className="text-[#58605C] hover:text-[#1C2120]">
                    Mobile: {settings.phoneMobile}
                  </a>
                </p>
                {settings.phoneLandline && (
                  <p>
                    <a href={`tel:${settings.phoneLandline.replace(/[^\d+]/g, '')}`} className="text-[#58605C] hover:text-[#1C2120]">
                      Landline: {settings.phoneLandline}
                    </a>
                  </p>
                )}
                {settings.phoneEmergency && (
                  <p>
                    <a href={`tel:${settings.phoneEmergency.replace(/\s+/g, '')}`} className="text-[#58605C] hover:text-[#1C2120]">
                      Emergency: {settings.phoneEmergency}
                    </a>
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-[#E5E0D6]">
              <MessageCircle className="w-5 h-5 text-[#1F4A42] shrink-0 mt-0.5" strokeWidth={1.6} />
              <div className="space-y-1 text-sm">
                <p className="font-medium text-[#1C2120]">WhatsApp</p>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1F4A42] hover:underline font-medium inline-flex items-center gap-1"
                >
                  Chat with {settings.name}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-[#E5E0D6]">
              <Mail className="w-5 h-5 text-[#1F4A42] shrink-0 mt-0.5" strokeWidth={1.6} />
              <div className="space-y-1 text-sm">
                <p className="font-medium text-[#1C2120]">Email</p>
                <a href={`mailto:${settings.email}`} className="text-[#58605C] hover:text-[#1C2120]">
                  {settings.email}
                </a>
              </div>
            </div>
          </div>

          {/* Hours table */}
          <div className="border border-[#E5E0D6] bg-white p-6 space-y-3">
            <p className="text-xs font-medium tracking-wider text-[#767E79]">Opening Hours (IST)</p>
            <div className="divide-y divide-[#E5E0D6] text-sm tabular-nums">
              {workingHours.map((h) => (
                <div key={h.dayOfWeek} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-medium text-[#1C2120]">{h.dayName}</span>
                  {h.isClosed ? (
                    <span className="text-[#767E79]">Closed</span>
                  ) : (
                    <span className="text-[#58605C] text-right">
                      {formatTime12h(h.morningStart)}–{formatTime12h(h.morningEnd)} &amp;{' '}
                      {formatTime12h(h.eveningStart)}–{formatTime12h(h.eveningEnd)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-7">
          <div className="border border-[#E5E0D6] bg-white p-7 md:p-10">
            <h2 className="font-display text-3xl text-[#1C2120] mb-2">Send an inquiry</h2>
            <p className="text-sm text-[#58605C] mb-8">
              Questions about clear aligners, laser treatments, or existing appointments are saved directly for our clinic desk.
            </p>

            {submitted ? (
              <div className="border border-[#1F4A42]/25 bg-[#1F4A42]/5 p-6 space-y-3">
                <div className="flex items-center gap-2 text-[#1F4A42] font-medium">
                  <CheckCircle2 className="w-5 h-5" />
                  Inquiry Received
                </div>
                <p className="text-sm text-[#58605C]">
                  Thank you for contacting {settings.name}. Our reception desk will respond using your email or phone number.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="text-sm font-medium text-[#1F4A42] hover:underline cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div className="p-3.5 text-sm text-red-900 bg-red-50 border border-red-200">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="c-name" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                      Full Name *
                    </label>
                    <input
                      id="c-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-phone" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                      Phone Number
                    </label>
                    <input
                      id="c-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
                      placeholder="+91 ..."
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="c-email" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                    Email Address *
                  </label>
                  <input
                    id="c-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
                    placeholder="you@example.com"
                  />
                </div>

                <div>
                  <label htmlFor="c-subject" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                    Subject *
                  </label>
                  <input
                    id="c-subject"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none"
                    placeholder="e.g., Clear aligners consultation"
                  />
                </div>

                <div>
                  <label htmlFor="c-message" className="block text-xs font-medium text-[#1C2120] mb-1.5">
                    Message *
                  </label>
                  <textarea
                    id="c-message"
                    rows={5}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D4CEC2] focus:border-[#1F4A42] outline-none resize-y"
                    placeholder="How can we help?"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-7 py-3 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? 'Sending...' : 'Send Inquiry'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Full-width Map */}
      <div>
        <ClinicMap settings={settings} heightClass="h-[420px]" />
      </div>
    </div>
  );
}
