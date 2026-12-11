'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, RoomSnapshot, ServerMessage } from '@riuh/shared';
import { computeOffset } from './clock';
import { WS_URL } from './server';

export type RoomRole = { kind: 'host'; hostToken: string } | { kind: 'player'; nickname?: string };
export type RoomStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

const PINGS = 3;
const PING_GAP_MS = 150;
const MAX_BACKOFF_MS = 5000;
const FATAL = new Set(['room_not_found', 'game_over']);

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export const playerTokenKey = (code: string) => `riuh:player:${code}`;

export function useRoom(code: string, role: RoomRole) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [offset, setOffset] = useState(0);
  const [offsetReady, setOffsetReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Another tab took over this seat (close code 4001); terminal, no reconnect.
  const [replaced, setReplaced] = useState(false);
  const [status, setStatus] = useState<RoomStatus>('connecting');
  // Player only: no usable token, so the UI must ask for a nickname.
  const [needsNickname, setNeedsNickname] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);

  const kind = role.kind;
  const hostToken = role.kind === 'host' ? role.hostToken : '';
  const nickname = role.kind === 'player' ? role.nickname : undefined;
  const nicknameRef = useRef(nickname);
  const joinedRef = useRef(false);

  /** True when the message was written to an OPEN socket. */
  const send = useCallback((msg: ClientMessage): boolean => {
    const ws = socketRef.current;
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  const tryJoin = useCallback(() => {
    const nick = nicknameRef.current?.trim();
    if (!nick || joinedRef.current) return false;
    send({ type: 'player:join', code, nickname: nick });
    return true;
  }, [code, send]);

  // Submitting a nickname after the resume attempt failed.
  useEffect(() => {
    nicknameRef.current = nickname;
    if (kind === 'player' && nickname) {
      tryJoin();
    }
  }, [kind, nickname, tryJoin]);

  useEffect(() => {
    let closed = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pingTimers: ReturnType<typeof setTimeout>[] = [];

    const connect = () => {
      const ws = new WebSocket(WS_URL);
      socketRef.current = ws;
      const offsets: number[] = [];
      joinedRef.current = false;

      ws.onopen = () => {
        attempt = 0;
        setStatus('open');
        for (let i = 0; i < PINGS; i++) {
          pingTimers.push(
            setTimeout(() => {
              send({ type: 'ping', clientTime: Date.now() });
            }, i * PING_GAP_MS),
          );
        }
        if (kind === 'host') return send({ type: 'host:hello', code, hostToken });
        const token = localStorage.getItem(playerTokenKey(code));
        if (token) send({ type: 'player:resume', code, playerToken: token });
        else if (!tryJoin()) setNeedsNickname(true);
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.type === 'pong') {
          offsets.push(computeOffset(msg.clientTime, msg.serverTime, Date.now()));
          setOffset(median(offsets));
          setOffsetReady(true);
        } else if (msg.type === 'state') {
          setSnapshot(msg.snapshot);
          setError(null);
        } else if (msg.type === 'joined') {
          joinedRef.current = true;
          localStorage.setItem(playerTokenKey(code), msg.playerToken);
          setNeedsNickname(false);
        } else if (msg.type === 'error') {
          setError(msg.code);
          if (kind === 'player' && msg.code === 'bad_token') {
            localStorage.removeItem(playerTokenKey(code));
            if (!tryJoin()) setNeedsNickname(true);
          } else if (kind === 'player' && msg.code === 'nickname_taken') {
            setNeedsNickname(true);
          } else if (FATAL.has(msg.code)) {
            closed = true;
            setStatus('closed');
            ws.close();
          }
        }
      };

      ws.onclose = (ev) => {
        pingTimers.forEach(clearTimeout);
        pingTimers = [];
        if (closed) return;
        if (ev.code === 4001) {
          closed = true;
          setReplaced(true);
          setStatus('closed');
          return;
        }
        setStatus('reconnecting');
        retry = setTimeout(connect, Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt++));
      };
    };

    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      pingTimers.forEach(clearTimeout);
      socketRef.current?.close();
    };
  }, [code, kind, hostToken, send, tryJoin]);

  return { snapshot, offset, offsetReady, send, error, status, needsNickname, replaced };
}
