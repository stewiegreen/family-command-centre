import type { FamilyData, FamilyGame, GameStatEntry, GameStatKey, GameStats } from '../types';

export const GAME_LABELS: Record<GameStatKey, string> = {
  wordle: 'Wordle',
  word500: 'Word500',
  tictactoe: 'Tic-Tac-Toe',
  tictactoe_infinite: 'Infinite Tic-Tac-Toe',
  connect4: 'Connect 4',
  battleship: 'Battleship',
};
export const GAME_ICONS: Record<GameStatKey, string> = {
  wordle: '🟩',
  word500: '🔢',
  tictactoe: '❌',
  tictactoe_infinite: '♾️',
  connect4: '🔴',
  battleship: '🚢',
};
export const DAILY_GAMES: GameStatKey[] = ['wordle', 'word500'];
export const VERSUS_GAMES: GameStatKey[] = ['tictactoe', 'tictactoe_infinite', 'connect4', 'battleship'];

const blank = (): GameStatEntry => ({ played: 0, won: 0, lost: 0, drawn: 0, streak: 0, bestStreak: 0 });

function dayBefore(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function withEntry(stats: GameStats | undefined, memberId: string, game: GameStatKey, fn: (e: GameStatEntry) => GameStatEntry): GameStats {
  const all = { ...(stats || {}) };
  const mine = { ...(all[memberId] || {}) };
  mine[game] = fn({ ...blank(), ...(mine[game] || {}) });
  all[memberId] = mine;
  return all;
}

/** Record the first finish of a daily Wordle / Word500. */
export function recordDailyResult(
  stats: GameStats | undefined,
  game: 'wordle' | 'word500',
  memberId: string,
  day: string,
  outcome: { won: boolean; guesses: number; points?: number },
): GameStats {
  return withEntry(stats, memberId, game, (e) => {
    const next: GameStatEntry = { ...e, played: e.played + 1, lastAt: new Date().toISOString() };
    if (outcome.won) {
      next.won += 1;
      next.streak = e.lastWinDay === dayBefore(day) ? e.streak + 1 : e.lastWinDay === day ? e.streak : 1;
      next.bestStreak = Math.max(e.bestStreak, next.streak);
      next.lastWinDay = day;
      next.dist = { ...(e.dist || {}), [outcome.guesses]: ((e.dist || {})[outcome.guesses] || 0) + 1 };
      if (outcome.points) next.points = (e.points || 0) + outcome.points;
    } else {
      next.lost += 1;
      next.streak = 0;
    }
    return next;
  });
}

/** My result in a finished multiplayer game, or null if I wasn't in it / not finished. */
export function myGameResult(g: FamilyGame, myId: string): { result: 'win' | 'loss' | 'draw'; opponentId?: string } | null {
  if (g.status !== 'finished' || !g.winner) return null;
  const amHost = g.hostMemberId === myId;
  const amGuest = g.guestMemberId === myId;
  if (!amHost && !amGuest) return null;
  const opponentId = (amHost ? g.guestMemberId : g.hostMemberId) || undefined;
  if (g.winner === 'draw') return { result: 'draw', opponentId };
  const hostWon = g.winner === 'X' || g.winner === 'R' || g.winner === 'host';
  return { result: hostWon === amHost ? 'win' : 'loss', opponentId };
}

/** Count any finished games of mine that haven't been counted yet. Returns the same object if nothing to do. */
export function recordFinishedGames(data: FamilyData, games: FamilyGame[], myId: string): FamilyData {
  let stats = data.gameStats;
  let changed = false;
  for (const g of games) {
    const key = g.type as GameStatKey;
    if (!(key in GAME_LABELS)) continue;
    const r = myGameResult(g, myId);
    if (!r) continue;
    if ((stats?.[myId]?.[key]?.seen || []).includes(g.id)) continue;
    changed = true;
    stats = withEntry(stats, myId, key, (e) => {
      const vs = { ...(e.vs || {}) };
      if (r.opponentId) {
        const cur = vs[r.opponentId] || { w: 0, l: 0, d: 0 };
        vs[r.opponentId] = {
          w: cur.w + (r.result === 'win' ? 1 : 0),
          l: cur.l + (r.result === 'loss' ? 1 : 0),
          d: cur.d + (r.result === 'draw' ? 1 : 0),
        };
      }
      const win = r.result === 'win';
      const streak = win ? e.streak + 1 : 0;
      return {
        ...e,
        played: e.played + 1,
        won: e.won + (win ? 1 : 0),
        lost: e.lost + (r.result === 'loss' ? 1 : 0),
        drawn: e.drawn + (r.result === 'draw' ? 1 : 0),
        streak,
        bestStreak: Math.max(e.bestStreak, streak),
        vs,
        seen: [g.id, ...(e.seen || [])].slice(0, 40),
        lastAt: new Date().toISOString(),
      };
    });
  }
  return changed ? { ...data, gameStats: stats } : data;
}
