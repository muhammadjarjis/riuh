type Env = Record<string, string | undefined>;

/** Fake model seam for e2e: never honoured in production or on Vercel. */
export const fakeActive = (env: Env): boolean =>
  env.RIUH_AI_FAKE === '1' && (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') && !env.VERCEL;

export const aiConfig = (env: Env): { enabled: boolean; model: string; fallbackModels: string[] } => ({
  enabled: env.AI_GENERATION_ENABLED === '1' && (Boolean(env.AI_GATEWAY_API_KEY) || fakeActive(env)),
  model: env.AI_GATEWAY_MODEL || 'alibaba/qwen4-35b-a3b',
  fallbackModels: ['nvidia/nemotron-3.5-lightning-free'],
});
