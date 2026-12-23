import { useMemo, useState } from 'react';
import { ArrowRight, Clock } from 'lucide-react';
import type { ServiceItem } from '../types.ts';
import SafeImage from './SafeImage.tsx';
import { formatInr } from '../lib/format.ts';

interface ServicesPageProps {
  services: ServiceItem[];
  onBookService: (serviceId: number) => void;
}

export default function ServicesPage({ services, onBookService }: ServicesPageProps) {
  const [selectedCategory, setSelectedCategory] = useState('All');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(services.map((s) => s.category)));
    return ['All', ...unique];
  }, [services]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'All') return services;
    return services.filter((s) => s.category === selectedCategory);
  }, [services, selectedCategory]);

  return (
    <div className="view-enter max-w-[1200px] mx-auto px-5 md:px-8 py-14 md:py-20 space-y-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E5E0D6] pb-10">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-medium tracking-wider text-[#767E79]">Services &amp; Treatments</p>
          <h1 className="font-display text-[clamp(2.3rem,4vw,3.5rem)] font-medium leading-[1.08] text-[#1C2120] [text-wrap:balance]">
            Multi-specialty dental care under one calm roof
          </h1>
          <p className="text-sm md:text-base text-[#58605C] leading-relaxed">
            Consultation fee is clearly listed where publicly standardized. Customized treatment pricing (aligners, implants, laser procedures) is confirmed transparently following clinical evaluation.
          </p>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter services by category">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#1F4A42] text-white border-[#1F4A42]'
                  : 'bg-white text-[#58605C] border-[#E5E0D6] hover:border-[#1C2120] hover:text-[#1C2120]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[#E5E0D6] bg-white p-12 text-center">
          <p className="text-sm text-[#58605C]">No services found in this category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((svc) => (
            <article
              key={svc.id}
              className="border border-[#E5E0D6] bg-white flex flex-col justify-between overflow-hidden group"
            >
              <div className="h-48 overflow-hidden bg-[#F2EFE9] border-b border-[#E5E0D6]">
                <SafeImage
                  src={svc.imageUrl}
                  alt={svc.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  fallbackTitle={svc.name}
                />
              </div>
              <div className="p-6 flex flex-col flex-1 justify-between gap-6">
                <div className="space-y-2.5">
                  <p className="text-xs text-[#767E79]">{svc.category}</p>
                  <h2 className="font-display text-2xl text-[#1C2120] leading-snug">{svc.name}</h2>
                  <p className="text-sm text-[#58605C] leading-relaxed">{svc.description}</p>
                </div>

                <div className="pt-4 border-t border-[#E5E0D6] space-y-4">
                  <div className="flex items-center justify-between text-xs text-[#58605C] tabular-nums">
                    <span className="font-medium text-[#1C2120] text-sm">
                      {formatInr(svc.priceInr, svc.priceLabel)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#767E79]" />
                      {svc.durationMinutes} min
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookService(svc.id)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Book Now
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
