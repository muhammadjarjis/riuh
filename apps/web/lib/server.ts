export const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:8787';
export const WS_URL = `${SERVER_URL.replace(/^http/, 'ws')}/ws`;
