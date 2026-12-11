import { expect, it, vi } from 'vitest';
import { demoQuiz } from '@riuh/shared';
import { createRegistry } from '../src/registry';
import { createFakeClock } from './fake-clock';

it('closes bound sockets when an empty room is deleted', () => {
  const clock = createFakeClock();
  const registry = createRegistry({ clock, random: () => 0 });
  const { code, hostToken } = registry.create(demoQuiz);
  const room = registry.get(code)!;
  const close = vi.fn();
  registry.connections(code)!.set('p1', { send: () => {}, close });
  room.hostConnect(hostToken);
  room.hostDisconnect();
  clock.tick(10 * 60_000);
  expect(close).toHaveBeenCalledTimes(1);
  expect(registry.get(code)).toBeUndefined();
});

const finishQuickly = (registry: ReturnType<typeof createRegistry>, code: string, clock: ReturnType<typeof createFakeClock>) => {
  const room = registry.get(code)!;
  room.join('Rina');
  room.start();
  clock.tick(demoQuiz.questions[0].timeLimitMs + 600);
  room.end();
};
const owner = { userId: 'u1', quizId: 'q1' };

const clock = createFakeClock();

it('saves a finished game of an owned room', () => {
  const saveGame = vi.fn().mockResolvedValue(undefined);
  const registry = createRegistry({ clock, random: () => 0, saveGame });
  finishQuickly(registry, registry.create(demoQuiz, owner).code, clock);
  expect(saveGame).toHaveBeenCalledWith(owner, demoQuiz, expect.objectContaining({ questionsPlayed: 1 }));
});

it('does not save guest rooms', () => {
  const saveGame = vi.fn().mockResolvedValue(undefined);
  const registry = createRegistry({ clock, random: () => 0, saveGame });
  finishQuickly(registry, registry.create(demoQuiz).code, clock);
  expect(saveGame).not.toHaveBeenCalled();
});

it('logs a failing saveGame and leaves the room alone', async () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const registry = createRegistry({ clock, random: () => 0, saveGame: () => Promise.reject(new Error('db down')) });
  const { code } = registry.create(demoQuiz, owner);
  expect(() => finishQuickly(registry, code, clock)).not.toThrow();
  await new Promise((r) => setTimeout(r, 0));
  expect(err).toHaveBeenCalledTimes(1);
  expect(registry.get(code)!.phase).toBe('podium');
  err.mockRestore();
});
