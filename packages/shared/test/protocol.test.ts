import { describe, expect, it } from 'vitest';
import { demoQuiz, parseClientMessage } from '../src/index';

const join = (nickname: string) => JSON.stringify({ type: 'player:join', code: 'ABC234', nickname });

describe('parseClientMessage', () => {
  it('trims nickname', () =>
    expect(parseClientMessage(join('  Rina '))).toEqual({ type: 'player:join', code: 'ABC234', nickname: 'Rina' }));
  it('rejects bad json', () => expect(parseClientMessage('not json')).toBeNull());
  it('rejects empty nickname', () => expect(parseClientMessage(join(''))).toBeNull());
  it('rejects blank nickname', () => expect(parseClientMessage(join('   '))).toBeNull());
  it('rejects 21-char nickname', () => expect(parseClientMessage(join('a'.repeat(21)))).toBeNull());
  it('accepts 20-char nickname', () => expect(parseClientMessage(join('a'.repeat(20)))).not.toBeNull());
  it('bounds addBots 3-8', () => {
    const bots = (count: number) => parseClientMessage(JSON.stringify({ type: 'host:addBots', count }));
    expect(bots(9)).toBeNull();
    expect(bots(2)).toBeNull();
    expect(bots(3)).not.toBeNull();
    expect(bots(8)).not.toBeNull();
  });
  it('rejects unknown type', () => expect(parseClientMessage('{"type":"hack"}')).toBeNull());
  it('rejects negative/fractional answer', () => {
    expect(parseClientMessage('{"type":"player:answer","questionIndex":0,"choice":-1}')).toBeNull();
    expect(parseClientMessage('{"type":"player:answer","questionIndex":0,"choice":1.5}')).toBeNull();
  });
  it('accepts ping and answer', () => {
    expect(parseClientMessage('{"type":"ping","clientTime":123.5}')).not.toBeNull();
    expect(parseClientMessage('{"type":"player:answer","questionIndex":2,"choice":1}')).not.toBeNull();
  });
});

describe('demoQuiz', () => {
  it('has 6 valid questions', () => {
    expect(demoQuiz.questions).toHaveLength(6);
    for (const q of demoQuiz.questions) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(Number.isInteger(q.correctIndex)).toBe(true);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(q.options.length);
      expect(q.timeLimitMs).toBe(20000);
    }
  });
});
