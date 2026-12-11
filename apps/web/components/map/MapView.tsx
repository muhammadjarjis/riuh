'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { normalizeLng } from '@/lib/play';

export type LatLng = { lat: number; lng: number };

export type MapViewProps = {
  mode: 'crosshair' | 'view' | 'pick';
  center?: LatLng;
  zoom?: number;
  pins?: LatLng[];
  target?: LatLng;
  rings?: number[]; // km around target
  /** Called on every move with the map centre; the fallback calls it with null while its inputs are invalid. */
  onCenterChange?: (center: LatLng | null) => void;
  onPick?: (point: LatLng) => void;
  className?: string;
};

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_TIMEOUT_MS = 8000;

/** Only 'crosshair' mode is implemented; pins, target, rings, view and pick are reserved for the reveal and host screens. */
export function MapView({ mode, center = { lat: 0, lng: 115 }, zoom = 3, onCenterChange, className = '' }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const [fallbackAt, setFallbackAt] = useState<LatLng | null>(null); // set on failure: seeds the fallback fields
  const lastCenter = useRef<LatLng | null>(null); // panned value, to seed the fallback
  // Latest callback and start values without re-creating the map.
  const latest = useRef({ onCenterChange, center, zoom });
  useEffect(() => {
    latest.current = { onCenterChange, center, zoom };
  });

  useEffect(() => {
    // Dev/test override so the fallback is reachable without breaking WebGL.
    if (new URLSearchParams(window.location.search).get('map') === 'fallback') {
      const t = setTimeout(() => setFallbackAt(lastCenter.current ?? latest.current.center), 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    let cleanup = () => {};
    import('maplibre-gl')
      .then(({ Map, setWorkerUrl }) => {
        // The bundler moves maplibre's chunk, so its default worker path (next to the module) 404s.
        setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);
        if (cancelled || !container.current) return;
        const start = latest.current;
        const map = new Map({
          container: container.current,
          style: STYLE_URL,
          center: [start.center.lng, start.center.lat],
          zoom: start.zoom,
          keyboard: true,
          attributionControl: { compact: false }, // OpenFreeMap requires visible attribution
        });
        let loaded = false;
        let removed = false;
        const remove = () => {
          if (removed) return;
          removed = true;
          clearTimeout(timer);
          map.remove(); // frees the WebGL context
        };
        const fail = () => {
          if (loaded || cancelled) return;
          remove();
          setFallbackAt(lastCenter.current ?? latest.current.center);
        };
        const timer = setTimeout(fail, STYLE_TIMEOUT_MS);
        map.on('load', () => {
          loaded = true;
          clearTimeout(timer);
        });
        map.on('error', fail); // errors after load (a missed tile) are ignored
        map.on('move', () => {
          const c = map.getCenter();
          lastCenter.current = { lat: c.lat, lng: normalizeLng(c.lng) };
          latest.current.onCenterChange?.({ lat: c.lat, lng: c.lng });
        });
        cleanup = remove;
      })
      .catch(() => !cancelled && setFallbackAt(lastCenter.current ?? latest.current.center));
    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  if (fallbackAt) return <CoordinateFallback center={fallbackAt} onCenterChange={onCenterChange} />;

  return (
    <div className={`relative border-[3px] border-ink bg-paper-deep ${className}`}>
      <div
        ref={container}
        className="h-full w-full"
        tabIndex={0}
        role="application"
        aria-label="Map. Use the arrow keys to move the map under the cross."
      />
      {mode === 'crosshair' && (
        <svg
          aria-hidden
          viewBox="-24 -24 48 48"
          className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2"
        >
          <path d="M0-22V-6M0 6V22M-22 0H-6M6 0H22" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
          <path d="M0-22V-6M0 6V22M-22 0H-6M6 0H22" stroke="#111" strokeWidth="3" strokeLinecap="round" />
          <circle r="3" fill="#ff4a1c" stroke="#111" strokeWidth="1.5" />
        </svg>
      )}
    </div>
  );
}

function CoordinateFallback({ center, onCenterChange }: { center: LatLng; onCenterChange?: MapViewProps['onCenterChange'] }) {
  const [lat, setLat] = useState(String(center.lat));
  const [lng, setLng] = useState(String(center.lng));

  const update = (nextLat: string, nextLng: string) => {
    const la = nextLat.trim() === '' ? NaN : Number(nextLat);
    const ln = nextLng.trim() === '' ? NaN : Number(nextLng);
    const ok = la >= -90 && la <= 90 && ln >= -180 && ln <= 180;
    onCenterChange?.(ok ? { lat: la, lng: ln } : null);
  };

  const field = (id: string, label: string, value: string, min: number, max: number, set: (v: string) => void, next: (v: string) => void) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-lg font-semibold">
        {label} ({min} to {max})
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step="any"
        value={value}
        onChange={(e) => {
          set(e.target.value);
          next(e.target.value);
        }}
        className="h-14 border-[3px] border-ink bg-paper px-4 text-2xl font-semibold tabular-nums"
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="font-semibold">The map could not load. Enter the coordinates instead.</p>
      {field('map-lat', 'Latitude', lat, -90, 90, setLat, (v) => update(v, lng))}
      {field('map-lng', 'Longitude', lng, -180, 180, setLng, (v) => update(lat, v))}
    </div>
  );
}
