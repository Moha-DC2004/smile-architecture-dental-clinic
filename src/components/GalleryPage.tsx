import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { GalleryImage } from '../types.ts';
import SafeImage from './SafeImage.tsx';

interface GalleryPageProps {
  images: GalleryImage[];
}

export default function GalleryPage({ images }: GalleryPageProps) {
  const [category, setCategory] = useState('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const categories = useMemo(() => {
    return ['All', ...Array.from(new Set(images.map((img) => img.category)))];
  }, [images]);

  const filtered = useMemo(() => {
    if (category === 'All') return images;
    return images.filter((img) => img.category === category);
  }, [images, category]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % filtered.length));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + filtered.length) % filtered.length,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, filtered.length]);

  const activeImage = lightboxIndex !== null ? filtered[lightboxIndex] : null;

  return (
    <div className="view-enter max-w-[1200px] mx-auto px-5 md:px-8 py-14 md:py-20 space-y-10">
      <div className="space-y-3 max-w-2xl border-b border-[#E5E0D6] pb-8">
        <p className="text-xs font-medium tracking-wider text-[#767E79]">Clinic Gallery</p>
        <h1 className="font-display text-[clamp(2.3rem,4vw,3.5rem)] font-medium leading-[1.08] text-[#1C2120]">
          Spaces designed for clinical clarity and calm
        </h1>
        {images.some((i) => i.isPlaceholder) && (
          <p className="text-sm text-[#58605C]">
            Items marked as representative visuals are architectural editorial illustrations. Authentic clinic photographs can be uploaded anytime in the Admin Portal.
          </p>
        )}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter gallery by category">
        {categories.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCategory(cat);
                setLightboxIndex(null);
              }}
              className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#1F4A42] text-white border-[#1F4A42]'
                  : 'bg-white text-[#58605C] border-[#E5E0D6] hover:border-[#1C2120]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[#E5E0D6] bg-white p-12 text-center">
          <p className="text-sm text-[#58605C]">No photographs in this category yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="group text-left bg-white border border-[#E5E0D6] overflow-hidden cursor-pointer flex flex-col"
            >
              <div className="h-64 w-full overflow-hidden bg-[#F2EFE9]">
                <SafeImage
                  src={img.imageUrl}
                  alt={img.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  fallbackTitle={img.title}
                />
              </div>
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#767E79]">
                  {img.category}
                  {img.isPlaceholder && (
                    <>
                      <span className="mx-1.5 text-[#C8C2B5]" aria-hidden="true">·</span>
                      <span>Representative Visual</span>
                    </>
                  )}
                </p>
                <p className="font-display text-xl text-[#1C2120]">{img.title}</p>
                {img.caption && <p className="text-xs text-[#58605C] leading-relaxed">{img.caption}</p>}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {activeImage && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#141716]/95 flex items-center justify-center p-4 md:p-10"
          role="dialog"
          aria-modal="true"
          aria-label={activeImage.title}
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute top-5 right-5 w-11 h-11 flex items-center justify-center text-white border border-white/25 hover:bg-white/10 cursor-pointer"
            aria-label="Close full-screen viewer"
          >
            <X className="w-5 h-5" />
          </button>

          {filtered.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex - 1 + filtered.length) % filtered.length);
                }}
                className="absolute left-4 md:left-8 w-11 h-11 flex items-center justify-center text-white border border-white/25 hover:bg-white/10 cursor-pointer"
                aria-label="Previous image"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % filtered.length);
                }}
                className="absolute right-4 md:right-8 w-11 h-11 flex items-center justify-center text-white border border-white/25 hover:bg-white/10 cursor-pointer"
                aria-label="Next image"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            className="max-w-4xl w-full flex flex-col items-center gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <SafeImage
              src={activeImage.imageUrl}
              alt={activeImage.title}
              className="max-h-[75vh] w-auto object-contain border border-white/10"
              fallbackTitle={activeImage.title}
            />
            <div className="text-center text-white space-y-1 max-w-xl">
              <p className="font-display text-2xl">{activeImage.title}</p>
              <p className="text-xs text-[#C8C2B5]">
                {activeImage.category}
                {activeImage.caption && ` · ${activeImage.caption}`}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
