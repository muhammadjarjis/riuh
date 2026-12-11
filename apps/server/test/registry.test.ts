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
