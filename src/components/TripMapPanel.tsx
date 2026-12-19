import { stopPlace, usePlaceReference } from '../utils/placeReference';
import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, Layers, ExternalLink } from 'lucide-react';
import type { ItineraryStop, TripDay } from '../types/trip';

interface TripMapPanelProps {
  mapsApiKey: string;
  mapsConfigReady?: boolean;
  mapsAuthError?: boolean;
  days: TripDay[];
  activeDayNumber: number | null; // null = show all days
  selectedStopId: string | null;
  onSelectDayFilter: (dayNumber: number | null) => void;
  onSelectStop: (stopId: string, dayNumber: number) => void;
}

interface FlattenedStop {
  stop: ItineraryStop;
  dayNumber: number;
  dayColor: string;
  city: string;
  orderIndex: number;
}

const RoutePolylinesLayer: React.FC<{
  days: TripDay[];
  activeDayNumber: number | null;
  selectedStop: FlattenedStop | null;
}> = ({ days, activeDayNumber, selectedStop }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');

  // Draw polylines per visible day
  useEffect(() => {
    if (!map || !mapsLib) return;

    const visibleDays =
      activeDayNumber === null
        ? days
        : days.filter((d) => d.dayNumber === activeDayNumber);

    const polylines = visibleDays
      .filter((d) => d.stops.length >= 2)
      .map((d) => {
        const path = d.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
        return new mapsLib.Polyline({
          path,
          geodesic: true,
          strokeColor: d.color,
          strokeOpacity: activeDayNumber === null ? 0.55 : 0.9,
          strokeWeight: activeDayNumber === null ? 3 : 4,
          map,
        });
      });

    return () => {
      polylines.forEach((p) => p.setMap(null));
    };
  }, [map, mapsLib, days, activeDayNumber]);

  // Fit bounds when day filter changes
  useEffect(() => {
    if (!map || !coreLib || selectedStop) return;
    const visibleDays =
      activeDayNumber === null
        ? days
        : days.filter((d) => d.dayNumber === activeDayNumber);
    const allStops = visibleDays.flatMap((d) => d.stops);
    if (allStops.length === 0) return;

    if (allStops.length === 1) {
      map.panTo({ lat: allStops[0].lat, lng: allStops[0].lng });
      map.setZoom(13);
      return;
    }

    const bounds = new coreLib.LatLngBounds();
    allStops.forEach((s) => bounds.extend({ lat: s.lat, lng: s.lng }));
    map.fitBounds(bounds, { top: 64, right: 44, bottom: 44, left: 44 });
  }, [map, coreLib, days, activeDayNumber, selectedStop]);

  // Pan smoothly to selected stop
  useEffect(() => {
    if (!map || !selectedStop) return;
    map.panTo({ lat: selectedStop.stop.lat, lng: selectedStop.stop.lng });
    const currentZoom = map.getZoom() ?? 10;
    if (currentZoom < 12) {
      map.setZoom(13);
    }
  }, [map, selectedStop]);

  return null;
};

export const TripMapPanel: React.FC<TripMapPanelProps> = ({
  mapsApiKey,
  mapsConfigReady = true,
  mapsAuthError = false,
  days,
  activeDayNumber,
  selectedStopId,
  onSelectDayFilter,
  onSelectStop,
}) => {
  const [infoStopId, setInfoStopId] = useState<string | null>(null);

  const visibleStops = useMemo<FlattenedStop[]>(() => {
    const targetDays =
      activeDayNumber === null
        ? days
        : days.filter((d) => d.dayNumber === activeDayNumber);
    return targetDays.flatMap((d) =>
      d.stops.map((stop, idx) => ({
        stop,
        dayNumber: d.dayNumber,
        dayColor: d.color,
        city: d.city,
        orderIndex: idx + 1,
      }))
    );
  }, [days, activeDayNumber]);

  const focus = visibleStops.find(item => item.stop.id === (selectedStopId || infoStopId));
  const reference = usePlaceReference(focus ? stopPlace(focus.stop, focus.city) : undefined);
  const pins = useMemo(() => visibleStops.flatMap(item => {
    if (!item.stop.countryCode) return [item];
    return item.stop.id === focus?.stop.id && reference
      ? [{ ...item, stop: { ...item.stop, lat: reference.lat, lng: reference.lng } }]
      : [];
  }), [visibleStops, focus?.stop.id, reference]);
  const selectedStop = pins.find(item => item.stop.id === selectedStopId) || null;
  const activeInfoStop = pins.find(item => item.stop.id === (infoStopId || selectedStopId)) || null;
  const plottedDays = useMemo(() => days.map(day => ({ ...day, stops: pins
    .filter(pin => pin.dayNumber === day.dayNumber).map(pin => pin.stop) })), [days, pins]);
  const first = pins[0]?.stop;
  const defaultCenter = first ? { lat: first.lat, lng: first.lng } : { lat: 0, lng: 0 };

  useEffect(() => {
    if (selectedStopId) {
      setInfoStopId(selectedStopId);
    }
  }, [selectedStopId]);

  return (
    <div
      data-testid="trip-map-panel"
      className="relative w-full h-full min-h-[380px] bg-[#F7F7F7] border-l border-[#EBEBEB] flex flex-col"
    >
      {/* Floating Day Filter Ribbon */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setInfoStopId(null);
            onSelectDayFilter(null);
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold shadow-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeDayNumber === null
              ? 'bg-[#222222] text-white border-[#222222]'
              : 'bg-white text-[#222222] border-[#EBEBEB] hover:bg-[#F7F7F7]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          All ({days.reduce((acc, d) => acc + d.stops.length, 0)})
        </button>

        {days.map((day) => {
          const isActive = activeDayNumber === day.dayNumber;
          return (
            <button
              key={day.id}
              type="button"
              onClick={() => {
                setInfoStopId(null);
                onSelectDayFilter(day.dayNumber);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold shadow-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#222222] text-white border-[#222222]'
                  : 'bg-white text-[#222222] border-[#EBEBEB] hover:bg-[#F7F7F7]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: day.color }}
                aria-hidden="true"
              />
              D{day.dayNumber} · {day.city}
            </button>
          );
        })}
      </div>

      {focus?.stop.countryCode && (
        <p className="mt-16 px-3 py-1 text-xs text-slate-700">
          {reference ? 'Showing independently sourced location.' : reference === undefined ? 'Checking the selected location…' : 'Location could not be verified. '}
          <a className="underline" target="_blank" rel="noreferrer"
            href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(focus.stop.locationName + ', ' + (focus.stop.city || focus.city))}>
            Search by name in Google Maps
          </a>
        </p>
      )}
      {/* Google Map Canvas */}
      {mapsApiKey && !mapsAuthError ? (
        <APIProvider apiKey={mapsApiKey} language="en" region="US">
          <GoogleMap
            defaultCenter={defaultCenter}
            defaultZoom={first ? 7 : 2}
            mapId="DEMO_MAP_ID"
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <RoutePolylinesLayer
              days={plottedDays}
              activeDayNumber={activeDayNumber}
              selectedStop={selectedStop}
            />

            {pins.map((item) => {
              const isSelected = item.stop.id === selectedStopId;
              const pinBg = isSelected ? '#FF385C' : item.dayColor;
              return (
                <AdvancedMarker
                  key={item.stop.id}
                  position={{ lat: item.stop.lat, lng: item.stop.lng }}
                  zIndex={isSelected ? 100 : item.dayNumber * 10 + item.orderIndex}
                  title={`Day ${item.dayNumber} · ${item.stop.title}`}
                  onClick={() => {
                    setInfoStopId(item.stop.id);
                    onSelectStop(item.stop.id, item.dayNumber);
                  }}
                >
                  <div
                    className={`flex items-center gap-1 px-2 py-1 rounded-full text-white font-mono-tabular text-xs font-bold shadow-md border-2 border-white transition-transform duration-150 ${
                      isSelected ? 'scale-125 ring-2 ring-[#FF385C]/40' : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: pinBg }}
                  >
                    <span>
                      {item.dayNumber}.{item.orderIndex}
                    </span>
                  </div>
                </AdvancedMarker>
              );
            })}

            {activeInfoStop && (
              <InfoWindow
                position={{
                  lat: activeInfoStop.stop.lat,
                  lng: activeInfoStop.stop.lng,
                }}
                pixelOffset={[0, -34]}
                onCloseClick={() => setInfoStopId(null)}
              >
                <div className="p-1 max-w-[230px] text-[#222222]">
                  <p className="text-[11px] font-semibold text-[#717171]">
                    Day {activeInfoStop.dayNumber} · {activeInfoStop.stop.timeLabel}
                  </p>
                  <p className="text-sm font-bold leading-snug mt-0.5">
                    {activeInfoStop.stop.title}
                  </p>
                  <p className="text-xs text-[#717171] mt-1">
                    {activeInfoStop.stop.locationName}
                  </p>
                  <p className="text-[11px] text-[#222222] mt-1.5 flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-[#FF385C] shrink-0" />
                    <span>{activeInfoStop.stop.transitNote}</span>
                  </p>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      ) : !mapsConfigReady ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-white border border-[#EBEBEB] flex items-center justify-center mb-3">
            <MapPin className="w-5 h-5 text-[#FF385C]" />
          </div>
          <p className="font-display text-base font-semibold text-[#222222]">
            Loading Interactive Trip Map
          </p>
          <p className="text-sm text-[#717171] mt-1 max-w-xs">
            Connecting Google Maps pins and multi-day route lines for {days.length} days.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col pt-24 pb-6 px-5 overflow-y-auto workspace-scroll">
          <div className="rounded-2xl bg-white border border-[#EBEBEB] p-4 mb-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FF385C]/10 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4 text-[#FF385C]" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-[#222222]">
                  {mapsAuthError
                    ? 'The interactive map couldn’t load'
                    : 'The interactive map isn’t available here'}
                </p>
                <p className="text-xs text-[#717171] mt-1 leading-relaxed">
                  {mapsAuthError
                    ? 'You can still search for each stop by name in Google Maps using the links below.'
                    : 'Use the links below to search for your stops in Google Maps. No in-app key is needed for these links.'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {visibleStops.map((item) => {
              const isSelected = item.stop.id === selectedStopId;
              const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${item.stop.locationName}, ${item.stop.city || item.city}`
              )}`;
              return (
                <div
                  key={item.stop.id}
                  onClick={() => onSelectStop(item.stop.id, item.dayNumber)}
                  className={`rounded-xl bg-white border p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#FF385C] ring-1 ring-[#FF385C]/25'
                      : 'border-[#EBEBEB] hover:border-[#222222]/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="px-2 py-1 rounded-full text-white font-mono-tabular text-xs font-bold shrink-0"
                      style={{ backgroundColor: isSelected ? '#FF385C' : item.dayColor }}
                    >
                      {item.dayNumber}.{item.orderIndex}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#222222] truncate">
                        {item.stop.title}
                      </p>
                      <p className="text-[11px] text-[#717171] truncate">
                        Day {item.dayNumber} · {item.stop.locationName}
                      </p>
                    </div>
                  </div>
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EBEBEB] text-[11px] font-semibold text-[#222222] hover:bg-[#F7F7F7]"
                  >
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Subtle Bottom Route Legend */}
      {selectedStop && (
        <div className="absolute bottom-3 left-3 right-3 z-10 bg-white/95 backdrop-blur-sm border border-[#EBEBEB] rounded-2xl px-4 py-2.5 shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#717171]">
              Day {selectedStop.dayNumber} · {selectedStop.stop.timeBlock} ·{' '}
              {selectedStop.stop.timeLabel}
            </p>
            <p className="text-sm font-semibold text-[#222222] truncate">
              {selectedStop.stop.title}
            </p>
          </div>
          <span className="font-mono-tabular text-xs font-semibold text-[#222222] shrink-0">
            {selectedStop.stop.costEstimateAvailable === false ? "Cost not estimated" : `$${selectedStop.stop.estimatedCostUsd}`}
          </span>
        </div>
      )}
    </div>
  );
};
