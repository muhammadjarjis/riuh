import 'server-only';
import { SignJWT } from 'jose';

export const signRoomToken = async (userId: string, quizId: string): Promise<string> => {
  const secret = process.env.ROOM_SECRET;
  if (!secret || secret.length < 32) throw new Error('ROOM_SECRET must be set (32+ chars)');
  return new SignJWT({ quizId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setExpirationTime(Math.floor(Date.now() / 1000) + 60)
    .sign(new TextEncoder().encode(secret));
};
