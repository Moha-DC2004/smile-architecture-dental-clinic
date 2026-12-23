import { ArrowRight, Check } from 'lucide-react';
import type { AppRoute, BusinessSettings, GalleryImage, StaffMember } from '../types.ts';
import SafeImage from './SafeImage.tsx';

interface AboutPageProps {
  settings: BusinessSettings;
  staff: StaffMember[];
  gallery: GalleryImage[];
  onNavigate: (route: AppRoute) => void;
}

export default function AboutPage({ settings, staff, gallery, onNavigate }: AboutPageProps) {
  let values: { title: string; description: string }[] = [];
  try {
    values = JSON.parse(settings.valuesText);
  } catch {
    values = [];
  }

  const featureImage = gallery[1]?.imageUrl || gallery[0]?.imageUrl || '';

  return (
    <div className="view-enter max-w-[1200px] mx-auto px-5 md:px-8 py-14 md:py-20 space-y-20">
      {/* Intro Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-medium tracking-wider text-[#767E79]">About Our Practice</p>
          <h1 className="font-display text-[clamp(2.4rem,4vw,3.6rem)] font-medium leading-[1.08] text-[#1C2120] [text-wrap:balance]">
            Precision dentistry centered on airway health, function, and calm.
          </h1>
          <p className="text-base text-[#58605C] leading-[1.75] max-w-2xl">
            {settings.aboutStory}
          </p>
          <div className="pt-4 border-t border-[#E5E0D6]">
            <p className="text-xs font-medium tracking-wider text-[#767E79] mb-2">Our Mission</p>
            <p className="font-display text-2xl text-[#1C2120] leading-snug max-w-xl">
              &ldquo;{settings.mission}&rdquo;
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 min-h-[340px] border border-[#E5E0D6] overflow-hidden bg-[#F2EFE9]">
          <SafeImage
            src={featureImage}
            alt={settings.name}
            className="w-full h-full object-cover"
            fallbackTitle={settings.name}
          />
        </div>
      </section>

      {/* Core Values */}
      <section className="border-t border-[#E5E0D6] pt-16">
        <div className="mb-10">
          <p className="text-xs font-medium tracking-wider text-[#767E79] mb-2">Clinical Values</p>
          <h2 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120]">
            Principles behind every treatment plan
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {values.map((v, idx) => (
            <div key={v.title} className="border border-[#E5E0D6] bg-white p-7 space-y-3">
              <p className="font-mono text-xs text-[#9E7B4F] tabular-nums">
                {String(idx + 1).padStart(2, '0')}
              </p>
              <h3 className="font-display text-2xl text-[#1C2120]">{v.title}</h3>
              <p className="text-sm text-[#58605C] leading-relaxed">{v.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Clinical Team */}
      <section className="border-t border-[#E5E0D6] pt-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#767E79] mb-2">Clinical Leadership</p>
            <h2 className="font-display text-3xl md:text-4xl font-medium text-[#1C2120]">
              Meet our specialists
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {staff.map((member) => (
            <div
              key={member.id}
              className="border border-[#E5E0D6] bg-white p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <p className="text-xs text-[#767E79]">
                  {member.title}
                  {member.experience && (
                    <>
                      <span className="mx-2 text-[#C8C2B5]" aria-hidden="true">·</span>
                      <span>{member.experience}</span>
                    </>
                  )}
                </p>
                <h3 className="font-display text-3xl text-[#1C2120]">{member.name}</h3>
                <p className="text-sm font-medium text-[#1F4A42]">{member.specialty}</p>
                <p className="text-sm text-[#58605C] leading-relaxed pt-1">{member.bio}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('/book')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#1C2120] border-b border-[#1C2120] pb-1 hover:text-[#1F4A42] hover:border-[#1F4A42] transition-colors cursor-pointer"
                >
                  Schedule a consultation
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Why Patients Trust Us */}
      <section className="bg-white border border-[#E5E0D6] p-8 md:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-medium tracking-wider text-[#767E79]">Patient Trust</p>
            <h2 className="font-display text-3xl font-medium text-[#1C2120]">
              Why families choose {settings.name}
            </h2>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-[#58605C]">
            {[
              'Visual diagnoses explained clearly before treatment',
              'Digital 3D intraoral scanning and laser protocols',
              'Dedicated split morning & evening appointment hours',
              'Neuromuscular approach to TMJ and airway concerns',
              'Transparent consultation fee & tailored estimates',
              'Strict sterilization and hygiene standards',
            ].map((point) => (
              <div key={point} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#1F4A42] shrink-0 mt-0.5" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
