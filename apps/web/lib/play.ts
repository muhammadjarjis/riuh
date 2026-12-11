export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

/** Uppercase, drop characters outside the room-code alphabet, cap at 6. */
export const sanitizeCode = (raw: string): string =>
  [...raw.toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);

export const isValidNickname = (raw: string): boolean => raw.trim().length >= 1 && raw.trim().length <= 20;
