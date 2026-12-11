import type { RevealPayload } from '@riuh/shared';

export type RevealOf<K extends RevealPayload['kind']> = Extract<RevealPayload, { kind: K }>;
