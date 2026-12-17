import { isDeepStrictEqual } from 'node:util';
import type { PlatformCode, PlatformContest, PlatformData, PlatformFetcher, PlatformPageReader } from './data-types.js';
export type { PlatformCode, PlatformFetcher, PlatformPageReader, PlatformRequestOptions } from './data-types.js';

/** Saved snapshots are passed through; nested stored fields are not validated here. */
export type PlatformSnapshot = Record<string, unknown>;

export interface PlatformServiceOptions {
  read(name: 'platforms.json', fallback: PlatformSnapshot): unknown;
  save(name: 'platforms.json', snapshot: PlatformSnapshot): void;
  fetcher?: PlatformFetcher;
  readPage?: PlatformPageReader;
  now?: () => string;
}

export interface PlatformService {
  state(): PlatformSnapshot;
  bind(platform: unknown, url: unknown): Promise<PlatformSnapshot>;
  refresh(platform: unknown): Promise<PlatformSnapshot>;
  unbind(platform: unknown): PlatformSnapshot;
  isBusy(): boolean;
}

// The generated service and collector live beside each other in electron/.
const { parseProfileLink, fetchPlatform, AT_RECENT_DAYS } = require('./platform-data.cjs') as typeof import('./data.cjs');

function mergeAtCoderRefresh(previous: unknown, fresh: PlatformData, now: number): PlatformData {
  const cached = previous as Partial<PlatformData> | null | undefined;
  if (typeof cached?.profileUrl !== 'string' || cached.profileUrl.toLowerCase() !== fresh.profileUrl.toLowerCase()) return fresh;

  const cachedContests = Array.isArray(cached.contests) ? cached.contests : [];
  const cachedHistory = Array.isArray(cached.ratingHistory) ? cached.ratingHistory : [];
  const recent = (row: PlatformContest) => {
    const end = Date.parse(row?.date ?? '');
    return end >= now - AT_RECENT_DAYS * 86400000 && end <= now;
  };
  const contestKey = (row: PlatformContest) => JSON.stringify([row.url, Date.parse(row.date ?? '')]);
  const cachedScores = new Map([...cachedHistory, ...cachedContests].filter(row => row?.url).map(row => [contestKey(row), row]));
  const retainScore = (row: PlatformContest): PlatformContest => {
    const prior = row.url ? cachedScores.get(contestKey(row)) : undefined;
    if (!prior) return row;
    const previousTotal = prior.problemCount;
    const previousSolved = prior.solvedCount;
    const problemCount = row.problemCount ?? (typeof previousTotal === 'number' && Number.isSafeInteger(previousTotal) && previousTotal > 0 ? previousTotal : null);
    // Older snapshots inferred zero from a missing submission match.
    const confirmedPrior = typeof previousSolved === 'number' && Number.isSafeInteger(previousSolved)
      && (previousSolved > 0 || (previousSolved === 0 && typeof cached.atContestHistoryAvailable === 'boolean'));
    const solvedCount = row.solvedCount ?? (confirmedPrior && (problemCount === null || previousSolved <= problemCount) ? previousSolved : null);
    return { ...row, solvedCount, problemCount };
  };
  if (!fresh.atContestHistoryAvailable) {
    fresh.contests = cachedContests.filter(recent).map(row => retainScore({ ...row, solvedCount: null }));
    fresh.ratingHistory = cachedHistory.filter(row => row && typeof row === 'object').map(row => retainScore({ ...row, solvedCount: null }));
  } else {
    fresh.contests = fresh.contests.map(retainScore);
    const refreshedScores = new Map(fresh.contests.filter(row => row.url).map(row => [contestKey(row), row]));
    fresh.ratingHistory = fresh.ratingHistory.map(row => {
      const recentScore = row.url ? refreshedScores.get(contestKey(row)) : undefined;
      return recentScore ? { ...row, solvedCount: recentScore.solvedCount, problemCount: recentScore.problemCount } : retainScore(row);
    });
  }
  fresh.rating ??= cached.rating ?? null;
  fresh.maxRating ??= cached.maxRating ?? null;
  fresh.ratedContests ??= cached.ratedContests ?? null;
  fresh.solvedCount ??= cached.solvedCount ?? null;
  fresh.submissionCount = cached.submissionCount ?? null;
  if (cached.submissionCount !== null && cached.submissionCount !== undefined) fresh.submissionCountNote = cached.submissionCountNote;
  if (cached.activity?.complete === true) fresh.activity = cached.activity;
  return fresh;
}

// Bindings and public snapshots belong to this device, independently of GitHub login.
export function createPlatformService({ read, save, fetcher, readPage, now = () => new Date().toISOString() }: PlatformServiceOptions): PlatformService {
  const running = new Set<PlatformCode>();
  function state(): PlatformSnapshot {
    const value = read('platforms.json', {});
    return value && typeof value === 'object' && !Array.isArray(value) ? value as PlatformSnapshot : {};
  }
  function code(value: unknown): asserts value is PlatformCode {
    if (value !== 'CF' && value !== 'AT' && value !== 'LG' && value !== 'NC' && value !== 'LC') throw new Error('不支持的平台');
  }
  function lock(platform: unknown): asserts platform is PlatformCode {
    code(platform);
    if (running.has(platform)) throw new Error('该平台正在查询，请稍候');
    running.add(platform);
  }
  async function bind(platform: unknown, url: unknown): Promise<PlatformSnapshot> {
    lock(platform);
    try {
      const binding = parseProfileLink(platform, url);
      const data = await fetchPlatform(binding, { fetcher, readPage, now: () => Date.parse(now()) });
      const next = state();
      next[platform] = { binding: { ...binding, username: data.username }, data, updatedAt: now(), attemptedAt: now(), error: '' };
      save('platforms.json', next);
      return state();
    } finally { running.delete(platform); }
  }
  async function refresh(platform: unknown): Promise<PlatformSnapshot> {
    lock(platform);
    try {
      // Only property access is described: preserve legacy optional access and spreading,
      // including malformed stored primitives, without asserting a persisted entry model.
      const entry = state()[platform] as { binding?: unknown; data?: unknown; error?: unknown } | null | undefined;
      if (!entry?.binding) throw new Error('请先绑定账号');
      try {
        const atRefresh = platform === 'AT';
        const attemptedAt = now();
        const clock = Date.parse(attemptedAt);
        const fresh = await fetchPlatform(entry.binding, { fetcher, readPage, atRecentOnly: atRefresh, now: () => clock });
        const data = atRefresh ? mergeAtCoderRefresh(entry.data, fresh, clock) : fresh;
        if (!atRefresh || entry.error || !isDeepStrictEqual(entry.data, data)) {
          const next = state();
          next[platform] = { ...entry, binding: { ...entry.binding as object, username: data.username }, data, updatedAt: attemptedAt, attemptedAt, error: '' };
          save('platforms.json', next);
        }
      } catch (error) {
        const next = state();
        next[platform] = { ...entry, attemptedAt: now(), error: String((error as { message?: unknown } | null)?.message || '查询失败').slice(0, 500) };
        save('platforms.json', next);
      }
      return state();
    } finally { running.delete(platform); }
  }
  function unbind(platform: unknown): PlatformSnapshot {
    code(platform);
    if (running.has(platform)) throw new Error('该平台正在查询，请稍候');
    const next = state();
    delete next[platform];
    save('platforms.json', next);
    return state();
  }
  return { state, bind, refresh, unbind, isBusy: () => running.size > 0 };
}
