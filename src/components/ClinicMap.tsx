import { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';
import type { BusinessSettings } from '../types.ts';

interface ClinicMapProps {
  settings: BusinessSettings;
  heightClass?: string;
}

export default function ClinicMap({ settings, heightClass = 'h-[360px]' }: ClinicMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const lat = Number(settings.latitude) || 12.9395216;
  const lng = Number(settings.longitude) || 77.5817241;
  const position = { lat, lng };
  const [infoOpen, setInfoOpen] = useState(true);

  if (!apiKey) {
    return (
      <div
        className={`${heightClass} w-full bg-[#F2EFE9] border border-[#E5E0D6] flex flex-col items-center justify-center p-8 text-center`}
      >
        <MapPin className="w-7 h-7 text-[#1F4A42] mb-3" strokeWidth={1.5} />
        <p className="font-display text-2xl text-[#1C2120] mb-1">{settings.name}</p>
        <p className="text-sm text-[#58605C] max-w-sm mb-5">
          {settings.address}, {settings.city} {settings.postalCode}
        </p>
        <a
          href={settings.googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] transition-colors whitespace-nowrap"
        >
          Open in Google Maps
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    );
  }

  return (
    <div className={`${heightClass} w-full border border-[#E5E0D6] overflow-hidden bg-[#F2EFE9] relative`}>
      <APIProvider apiKey={apiKey} language="en" region="IN">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={position}
          defaultZoom={16}
          gestureHandling="cooperative"
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={true}
          style={{ width: '100%', height: '100%' }}
        >
          <AdvancedMarker
            position={position}
            title={settings.name}
            onClick={() => setInfoOpen(true)}
          >
            <Pin background="#1F4A42" borderColor="#FFFFFF" glyphColor="#FAF9F6" />
          </AdvancedMarker>
          {infoOpen && (
            <InfoWindow
              position={position}
              onCloseClick={() => setInfoOpen(false)}
              headerDisabled
            >
              <div className="p-1 max-w-[230px] text-[#1C2120]">
                <p className="font-semibold text-sm leading-snug mb-1">{settings.name}</p>
                <p className="text-xs text-[#58605C] leading-relaxed mb-2">
                  {settings.address}, {settings.city} – {settings.postalCode}
                </p>
                <a
                  href={settings.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1F4A42] hover:underline"
                >
                  Get Directions
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
