import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { AppRoute, ClinicBootstrap } from './types.ts';
import Header from './components/Header.tsx';
import Footer from './components/Footer.tsx';
import HomePage from './components/HomePage.tsx';
import AboutPage from './components/AboutPage.tsx';
import ServicesPage from './components/ServicesPage.tsx';
import BookingPage from './components/BookingPage.tsx';
import GalleryPage from './components/GalleryPage.tsx';
import ContactPage from './components/ContactPage.tsx';
import ManageBookingPage from './components/ManageBookingPage.tsx';
import AdminDashboard from './components/AdminDashboard.tsx';

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/about',
  '/services',
  '/book',
  '/gallery',
  '/contact',
  '/manage',
  '/admin',
];

function getInitialRoute(): AppRoute {
  const path = window.location.pathname as AppRoute;
  return VALID_ROUTES.includes(path) ? path : '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [preselectedServiceId, setPreselectedServiceId] = useState<number | null>(null);
  const [clinic, setClinic] = useState<ClinicBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Listen for Google Maps demo-key quota/auth notices at app root
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const loadClinic = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/clinic');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load clinic information.');
      setClinic(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to clinic server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClinic();
  }, [loadClinic]);

  useEffect(() => {
    const onPop = () => setRoute(getInitialRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBookService = useCallback(
    (serviceId: number) => {
      setPreselectedServiceId(serviceId);
      navigate('/book');
    },
    [navigate],
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center gap-2 text-sm text-[#58605C]">
        <Loader2 className="w-4 h-4 animate-spin text-[#1F4A42]" />
        Loading Smile Architect Dental Clinic...
      </div>
    );
  }

  if (loadError || !clinic) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
        <div className="max-w-md bg-white border border-[#E5E0D6] p-8 text-center space-y-4">
          <h1 className="font-display text-3xl text-[#1C2120]">Unable to load clinic details</h1>
          <p className="text-sm text-[#58605C]">{loadError || 'Please try again shortly.'}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadClinic();
            }}
            className="px-6 py-2.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1C2120]">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        currentRoute={route}
        onNavigate={(r) => {
          if (r === '/book') setPreselectedServiceId(null);
          navigate(r);
        }}
      />

      <main className="flex-1">
        {route === '/' && (
          <HomePage
            settings={clinic.settings}
            workingHours={clinic.workingHours}
            services={clinic.services}
            gallery={clinic.gallery}
            testimonials={clinic.testimonials}
            staff={clinic.staff}
            onNavigate={navigate}
            onBookService={handleBookService}
          />
        )}
        {route === '/about' && (
          <AboutPage
            settings={clinic.settings}
            staff={clinic.staff}
            gallery={clinic.gallery}
            onNavigate={navigate}
          />
        )}
        {route === '/services' && (
          <ServicesPage services={clinic.services} onBookService={handleBookService} />
        )}
        {route === '/book' && (
          <BookingPage
            settings={clinic.settings}
            workingHours={clinic.workingHours}
            blockedDates={clinic.blockedDates}
            services={clinic.services}
            staff={clinic.staff}
            initialServiceId={preselectedServiceId}
            onNavigate={navigate}
          />
        )}
        {route === '/gallery' && <GalleryPage images={clinic.gallery} />}
        {route === '/contact' && (
          <ContactPage settings={clinic.settings} workingHours={clinic.workingHours} />
        )}
        {route === '/manage' && <ManageBookingPage settings={clinic.settings} />}
        {route === '/admin' && (
          <AdminDashboard
            onClinicDataChanged={loadClinic}
            clinicSettings={clinic.settings}
          />
        )}
      </main>

      {route !== '/admin' && (
        <Footer
          settings={clinic.settings}
          workingHours={clinic.workingHours}
          onNavigate={navigate}
        />
      )}
    </div>
  );
}
