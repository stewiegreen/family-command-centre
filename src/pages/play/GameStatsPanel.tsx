import { useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../../components/ui/Avatar';
import { Card } from '../../components/ui/Card';
import { cn } from '../../lib/cn';
import { GAME_ICONS, GAME_LABELS, DAILY_GAMES, VERSUS_GAMES } from '../../lib/gameStats';
import type { GameStatEntry, GameStatKey } from '../../types';

const ALL: GameStatKey[] = [...DAILY_GAMES, ...VERSUS_GAMES];

/** Family leaderboard and personal breakdown for every game on the Play page. */
export function GameStatsPanel({ memberId }: { memberId?: string }) {
  const { data, getMember } = useApp();
  const [game, setGame] = useState<GameStatKey>('wordle');
  const players = data.members.filter((m) => m.role !== 'media');
  const stats = data.gameStats || {};
  const isDaily = DAILY_GAMES.includes(game);

  const rows = useMemo(
    () =>
      players
        .map((m) => ({ m, e: stats[m.id]?.[game] as GameStatEntry | undefined }))
        .filter((r) => r.e && r.e.played > 0)
        .sort((a, b) => b.e!.won - a.e!.won || b.e!.bestStreak - a.e!.bestStreak),
    [players, stats, game],
  );

  const [focusId, setFocusId] = useState<string | undefined>(memberId);
  const focus = (focusId && stats[focusId]?.[game]) || undefined;
  const dist = focus?.dist || {};
  const maxDist = Math.max(1, ...Object.values(dist));
  const maxGuess = game === 'word500' ? 8 : 6;

  return (
    <Card className="p-4 space-y-3">
      <h2 className="text-sm font-bold text-fg flex items-center gap-2">
        <Trophy className="w-4 h-4 text-amber-500" /> Family stats
      </h2>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Game">
        {ALL.map((g) => (
          <button
            key={g}
            role="tab"
            aria-selected={game === g}
            type="button"
            onClick={() => setGame(g)}
            className={cn(
              'px-2.5 py-1.5 rounded-lg text-xs border',
              game === g ? 'border-accent bg-accent/15 text-accent font-semibold' : 'border-border text-muted hover:text-fg',
            )}
          >
            {GAME_ICONS[g]} {GAME_LABELS[g]}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted py-4 text-center">
          No {GAME_LABELS[game]} results yet. Stats start counting from your first finished game.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted text-left">
                <th className="py-1 pr-2 font-medium">Player</th>
                <th className="px-2 font-medium text-right">Played</th>
                <th className="px-2 font-medium text-right">Won</th>
                {!isDaily && <th className="px-2 font-medium text-right">Lost</th>}
                <th className="px-2 font-medium text-right">{isDaily ? 'Streak' : 'Win %'}</th>
                <th className="pl-2 font-medium text-right">Best</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ m, e }, i) => {
                const look = getMember(m.id) || m;
                return (
                  <tr
                    key={m.id}
                    onClick={() => setFocusId(m.id)}
                    className={cn('border-t border-border cursor-pointer hover:bg-nav-hover', focusId === m.id && 'bg-accent/10')}
                  >
                    <td className="py-1.5 pr-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-4 text-xs text-muted tabular-nums">{i === 0 ? '🥇' : i + 1}</span>
                        <Avatar {...look} size="sm" profileId={m.id} />
                        <span className="truncate text-fg">{look.name}</span>
                      </span>
                    </td>
                    <td className="px-2 text-right tabular-nums">{e!.played}</td>
                    <td className="px-2 text-right tabular-nums font-semibold">{e!.won}</td>
                    {!isDaily && <td className="px-2 text-right tabular-nums">{e!.lost}</td>}
                    <td className="px-2 text-right tabular-nums">
                      {isDaily ? e!.streak : `${Math.round((e!.won / Math.max(1, e!.played)) * 100)}%`}
                    </td>
                    <td className="pl-2 text-right tabular-nums">{e!.bestStreak}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {focus && isDaily && (
        <div className="space-y-1 pt-1">
          <p className="text-xs font-semibold text-muted">
            {getMember(focusId!)?.name}'s wins by guesses
            {game === 'word500' && focus.points ? ` · ${focus.points} points` : ''}
          </p>
          {Array.from({ length: maxGuess }, (_, i) => i + 1).map((n) => {
            const v = dist[n] || 0;
            return (
              <div key={n} className="flex items-center gap-2 text-xs">
                <span className="w-3 tabular-nums text-muted">{n}</span>
                <div className="flex-1 h-4 rounded bg-inset overflow-hidden">
                  <div className="h-full bg-accent/70" style={{ width: `${(v / maxDist) * 100}%`, minWidth: v ? '1.25rem' : 0 }} />
                </div>
                <span className="w-5 tabular-nums text-right text-fg">{v}</span>
              </div>
            );
          })}
        </div>
      )}

      {focus && !isDaily && focus.vs && Object.keys(focus.vs).length > 0 && (
        <div className="space-y-1 pt-1">
          <p className="text-xs font-semibold text-muted">{getMember(focusId!)?.name} against…</p>
          {Object.entries(focus.vs).map(([oid, r]) => (
            <p key={oid} className="text-sm text-fg flex items-center gap-2">
              <Avatar {...(getMember(oid) || { name: '?' })} size="sm" />
              <span className="flex-1 truncate">{getMember(oid)?.name || 'Someone'}</span>
              <span className="tabular-nums text-muted">
                {r.w}–{r.l}
                {r.d ? `–${r.d}` : ''}
              </span>
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
