'use client';

import type { MapQuestion } from '@riuh/shared';
import { MapView } from '@/components/map/MapView';
import { NumInput, type Errors } from './shared';

type Props = { q: MapQuestion; qi: number; errors: Errors; set: (fields: Partial<MapQuestion>) => void };

const valid = (q: MapQuestion) => Number.isFinite(q.lat) && Number.isFinite(q.lng);

export function MapFields({ q, qi, errors, set }: Props) {
  const p = (f: string) => `questions.${qi}.${f}`;
  const id = (f: string) => `q${qi}-${f}`;
  return (
    <div className="flex flex-col gap-3">
      <p className="font-semibold">Click the map to set the correct location, or type the coordinates. The solid ring gives full points, the dashed ring is where points reach zero.</p>
      <MapView
        mode="pick"
        className="h-80"
        center={valid(q) ? { lat: q.lat, lng: q.lng } : undefined}
        zoom={3}
        target={valid(q) ? { lat: q.lat, lng: q.lng } : undefined}
        rings={[q.fullRadiusKm, q.maxDistanceKm]}
        onPick={({ lat, lng }) => set({ lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) })}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumInput id={id('lat')} label="Latitude" value={q.lat} min={-90} max={90} onChange={(lat) => set({ lat })} errors={errors} path={p('lat')} />
        <NumInput id={id('lng')} label="Longitude" value={q.lng} min={-180} max={180} onChange={(lng) => set({ lng })} errors={errors} path={p('lng')} />
        <NumInput id={id('full')} label="Full points within (km)" value={q.fullRadiusKm} min={0} onChange={(fullRadiusKm) => set({ fullRadiusKm })} errors={errors} path={p('fullRadiusKm')} />
        <NumInput id={id('maxd')} label="No points beyond (km)" value={q.maxDistanceKm} min={0} max={20000} onChange={(maxDistanceKm) => set({ maxDistanceKm })} errors={errors} path={p('maxDistanceKm')} />
      </div>
    </div>
  );
}
