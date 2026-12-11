import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Search } from 'lucide-react';

interface KitchenLocation {
  id: string;
  name: string;
  address: string;
  hours: string;
  position: { lat: number; lng: number };
}

const LOCATIONS: KitchenLocation[] = [
  {
    id: 'jaipur-hq',
    name: 'Rana Aachar Heritage Kitchen & Tasting Room',
    address: 'B-42, Heritage Spice Courtyard, C-Scheme, Jaipur, Rajasthan 302001',
    hours: 'Mon–Sat · 9:30 AM – 7:30 PM',
    position: { lat: 26.9124, lng: 75.7873 },
  },
  {
    id: 'delhi-hub',
    name: 'Delhi NCR Dispatch & Pantry Counter',
    address: 'Block M-18, Greater Kailash Part 1, New Delhi 110048',
    hours: 'Tue–Sun · 10:30 AM – 8:00 PM',
    position: { lat: 28.5494, lng: 77.241 },
  },
  {
    id: 'mumbai-hub',
    name: 'Mumbai Bandra Tasting Shelf',
    address: 'Shop 4, Pali Mala Road, Bandra West, Mumbai 400050',
    hours: 'Tue–Sun · 11:00 AM – 8:30 PM',
    position: { lat: 19.0607, lng: 72.8286 },
  },
];

function LocationMarker({
  location,
  selected,
  onSelect,
}: {
  location: KitchenLocation;
  selected: boolean;
  onSelect: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={location.position}
        onClick={onSelect}
        title={location.name}
      >
        <Pin
          background={selected ? '#6C42B8' : '#B896FA'}
          borderColor="#0B0A0F"
          glyphColor="#FAF9F6"
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onSelect}>
          <div className="max-w-xs p-1 text-[#0B0A0F]">
            <p className="font-serif text-sm font-semibold">{location.name}</p>
            <p className="mt-1 text-xs text-[#4A435C]">{location.address}</p>
            <p className="mt-1 text-xs font-medium text-[#6C42B8]">{location.hours}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface DeliveryPlaceAutocompleteProps {
  onSelectAddress: (formatted: string, latLng?: { lat: number; lng: number }) => void;
}

interface PlacePrediction {
  text: { text: string };
  toPlace: () => {
    formattedAddress?: string;
    location?: { lat: () => number; lng: () => number };
    fetchFields: (opts: { fields: string[] }) => Promise<void>;
  };
}

interface PlaceSuggestionItem {
  placePrediction?: PlacePrediction;
}

export const DeliveryPlaceAutocomplete: React.FC<DeliveryPlaceAutocompleteProps> = ({
  onSelectAddress,
}) => {
  const placesLib = useMapsLibrary('places') as
    | {
        AutocompleteSessionToken: new () => unknown;
        AutocompleteSuggestion: {
          fetchAutocompleteSuggestions: (req: {
            input: string;
            includedRegionCodes: string[];
            sessionToken: unknown;
          }) => Promise<{ suggestions?: PlaceSuggestionItem[] }>;
        };
      }
    | null;
  const map = useMap();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const sessionTokenRef = useRef<unknown>(null);

  useEffect(() => {
    if (!placesLib || !query.trim()) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new AutocompleteSessionToken();
    }

    AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input: query,
      includedRegionCodes: ['in'],
      sessionToken: sessionTokenRef.current,
    })
      .then((res) => {
        if (!cancelled) setSuggestions(res.suggestions ?? []);
      })
      .catch((err: unknown) => {
        console.error('Autocomplete error:', err);
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, query]);

  const handleSelect = useCallback(
    async (suggestion: PlaceSuggestionItem) => {
      if (!suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['formattedAddress', 'location', 'viewport'],
        });
        const formatted =
          place.formattedAddress || suggestion.placePrediction.text.text;
        setQuery(formatted);
        setSuggestions([]);
        sessionTokenRef.current = null;

        if (place.location && map) {
          map.panTo(place.location as never);
          map.setZoom(13);
        }
        onSelectAddress(
          formatted,
          place.location
            ? { lat: place.location.lat(), lng: place.location.lng() }
            : undefined
        );
      } catch (err) {
        console.error('Place fetchFields error:', err);
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    },
    [map, onSelectAddress]
  );

  return (
    <div className="relative">
      <label htmlFor="maps-place-search" className="sr-only">
        Search Indian address or city
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6D6482]" />
        <input
          id="maps-place-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your city or street on Google Maps..."
          className="h-9 w-full rounded-md border border-[#D8C7FA] bg-white pl-9 pr-3 text-xs text-[#0B0A0F]"
        />
      </div>
      {suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 z-30 mt-1 max-h-48 overflow-y-auto rounded-md border border-[#D8C7FA] bg-white shadow-lg">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => handleSelect(s)}
                className="w-full px-3 py-2 text-left text-xs text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                {s.placePrediction?.text.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const StoreMap: React.FC = () => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [mapActivated, setMapActivated] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('jaipur-hq');
  const [searchedMarker, setSearchedMarker] = useState<{
    address: string;
    position: { lat: number; lng: number };
  } | null>(null);

  const selectedLoc =
    LOCATIONS.find((l) => l.id === selectedId) ?? LOCATIONS[0];

  if (!mapActivated) {
    return (
      <div className="rounded-xl border border-[#D8C7FA] bg-[#F4F1EB]/70 p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 max-w-xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#6C42B8]">
              Jaipur Flagship Kitchen &amp; Tasting Counters
            </p>
            <h3 className="font-serif text-xl font-bold text-[#0B0A0F]">
              B-42, Heritage Spice Courtyard, C-Scheme, Jaipur 302001
            </h3>
            <p className="text-sm text-[#4A435C]">
              Mon–Sat · 9:30 AM – 7:30 PM IST &middot; Also pick up fresh jars at our Delhi GK-1 and
              Mumbai Bandra tasting shelves.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMapActivated(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] transition-colors hover:bg-[#6C42B8]"
            >
              <MapPin className="h-4 w-4 text-[#B896FA]" aria-hidden="true" />
              <span>Load Interactive Kitchen Map</span>
            </button>
            <a
              href="https://maps.google.com/?q=C-Scheme+Jaipur+302001"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:border-[#6C42B8]"
            >
              Open Directions
            </a>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-[#4A435C]">
          Privacy note: External Google Maps tiles load only when you click above.
        </p>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="space-y-4 rounded-xl border border-[#D8C7FA] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-serif text-lg font-semibold text-[#0B0A0F]">
            Rana Aachar Kitchen &amp; Tasting Hubs
          </p>
          <a
            href="https://maps.google.com/?q=B-42+C-Scheme+Jaipur+Rajasthan+302001"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[#6C42B8] underline"
          >
            View on Google Maps
          </a>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {LOCATIONS.map((loc) => (
            <div key={loc.id} className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-4 text-xs">
              <p className="font-serif text-sm font-bold text-[#0B0A0F]">{loc.name}</p>
              <p className="mt-1 text-[#4A435C]">{loc.address}</p>
              <p className="mt-2 font-mono text-[11px] text-[#6C42B8]">{loc.hours}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {LOCATIONS.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => setSelectedId(loc.id)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                selectedId === loc.id
                  ? 'bg-[#0B0A0F] text-[#FAF9F6]'
                  : 'bg-[#F4F1EB] text-[#4A435C] hover:text-[#0B0A0F]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{loc.name.split(' ')[0]} {loc.id === 'jaipur-hq' ? 'Kitchen' : 'Hub'}</span>
            </button>
          ))}
        </div>
        <div className="w-full sm:w-72">
          <DeliveryPlaceAutocomplete
            onSelectAddress={(address, pos) => {
              if (pos) setSearchedMarker({ address, position: pos });
            }}
          />
        </div>
      </div>

      <div className="h-[380px] w-full overflow-hidden rounded-lg border border-[#D8C7FA]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={selectedLoc.position}
          center={searchedMarker?.position ?? selectedLoc.position}
          defaultZoom={11}
          gestureHandling="greedy"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          {LOCATIONS.map((loc) => (
            <LocationMarker
              key={loc.id}
              location={loc}
              selected={selectedId === loc.id}
              onSelect={() => setSelectedId(loc.id === selectedId ? '' : loc.id)}
            />
          ))}
          {searchedMarker && (
            <AdvancedMarker position={searchedMarker.position} title={searchedMarker.address}>
              <Pin background="#6C42B8" borderColor="#0B0A0F" glyphColor="#FAF9F6" />
            </AdvancedMarker>
          )}
        </GoogleMap>
      </div>
    </div>
  );
};
