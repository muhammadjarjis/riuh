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
    expect(parseClientMessage('{"type":"player:answer","questionIndex":0,"answer":{"kind":"choice","index":-1}}')).toBeNull();
    expect(parseClientMessage('{"type":"player:answer","questionIndex":0,"answer":{"kind":"choice","index":1.5}}')).toBeNull();
  });
  it('accepts ping and answer', () => {
    expect(parseClientMessage('{"type":"ping","clientTime":123.5}')).not.toBeNull();
    expect(parseClientMessage('{"type":"player:answer","questionIndex":2,"answer":{"kind":"choice","index":1}}')).not.toBeNull();
  });
});

describe('answer values', () => {
  const ans = (answer: unknown) =>
    parseClientMessage(JSON.stringify({ type: 'player:answer', questionIndex: 0, answer }));
  it('accepts each kind', () => {
    expect(ans({ kind: 'number', value: -3.5 })).not.toBeNull();
    expect(ans({ kind: 'pin', lat: -6.2, lng: 106.8 })).not.toBeNull();
    expect(ans({ kind: 'order', order: [2, 0, 1] })).not.toBeNull();
  });
  it('rejects NaN, bad pin, bad order, old choice field', () => {
    expect(parseClientMessage('{"type":"player:answer","questionIndex":0,"answer":{"kind":"number","value":NaN}}')).toBeNull();
    expect(ans({ kind: 'number', value: null })).toBeNull();
    const raw = (answer: string) =>
      parseClientMessage(`{"type":"player:answer","questionIndex":0,"answer":${answer}}`);
    expect(raw('{"kind":"number","value":1e999}')).toBeNull(); // parses to Infinity
    expect(raw('{"kind":"pin","lat":1e999,"lng":0}')).toBeNull();
    expect(raw('{"kind":"pin","lat":0,"lng":1e999}')).toBeNull();
    expect(ans({ kind: 'pin', lat: 200, lng: 0 })).toBeNull();
    expect(ans({ kind: 'order', order: [0, 1] })).toBeNull();
    expect(ans({ kind: 'order', order: [0, 1, 2, 3, 4, 5, 6] })).toBeNull();
    expect(ans({ kind: 'order', order: [0, 1.5, 2] })).toBeNull();
    expect(parseClientMessage('{"type":"player:answer","questionIndex":0,"choice":1}')).toBeNull();
  });
});

describe('demoQuiz', () => {
  it('has 6 valid questions', () => {
    expect(demoQuiz.questions).toHaveLength(6);
    for (const q of demoQuiz.questions) {
      if (q.type !== 'multiple_choice') throw new Error('demo is multiple choice until Task 3');
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(Number.isInteger(q.correctIndex)).toBe(true);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(q.options.length);
      expect(q.timeLimitMs).toBe(20000);
    }
  });
});
