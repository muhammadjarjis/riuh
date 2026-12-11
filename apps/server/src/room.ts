import { randomUUID } from 'node:crypto';
import { rankPlayers } from '@riuh/shared';
import { BOT_NAMES, scheduleBotAnswers } from './bots';
import { buildReveal, canonicalAnswer, makeShuffle, publicQuestion, scoreAnswer, validateAnswer } from './question-types';
import type { AnswerValue, Phase, Quiz, RoomSnapshot, ServerMessage } from '@riuh/shared';

export type Clock = {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type RoomDeps = {
  clock: Clock;
  random: () => number;
  send: (recipient: string /* 'host' | playerId */, msg: ServerMessage) => void;
};

export type GameResult = {
  startedAt: number;
  endedAt: number;
  questionsPlayed: number;
  players: Array<{ id: string; nickname: string; score: number; totalAnswerMs: number }>;
  answers: Array<{ questionIndex: number; playerId: string; value: AnswerValue; receivedAt: number; points: number }>;
};

export const MAX_PLAYERS = 50;
export const ANSWER_GRACE_MS = 500;
export const HOST_ABSENT_MS = 10 * 60_000;

type Player = {
  id: string;
  token: string;
  nickname: string;
  score: number;
  totalAnswerMs: number;
  connected: boolean;
  isBot: boolean;
  answer: { value: AnswerValue; elapsedMs: number } | null; // current question only
};

export class Room {
  phase: Phase = 'lobby';
  private players = new Map<string, Player>();
  private questionIndex = -1;
  private questionStart = 0;
  private shuffle: number[] | null = null; // order questions: fixed per question so every snapshot shows the same list
  private endsAt: number | null = null;
  private reveal: RoomSnapshot['reveal'] = null;
  private timer: unknown = null;
  private hostConnected = false;
  private nextPlayerNo = 1;
  private hostTimer: unknown = null; // separate from the question timer: phase changes must not clear it
  private botTimers: unknown[] = [];
  private startedAt: number | null = null;
  private finished = false;
  private revealed = 0; // questions that reached reveal; an aborted one is never scored
  private recorded: GameResult['answers'] = [];
  onEmpty: () => void = () => {};
  onFinished: (result: GameResult) => void = () => {};

  constructor(
    readonly code: string,
    private readonly hostToken: string,
    private readonly quiz: Quiz,
    private readonly deps: RoomDeps,
  ) {
    this.startHostTimer();
  }

  hostConnect(token: string): boolean {
    if (token !== this.hostToken) return false;
    this.hostConnected = true;
    this.clearHostTimer();
    this.broadcast();
    return true;
  }

  hostDisconnect(): void {
    this.hostConnected = false;
    this.startHostTimer();
    this.broadcast();
  }

  join(nickname: string): { playerId: string; playerToken: string } | { error: 'room_full' | 'nickname_taken' | 'game_over' } {
    if (this.phase === 'ended') return { error: 'game_over' };
    if (this.players.size >= MAX_PLAYERS) return { error: 'room_full' };
    const nick = nickname.trim();
    const key = nick.toLowerCase();
    if ([...this.players.values()].some((p) => p.nickname.toLowerCase() === key)) return { error: 'nickname_taken' };
    const player = this.addPlayer(nick, false);
    this.broadcast();
    return { playerId: player.id, playerToken: player.token };
  }

  resume(token: string): { playerId: string } | { error: 'bad_token' } {
    const player = [...this.players.values()].find((p) => !p.isBot && p.token === token);
    if (!player) return { error: 'bad_token' };
    player.connected = true;
    this.broadcast();
    return { playerId: player.id };
  }

  playerDisconnect(playerId: string): void {
    const player = this.players.get(playerId);
    if (!player || player.isBot) return;
    player.connected = false;
    this.broadcast();
    this.maybeFinishQuestion(); // a leaver may have been the last one we were waiting on
  }

  start(): void {
    if (this.phase !== 'lobby') return;
    this.startQuestion(0);
  }

  next(): void {
    switch (this.phase) {
      case 'reveal':
        this.setPhase('leaderboard');
        break;
      case 'leaderboard':
        if (this.questionIndex + 1 < this.quiz.questions.length) this.startQuestion(this.questionIndex + 1);
        else this.setPhase('podium');
        break;
      case 'podium':
        this.setPhase('ended');
        break;
    }
  }

  end(): void {
    if (this.phase === 'ended') return;
    this.setPhase('podium');
  }

  answer(playerId: string, questionIndex: number, value: AnswerValue): void {
    const player = this.players.get(playerId);
    const question = this.quiz.questions[this.questionIndex];
    if (!player || !question || this.phase !== 'question' || questionIndex !== this.questionIndex) return;
    if (player.answer) return;
    const valid = validateAnswer(question, this.shuffle, value);
    if (!valid) return;
    const now = this.deps.clock.now();
    if (now > this.endsAt! + ANSWER_GRACE_MS) return;
    player.answer = { value: valid, elapsedMs: now - this.questionStart };
    this.broadcast();
    this.maybeFinishQuestion();
  }

  addBots(count: number): void {
    if (this.phase === 'ended') return;
    const added: Player[] = [];
    for (let i = 0; i < count && this.players.size < MAX_PLAYERS; i++) added.push(this.addPlayer(this.nextBotName(), true));
    if (this.phase === 'question') this.scheduleBots(added);
    this.broadcast();
  }

  snapshotFor(recipient: string): RoomSnapshot {
    const all = [...this.players.values()];
    const question = this.quiz.questions[this.questionIndex];
    const showQuestion = question && (this.phase === 'question' || this.phase === 'reveal');
    const me = recipient === 'host' ? undefined : this.players.get(recipient);
    return {
      code: this.code,
      phase: this.phase,
      hostConnected: this.hostConnected,
      questionIndex: this.questionIndex,
      totalQuestions: this.quiz.questions.length,
      question: showQuestion
        ? publicQuestion(question, this.shuffle)
        : null,
      endsAt: this.phase === 'question' ? this.endsAt : null,
      players: all.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        score: p.score,
        connected: p.connected,
        isBot: p.isBot,
        answered: p.answer !== null,
      })),
      reveal: this.reveal,
      ranking: rankPlayers(all.map((p) => ({ id: p.id, score: p.score, totalAnswerMs: p.totalAnswerMs }))).map((p) => ({
        id: p.id,
        rank: p.rank,
      })),
      you: me ? { playerId: me.id, score: me.score, answered: me.answer?.value ?? null } : null,
    };
  }

  protected addPlayer(nickname: string, isBot: boolean): Player {
    const player: Player = {
      id: `p${this.nextPlayerNo++}`,
      token: randomUUID(), // never derived from deps.random: guessable tokens allow seat takeover
      nickname,
      score: 0,
      totalAnswerMs: 0,
      connected: true,
      isBot,
      answer: null,
    };
    this.players.set(player.id, player);
    return player;
  }

  private startQuestion(index: number): void {
    const question = this.quiz.questions[index];
    this.questionIndex = index;
    this.questionStart = this.deps.clock.now();
    this.startedAt ??= this.questionStart;
    this.endsAt = this.questionStart + question.timeLimitMs;
    this.shuffle = makeShuffle(question, this.deps.random);
    this.reveal = null;
    for (const p of this.players.values()) p.answer = null;
    this.phase = 'question';
    this.clearTimer();
    this.timer = this.deps.clock.setTimeout(() => this.finishQuestion(), question.timeLimitMs + ANSWER_GRACE_MS);
    this.scheduleBots([...this.players.values()].filter((p) => p.isBot));
    this.broadcast();
  }

  private maybeFinishQuestion(): void {
    if (this.phase !== 'question') return;
    const connected = [...this.players.values()].filter((p) => p.connected);
    if (connected.length > 0 && connected.every((p) => p.answer)) this.finishQuestion();
  }

  private finishQuestion(): void {
    if (this.phase !== 'question') return;
    const question = this.quiz.questions[this.questionIndex];
    const points: Record<string, number> = {};
    for (const p of this.players.values()) {
      points[p.id] = 0;
      if (!p.answer) continue;
      points[p.id] = scoreAnswer(question, this.shuffle, p.answer.value, p.answer.elapsedMs);
      p.score += points[p.id];
      p.totalAnswerMs += p.answer.elapsedMs;
      if (!p.isBot) {
        this.recorded.push({
          questionIndex: this.questionIndex,
          playerId: p.id,
          value: canonicalAnswer(this.shuffle, p.answer.value),
          receivedAt: this.questionStart + p.answer.elapsedMs,
          points: points[p.id],
        });
      }
    }
    this.revealed++;
    const answered = [...this.players.values()].flatMap((p) => (p.answer ? [p.answer.value] : []));
    this.reveal = { ...buildReveal(question, this.shuffle, answered), points };
    this.setPhase('reveal');
  }

  private setPhase(phase: Phase): void {
    this.clearTimer();
    this.phase = phase;
    this.broadcast();
    if (phase === 'podium' && !this.finished && this.revealed > 0) {
      this.finished = true;
      this.onFinished({
        startedAt: this.startedAt!,
        endedAt: this.deps.clock.now(),
        questionsPlayed: this.revealed,
        players: [...this.players.values()]
          .filter((p) => !p.isBot)
          .map(({ id, nickname, score, totalAnswerMs }) => ({ id, nickname, score, totalAnswerMs })),
        answers: this.recorded,
      });
    }
  }

  private scheduleBots(bots: Player[]): void {
    const index = this.questionIndex;
    const clock: Clock = {
      ...this.deps.clock,
      now: () => this.deps.clock.now(),
      setTimeout: (fn, ms) => {
        const h = this.deps.clock.setTimeout(fn, ms);
        this.botTimers.push(h);
        return h;
      },
    };
    scheduleBotAnswers(bots, this.quiz.questions[index], this.shuffle, { clock, random: this.deps.random }, (id, value) =>
      this.answer(id, index, value),
    );
  }

  private nextBotName(): string {
    const taken = new Set([...this.players.values()].map((p) => p.nickname.toLowerCase()));
    for (let i = 0; ; i++) {
      const round = Math.floor(i / BOT_NAMES.length) + 1;
      const name = BOT_NAMES[i % BOT_NAMES.length] + (round > 1 ? ` ${round}` : '');
      if (!taken.has(name.toLowerCase())) return name;
    }
  }

  private startHostTimer(): void {
    this.clearHostTimer();
    this.hostTimer = this.deps.clock.setTimeout(() => {
      this.hostTimer = null;
      this.onEmpty();
    }, HOST_ABSENT_MS);
  }

  private clearHostTimer(): void {
    if (this.hostTimer !== null) this.deps.clock.clearTimeout(this.hostTimer);
    this.hostTimer = null;
  }

  private clearTimer(): void {
    for (const h of this.botTimers) this.deps.clock.clearTimeout(h);
    this.botTimers = [];
    if (this.timer !== null) this.deps.clock.clearTimeout(this.timer);
    this.timer = null;
  }

  private broadcast(): void {
    this.deps.send('host', { type: 'state', snapshot: this.snapshotFor('host') });
    for (const p of this.players.values()) {
      if (p.connected && !p.isBot) this.deps.send(p.id, { type: 'state', snapshot: this.snapshotFor(p.id) });
    }
  }
}
