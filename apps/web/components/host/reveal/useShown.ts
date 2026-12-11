'use client';

import { useEffect, useState } from 'react';

/** False for one frame after mount, then true, so CSS transitions play from the start state. Always true when not animating. */
export function useShown(animate: boolean): boolean {
  const [shown, setShown] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    return () => cancelAnimationFrame(id);
  }, [animate]);
  return shown || !animate;
}
