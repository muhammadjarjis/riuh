import { MapView } from '@/components/map/MapView';
import type { RevealOf } from './types';

export function MapReveal({ reveal, animate = true, className = 'h-[60vh]' }: { reveal: RevealOf<'pin'>; animate?: boolean; className?: string }) {
  const { lat, lng, fullRadiusKm, maxDistanceKm, pins } = reveal;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <MapView mode="view" target={{ lat, lng }} pins={pins} rings={[fullRadiusKm, maxDistanceKm]} animate={animate} className={className} />
      <p className="text-xl font-semibold">
        Star: the answer. Dots: {pins.length} {pins.length === 1 ? 'guess' : 'guesses'}. Solid ring: full points within {fullRadiusKm} km. Dashed ring: no points beyond {maxDistanceKm} km.
      </p>
    </div>
  );
}
