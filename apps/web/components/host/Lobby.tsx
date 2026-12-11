'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { ClientMessage, RoomSnapshot } from '@riuh/shared';

type Props = { snapshot: RoomSnapshot; send: (m: ClientMessage) => void };

export function Lobby({ snapshot, send }: Props) {
  const [qr, setQr] = useState<string | null>(null);
  const [bots, setBots] = useState(5);
  const url = typeof window === 'undefined' ? '' : `${window.location.origin}/play/${snapshot.code}`;

  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/play/${snapshot.code}`, { margin: 1, width: 360 }).then(setQr);
  }, [snapshot.code]);

  const { players } = snapshot;
  return (
    <div className="grid flex-1 gap-10 lg:grid-cols-[auto_1fr]">
      <section className="flex flex-col items-center gap-6 border-[3px] border-ink bg-paper-deep p-8">
        <p className="text-xl font-semibold uppercase tracking-widest text-ink-soft">Join with the code</p>
        <p
          className="font-display text-[clamp(5rem,12vw,10rem)] font-extrabold leading-none tracking-[0.08em] text-accent [text-shadow:5px_5px_0_var(--ink)]"
          aria-label={`Room code ${snapshot.code.split('').join(' ')}`}
        >
          {snapshot.code}
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr && <img src={qr} alt={`QR code for ${url}`} width={260} height={260} className="border-[3px] border-ink bg-white" />}
        <p className="break-all text-lg text-ink-soft">{url}</p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="font-display text-4xl font-extrabold">
          {players.length === 0 ? 'Waiting for players…' : `${players.length} in the room`}
        </h2>
        <ul className="flex flex-wrap content-start gap-3">
          {players.map((p) => (
            <li key={p.id} className="rise border-[3px] border-ink bg-paper px-4 py-2 text-2xl font-semibold">
              {p.nickname}
              {p.isBot && <span className="ml-2 text-base font-medium text-ink-soft">bot</span>}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-lg font-semibold">
            Bots
            <select
              value={bots}
              onChange={(e) => setBots(Number(e.target.value))}
              className="border-[3px] border-ink bg-paper px-3 py-2 text-lg"
            >
              {[3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" onClick={() => send({ type: 'host:addBots', count: bots })}>
            Add bots
          </button>
          <button className="btn btn-accent ml-auto text-2xl" disabled={players.length === 0} onClick={() => send({ type: 'host:start' })}>
            Start game
          </button>
        </div>
      </section>
    </div>
  );
}
