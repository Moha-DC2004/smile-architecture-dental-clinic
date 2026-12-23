import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppRoute } from '../types.ts';

interface HeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: { label: string; route: AppRoute }[] = [
  { label: 'Home', route: '/' },
  { label: 'About', route: '/about' },
  { label: 'Services', route: '/services' },
  { label: 'Gallery', route: '/gallery' },
  { label: 'Contact', route: '/contact' },
];

export default function Header({ currentRoute, onNavigate }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E5E0D6]">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 h-16 md:h-20 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line display wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="font-display text-2xl md:text-[26px] font-semibold tracking-tight text-[#1C2120] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Smile Architect
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#58605C]"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:text-[#1C2120] ${
                  active ? 'text-[#1C2120]' : ''
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[1px] h-[1.5px] bg-[#1F4A42]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('/book')}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Book Visit
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#1C2120] border border-[#E5E0D6] cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E5E0D6] bg-[#FAF9F6] px-5 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`block w-full text-left py-3 px-2 text-base font-medium border-b border-[#E5E0D6]/60 ${
                  active ? 'text-[#1F4A42]' : 'text-[#1C2120]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleNav('/manage')}
            className="block w-full text-left py-3 px-2 text-base text-[#58605C] border-b border-[#E5E0D6]/60"
          >
            Manage Booking
          </button>
          <button
            type="button"
            onClick={() => handleNav('/admin')}
            className="block w-full text-left py-3 px-2 text-base text-[#58605C]"
          >
            Clinic Admin
          </button>
          <div className="pt-3">
            <button
              type="button"
              onClick={() => handleNav('/book')}
              className="w-full py-3 text-sm font-medium bg-[#1F4A42] text-white"
            >
              Book Visit
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
