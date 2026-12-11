import type { AnswerValue } from '@riuh/shared';

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

/** Uppercase, drop characters outside the room-code alphabet, cap at 6. */
export const sanitizeCode = (raw: string): string =>
  [...raw.toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);

export const isValidNickname = (raw: string): boolean => raw.trim().length >= 1 && raw.trim().length <= 20;

/** Inputs are usable only on a live connection, with a synced clock, time left and no answer yet (sent or pending), whatever the question type. */
export const canAnswer = (status: string, offsetReady: boolean, remainingMs: number, answer: AnswerValue | null): boolean =>
  status === 'open' && offsetReady && remainingMs > 0 && answer === null;

/** Slider step: a power of ten close to (max - min) / 1000, so values stay short. */
export const numberStep = (min: number, max: number): number => 10 ** Math.floor(Math.log10((max - min) / 1000));

/** Round to the precision of `step` (avoids 0.30000000000000004). */
export const roundToStep = (value: number, step: number): number => Number(value.toFixed(Math.max(0, -Math.floor(Math.log10(step)))));

export const normalizeLng = (lng: number): number => ((((lng + 180) % 360) + 360) % 360) - 180;
