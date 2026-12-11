'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { normalizeLng } from '@/lib/play';

const MapView = dynamic(() => import('@/components/map/MapView').then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="h-[55vh] min-h-72 border-[3px] border-ink bg-paper-deep" aria-busy />,
});

type LatLng = { lat: number; lng: number };

export function MapAnswer({ disabled, onSubmit }: { disabled: boolean; onSubmit: (lat: number, lng: number) => void }) {
  const [center, setCenter] = useState<LatLng | null>({ lat: 0, lng: 115 });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg font-semibold">Pan the map until the cross sits on the spot.</p>
      <MapView mode="crosshair" center={{ lat: 0, lng: 115 }} zoom={3} onCenterChange={setCenter} className="h-[55vh] min-h-72" />
      {center && (
        <p className="text-center font-semibold tabular-nums" aria-live="off">
          {center.lat.toFixed(3)}, {normalizeLng(center.lng).toFixed(3)}
        </p>
      )}
      <button
        className="btn btn-accent min-h-14 text-xl"
        disabled={disabled || !center}
        onClick={() => center && onSubmit(center.lat, normalizeLng(center.lng))}
      >
        Lock in
      </button>
    </div>
  );
}
