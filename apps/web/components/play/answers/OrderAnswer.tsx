'use client';

import { useEffect, useRef, useState } from 'react';
import { identityOrder, moveItem } from '@/lib/order';

export function OrderAnswer({ items, disabled, onSubmit }: { items: string[]; disabled: boolean; onSubmit: (order: number[]) => void }) {
  // order[position] = index into the displayed `items`
  const [order, setOrder] = useState(() => identityOrder(items.length));
  const [announce, setAnnounce] = useState('');

  // A moved button can become disabled at an end; hand focus to the item's other button so it never drops to body.
  const focusAfterMove = useRef<{ item: number; dir: -1 | 1 } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const f = focusAfterMove.current;
    if (!f) return;
    focusAfterMove.current = null;
    const pos = order.indexOf(f.item);
    const dir = pos === 0 ? 'down' : pos === order.length - 1 ? 'up' : f.dir === -1 ? 'up' : 'down';
    list.current?.querySelector<HTMLButtonElement>(`[data-item="${f.item}"][data-dir="${dir}"]`)?.focus();
  }, [order]);

  const move = (position: number, delta: -1 | 1) => {
    focusAfterMove.current = { item: order[position], dir: delta };
    setOrder(moveItem(order, position, delta));
    setAnnounce(`${items[order[position]]} moved to position ${position + delta + 1} of ${items.length}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-lg font-semibold">Put these in order, first to last.</p>
      <ol ref={list} className="flex flex-col gap-3">
        {order.map((itemIndex, position) => (
          <li key={itemIndex} className="flex items-center gap-2 border-[3px] border-ink bg-paper p-2">
            <span className="w-8 text-center font-display text-2xl font-extrabold tabular-nums">{position + 1}</span>
            <span className="min-w-0 flex-1 text-lg font-semibold">{items[itemIndex]}</span>
            <button
              className="btn min-h-12 min-w-12 !p-1"
              disabled={disabled || position === 0}
              aria-label={`Move up: ${items[itemIndex]}`}
              data-item={itemIndex}
              data-dir="up"
              onClick={() => move(position, -1)}
            >
              <span aria-hidden>↑</span>
            </button>
            <button
              className="btn min-h-12 min-w-12 !p-1"
              disabled={disabled || position === order.length - 1}
              aria-label={`Move down: ${items[itemIndex]}`}
              data-item={itemIndex}
              data-dir="down"
              onClick={() => move(position, 1)}
            >
              <span aria-hidden>↓</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
      <button className="btn btn-accent min-h-14 text-xl" disabled={disabled} onClick={() => onSubmit(order)}>
        Lock in
      </button>
    </div>
  );
}
