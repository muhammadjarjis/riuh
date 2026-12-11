'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { normalizeLng } from '@/lib/play';
import { medianKm, pinDistancesKm, ringPolygon, showMaxRing } from '@/lib/reveal';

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
  /** View mode: drop the pins in one by one (skipped under prefers-reduced-motion). Default true. */
  animate?: boolean;
  className?: string;
};

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_TIMEOUT_MS = 8000;

/** 'crosshair' (pan under a cross), 'view' (read-only: fits target and pins, draws rings) and 'pick' (click sets the target; the editor) modes. View and pick follow prop changes. */
export function MapView({ mode, center = { lat: 0, lng: 115 }, zoom = mode === 'view' ? 1.2 : 3, pins, target, rings, animate = true, onCenterChange, onPick, className = '' }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const [fallbackAt, setFallbackAt] = useState<LatLng | null>(null); // set on failure: seeds the fallback fields
  const lastCenter = useRef<LatLng | null>(null); // panned value, to seed the fallback
  // Latest callback and start values without re-creating the map.
  const latest = useRef({ onCenterChange, onPick, center, zoom, pins, target, rings, animate });
  const syncRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    latest.current = { onCenterChange, onPick, center, zoom, pins, target, rings, animate };
  });
  // Props arrive as fresh arrays every render, so compare by value.
  const viewKey = JSON.stringify([target, pins, rings]);
  useEffect(() => syncRef.current?.(), [viewKey]);

  useEffect(() => {
    // Dev/test override so the fallback is reachable without breaking WebGL.
    if (new URLSearchParams(window.location.search).get('map') === 'fallback') {
      const t = setTimeout(() => setFallbackAt(lastCenter.current ?? latest.current.center), 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    let cleanup = () => {};
    import('maplibre-gl')
      .then(({ Map, Marker, LngLatBounds, setWorkerUrl }) => {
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
          interactive: mode !== 'view',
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
        let markers: { remove: () => void }[] = [];
        let first = true;
        // Redraws rings, markers and (view mode) the framing from the latest props; runs on load and on every prop change.
        syncRef.current = () => {
          const src = map.getSource('rings') as { setData: (d: unknown) => void } | undefined;
          if (!src) return;
          const { target: t, pins: ps, rings: rs, animate: anim } = latest.current;
          const okTarget = t && Number.isFinite(t.lat) && Number.isFinite(t.lng) ? t : undefined;
          const sorted = okTarget ? [...(rs ?? [])].filter((km) => Number.isFinite(km) && km > 0).sort((x, y) => x - y) : [];
          src.setData({
            type: 'FeatureCollection',
            features: sorted.map((km, i) => ({ type: 'Feature', properties: { inner: i === 0 }, geometry: { type: 'Polygon', coordinates: [ringPolygon(okTarget!, km)] } })),
          });
          markers.forEach((m) => m.remove());
          markers = [];
          const still = !first || !anim || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const bounds = new LngLatBounds();
          (mode === 'view' ? ps ?? [] : []).forEach((p, i) => {
            bounds.extend([p.lng, p.lat]);
            markers.push(new Marker({ element: pinElement(still, i) }).setLngLat([p.lng, p.lat]).addTo(map));
          });
          if (okTarget) {
            bounds.extend([okTarget.lng, okTarget.lat]);
            markers.push(new Marker({ element: targetElement(still) }).setLngLat([okTarget.lng, okTarget.lat]).addTo(map));
            if (mode === 'view' && showMaxRing(okTarget, ps ?? [], sorted)) ringPolygon(okTarget, sorted[sorted.length - 1]!, 16).forEach((c) => bounds.extend(c));
          }
          if (mode === 'view' && !bounds.isEmpty()) map.fitBounds(bounds, { padding: 70, maxZoom: 9, duration: 0 });
          // Pick: a typed-in point may be off screen, so bring it into view without zooming.
          if (mode === 'pick' && okTarget && !map.getBounds().contains([okTarget.lng, okTarget.lat])) map.easeTo({ center: [okTarget.lng, okTarget.lat], duration: 0 });
          first = false;
        };
        // Only a style failure is fatal: once the style is in, a missed tile must not swap in the fallback.
        map.on('style.load', () => {
          loaded = true;
          clearTimeout(timer);
        });
        map.on('load', () => {
          if (mode === 'crosshair') return;
          map.addSource('rings', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addLayer({ id: 'rings-fill', type: 'fill', source: 'rings', filter: ['==', ['get', 'inner'], true], paint: { 'fill-color': '#ff4a1c', 'fill-opacity': 0.2 } });
          map.addLayer({ id: 'rings-line', type: 'line', source: 'rings', filter: ['==', ['get', 'inner'], true], paint: { 'line-color': '#111', 'line-width': 3 } });
          map.addLayer({ id: 'rings-outer', type: 'line', source: 'rings', filter: ['!=', ['get', 'inner'], true], paint: { 'line-color': '#111', 'line-width': 3, 'line-dasharray': [2, 2] } });
          syncRef.current?.();
        });
        if (mode === 'pick') {
          map.getCanvas().style.cursor = 'crosshair';
          map.on('click', (e) => latest.current.onPick?.({ lat: e.lngLat.lat, lng: normalizeLng(e.lngLat.lng) }));
        }
        map.on('error', (e) => {
          const { sourceId, tile } = e as unknown as { sourceId?: string; tile?: unknown };
          if (!sourceId && !tile) fail(); // source/tile errors are not style failures
        });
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
      syncRef.current = null;
      cleanup();
    };
  }, [mode]);

  if (fallbackAt) {
    if (mode === 'view') return <ViewSummary target={target} pins={pins} />;
    if (mode === 'pick') return <p className="border-[3px] border-ink bg-paper p-4 font-semibold">The map could not load. Use the latitude and longitude fields instead.</p>;
    return <CoordinateFallback center={fallbackAt} onCenterChange={onCenterChange} />;
  }

  return (
    <div className={`relative border-[3px] border-ink bg-paper-deep ${className}`}>
      <div
        ref={container}
        className="absolute! inset-0" // maplibre's css sets position: relative and can load after tailwind
        {...(mode === 'view'
          ? { role: 'img', 'aria-label': target ? 'Map showing the correct location and where players placed their pins.' : 'Map of the world.' }
          : mode === 'pick'
            ? { role: 'group', 'aria-label': 'Map. Click to place the answer. The latitude and longitude fields below do the same.' }
            : { tabIndex: 0, role: 'application', 'aria-label': 'Map. Use the arrow keys to move the map under the cross.' })}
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

/** Pin: ink dot with a paper ring, dropping in with a stagger. The outer element is positioned by maplibre, so animate the child. */
function pinElement(still: boolean, index: number): HTMLElement {
  const outer = document.createElement('div');
  const dot = document.createElement('div');
  dot.style.cssText = 'width:16px;height:16px;border-radius:50%;background:#111;border:3px solid #f6f1e7;box-shadow:0 0 0 1px #111';
  if (!still) {
    const delay = Math.min(index * 40, 1500);
    dot.style.opacity = '0';
    dot.style.transform = 'translateY(-40px)';
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        dot.style.transition = `transform 450ms cubic-bezier(0.34,1.4,0.64,1) ${delay}ms, opacity 200ms ${delay}ms`;
        dot.style.opacity = '1';
        dot.style.transform = 'none';
      }),
    );
  }
  outer.appendChild(dot);
  return outer;
}

/** Target: star plus an "Answer" label, so it reads without colour. */
function targetElement(still: boolean): HTMLElement {
  const outer = document.createElement('div');
  outer.innerHTML =
    '<div style="position:relative"><svg viewBox="-16 -16 32 32" width="40" height="40" aria-hidden="true"><path d="M0-14 4.2-4.6 14-4.3 6.3 2.2 8.8 12 0 6.6-8.8 12-6.3 2.2-14-4.3-4.2-4.6Z" fill="#ff4a1c" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/></svg><span style="position:absolute;left:44px;top:6px;background:#111;color:#f6f1e7;font:700 16px sans-serif;padding:2px 8px;white-space:nowrap">Answer</span></div>';
  if (!still) {
    outer.style.opacity = '0';
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        outer.style.transition = 'opacity 400ms 600ms';
        outer.style.opacity = '1';
      }),
    );
  }
  return outer;
}

function ViewSummary({ target, pins }: { target?: LatLng; pins?: LatLng[] }) {
  const median = target && pins ? medianKm(pinDistancesKm(target, pins)) : null;
  return (
    <div className="flex flex-col gap-2 border-[3px] border-ink bg-paper p-6 text-2xl font-semibold">
      <p>The map could not load.</p>
      {target && (
        <p>
          Answer: {target.lat.toFixed(3)}, {target.lng.toFixed(3)}
        </p>
      )}
      {pins && (
        <p>
          {pins.length} {pins.length === 1 ? 'guess' : 'guesses'}{median !== null ? `, median distance ${Math.round(median)} km` : ''}
        </p>
      )}
    </div>
  );
}
