import { ArrowRight, ExternalLink, MapPin, Phone, Star } from 'lucide-react';
import type {
  AppRoute,
  BusinessSettings,
  GalleryImage,
  ServiceItem,
  StaffMember,
  TestimonialItem,
  WorkingHour,
} from '../types.ts';
import SafeImage from './SafeImage.tsx';
import ClinicMap from './ClinicMap.tsx';
import { formatInr, formatTime12h } from '../lib/format.ts';

interface HomePageProps {
  settings: BusinessSettings;
  workingHours: WorkingHour[];
  services: ServiceItem[];
  gallery: GalleryImage[];
  testimonials: TestimonialItem[];
  staff: StaffMember[];
  onNavigate: (route: AppRoute) => void;
  onBookService: (serviceId: number) => void;
}

export default function HomePage({
  settings,
  workingHours,
  services,
  gallery,
  testimonials,
  staff,
  onNavigate,
  onBookService,
}: HomePageProps) {
  const featuredServices = services.filter((s) => s.isFeatured).slice(0, 4);
  const displayServices = featuredServices.length > 0 ? featuredServices : services.slice(0, 4);
  const heroImage = gallery[0]?.imageUrl || '/src/assets/images/hero_dental_suite_1797999456847.jpg';
  const loungeImage = gallery[1]?.imageUrl || '/src/assets/images/clinic_lounge_1797999459376.jpg';
  const principal = staff[0];
  const sampleOpen = workingHours.find((h) => !h.isClosed);

  let parsedValues: { title: string; description: string }[] = [];
  try {
    parsedValues = JSON.parse(settings.valuesText);
  } catch {
    parsedValues = [];
  }

  return (
    <div className="view-enter">
      {/* 1. HERO SECTION */}
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 pt-10 pb-14 md:pt-14 md:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Text column */}
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div className="space-y-6">
              <p className="text-xs font-medium tracking-wider text-[#58605C]">
                {settings.city}, {settings.state}
                <span className="mx-2 text-[#C8C2B5]" aria-hidden="true">·</span>
                {settings.category}
              </p>

              <h1 className="font-display text-[clamp(2.6rem,4.6vw,4.15rem)] leading-[1.06] font-medium text-[#1C2120] [text-wrap:balance]">
                Thoughtful orthodontic and laser dental care, built around comfort.
              </h1>

              <p className="text-base md:text-[17px] leading-[1.65] text-[#58605C] max-w-xl">
                {settings.description}
              </p>
            </div>

            <div className="pt-8 md:pt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/book')}
                className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] transition-colors cursor-pointer whitespace-nowrap"
              >
                Book Appointment
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/services')}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-medium text-[#1C2120] border border-[#D4CEC2] hover:border-[#1C2120] transition-colors cursor-pointer whitespace-nowrap"
              >
                Explore Services
              </button>
            </div>
          </div>

          {/* Hero visual */}
          <div className="lg:col-span-6 min-h-[340px] lg:min-h-[480px] border border-[#E5E0D6] overflow-hidden bg-[#F2EFE9]">
            <SafeImage
              src={heroImage}
              alt={`${settings.name} treatment suite`}
              className="w-full h-full lg:h-full object-cover"
              fallbackTitle={settings.name}
            />
          </div>
        </div>

        {/* Full-width clinic fact strip below hero split */}
        <div className="mt-12 md:mt-14 pt-7 border-t border-[#E5E0D6] grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <p className="text-xs text-[#767E79] mb-1">Public Rating</p>
            <p className="font-display text-2xl text-[#1C2120] tabular-nums inline-flex items-center gap-1.5">
              {settings.ratingText}
              <Star className="w-4 h-4 fill-[#9E7B4F] text-[#9E7B4F]" />
            </p>
            <p className="text-xs text-[#58605C] mt-0.5">{settings.reviewCountText}</p>
          </div>
          <div>
            <p className="text-xs text-[#767E79] mb-1">Principal Clinician</p>
            <p className="font-display text-2xl text-[#1C2120] leading-tight">
              {principal?.name || 'Dr. Girish P.V.'}
            </p>
            <p className="text-xs text-[#58605C] mt-0.5">
              {principal?.experience || '20+ years clinical experience'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#767E79] mb-1">Consultation Sessions</p>
            {sampleOpen ? (
              <p className="text-sm font-medium text-[#1C2120] tabular-nums mt-1 leading-snug">
                {formatTime12h(sampleOpen.morningStart)} – {formatTime12h(sampleOpen.morningEnd)}
                <br />
                {formatTime12h(sampleOpen.eveningStart)} – {formatTime12h(sampleOpen.eveningEnd)}
              </p>
            ) : (
              <p className="text-sm text-[#1C2120] mt-1">By appointment</p>
            )}
          </div>
          <div>
            <p className="text-xs text-[#767E79] mb-1">Location</p>
            <p className="text-sm font-medium text-[#1C2120] mt-1 leading-snug">
              2nd Block, Jayanagar
            </p>
            <p className="text-xs text-[#58605C] mt-0.5">{settings.landmark || 'Bengaluru 560011'}</p>
          </div>
        </div>
      </section>

      {/* 2. POPULAR SERVICES (Asymmetric Editorial Grid) */}
      <section className="bg-white border-y border-[#E5E0D6]">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-20 md:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="space-y-3 max-w-2xl">
              <p className="text-xs font-medium tracking-wider text-[#767E79]">Clinical Specialties</p>
              <h2 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120] [text-wrap:balance]">
                Core treatments led by digital precision and conservative care
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/services')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F4A42] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              View all {services.length} services
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {displayServices.map((svc, idx) => {
              const isWide = idx === 0 || idx === 3;
              return (
                <article
                  key={svc.id}
                  className={`${
                    isWide ? 'md:col-span-7' : 'md:col-span-5'
                  } group border border-[#E5E0D6] bg-[#FAF9F6] flex flex-col justify-between overflow-hidden`}
                >
                  <div className="h-56 overflow-hidden bg-[#F2EFE9] border-b border-[#E5E0D6]">
                    <SafeImage
                      src={svc.imageUrl}
                      alt={svc.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      fallbackTitle={svc.name}
                    />
                  </div>
                  <div className="p-6 md:p-7 flex flex-col flex-1 justify-between gap-5">
                    <div>
                      <div className="text-xs text-[#767E79] mb-2 tabular-nums">
                        <span>{String(idx + 1).padStart(2, '0')}. {svc.category}</span>
                        <span className="mx-2 text-[#C8C2B5]" aria-hidden="true">·</span>
                        <span>{svc.durationMinutes} min</span>
                        <span className="mx-2 text-[#C8C2B5]" aria-hidden="true">·</span>
                        <span>{formatInr(svc.priceInr, svc.priceLabel)}</span>
                      </div>
                      <h3 className="font-display text-2xl text-[#1C2120] leading-snug mb-2">
                        {svc.name}
                      </h3>
                      <p className="text-sm text-[#58605C] leading-relaxed">
                        {svc.description}
                      </p>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => onBookService(svc.id)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F4A42] hover:underline cursor-pointer"
                      >
                        Book this service
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. WHY CHOOSE US (Editorial Split) */}
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-20 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-5 min-h-[320px] border border-[#E5E0D6] overflow-hidden bg-[#F2EFE9]">
            <SafeImage
              src={loungeImage}
              alt={`${settings.name} reception lounge`}
              className="w-full h-full object-cover"
              fallbackTitle="Clinic Interior"
            />
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-medium tracking-wider text-[#767E79]">Why Choose Us</p>
              <h2 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120] [text-wrap:balance]">
                Let&apos;s smile inside and out — combining airway science with clinical calm
              </h2>
            </div>

            <div className="divide-y divide-[#E5E0D6] border-t border-b border-[#E5E0D6]">
              {parsedValues.map((val, i) => (
                <div key={val.title} className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4">
                  <div className="sm:col-span-5">
                    <p className="font-medium text-[#1C2120]">
                      <span className="font-mono text-xs text-[#9E7B4F] mr-2 tabular-nums">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {val.title}
                    </p>
                  </div>
                  <p className="sm:col-span-7 text-sm text-[#58605C] leading-relaxed">
                    {val.description}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <button
                type="button"
                onClick={() => onNavigate('/about')}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#1C2120] border-b border-[#1C2120] pb-1 hover:text-[#1F4A42] hover:border-[#1F4A42] transition-colors cursor-pointer"
              >
                Read our clinic story &amp; credentials
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. GALLERY PREVIEW */}
      {gallery.length > 0 && (
        <section className="bg-[#F2EFE9]/60 border-y border-[#E5E0D6]">
          <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium tracking-wider text-[#767E79] mb-2">Clinic Gallery</p>
                <h2 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120]">
                  Inside our calm clinical spaces
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/gallery')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F4A42] hover:underline cursor-pointer whitespace-nowrap"
              >
                Open full gallery
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {gallery.slice(0, 3).map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => onNavigate('/gallery')}
                  className="group text-left bg-white border border-[#E5E0D6] overflow-hidden cursor-pointer"
                >
                  <div className="h-56 overflow-hidden bg-[#E5E0D6]">
                    <SafeImage
                      src={img.imageUrl}
                      alt={img.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      fallbackTitle={img.title}
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-sm font-medium text-[#1C2120]">{img.title}</p>
                    <p className="text-xs text-[#767E79] mt-0.5">{img.category}</p>
                  </div>
                </button>
              ))}
            </div>
            {gallery.some((g) => g.isPlaceholder) && (
              <p className="text-xs text-[#767E79] mt-5">
                Representative architectural visuals shown — authentic clinic photographs can be uploaded anytime in the Admin Portal.
              </p>
            )}
          </div>
        </section>
      )}

      {/* 5. TESTIMONIALS / PATIENT FEEDBACK */}
      {testimonials.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-20 md:py-24">
          <div className="space-y-3 mb-12 max-w-2xl">
            <p className="text-xs font-medium tracking-wider text-[#767E79]">Patient Feedback</p>
            <h2 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120] [text-wrap:balance]">
              Consistent patient appreciation across orthodontics, clarity, and comfort
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {testimonials.slice(0, 3).map((t) => (
              <blockquote
                key={t.id}
                className="border border-[#E5E0D6] bg-white p-7 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-0.5 text-[#9E7B4F]" aria-label={`${t.rating} out of 5 stars`}>
                    {Array.from({ length: t.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm text-[#1C2120] leading-[1.7]">&ldquo;{t.quote}&rdquo;</p>
                </div>
                <footer className="pt-4 border-t border-[#E5E0D6] text-xs space-y-1">
                  <p className="font-medium text-[#1C2120]">{t.authorName}</p>
                  <p className="text-[#767E79]">
                    {t.treatment}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {t.source}
                  </p>
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {/* 6. LOCATION & HOURS */}
      <section className="bg-white border-t border-[#E5E0D6]">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between space-y-8">
              <div className="space-y-4">
                <p className="text-xs font-medium tracking-wider text-[#767E79]">Location &amp; Hours</p>
                <h2 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120]">
                  Visit us in Jayanagar
                </h2>
                <p className="text-sm text-[#58605C] leading-relaxed">
                  {settings.address}, {settings.city}, {settings.state} – {settings.postalCode}
                  {settings.landmark && <span className="block mt-1 text-[#767E79]">{settings.landmark}</span>}
                </p>
              </div>

              <div className="space-y-2 border-t border-[#E5E0D6] pt-6 text-sm tabular-nums">
                {workingHours.map((h) => (
                  <div key={h.dayOfWeek} className="flex items-center justify-between gap-4 py-1">
                    <span className="text-[#1C2120] font-medium">{h.dayName}</span>
                    {h.isClosed ? (
                      <span className="text-[#767E79]">Closed</span>
                    ) : (
                      <span className="text-[#58605C] text-right">
                        {formatTime12h(h.morningStart)}–{formatTime12h(h.morningEnd)} · {formatTime12h(h.eveningStart)}–{formatTime12h(h.eveningEnd)}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a
                  href={settings.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] transition-colors whitespace-nowrap"
                >
                  <MapPin className="w-4 h-4" />
                  Get Directions
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={`tel:${settings.phoneMobile.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1C2120] border border-[#D4CEC2] hover:border-[#1C2120] transition-colors whitespace-nowrap tabular-nums"
                >
                  <Phone className="w-4 h-4" />
                  {settings.phoneMobile}
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 min-h-[380px]">
              <ClinicMap settings={settings} heightClass="h-full min-h-[380px]" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
