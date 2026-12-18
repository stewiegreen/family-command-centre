/**
 * Homescreen coins widget: balances, approvals waiting, screen-time bank.
 * Flips to the screen timer on the back.
 */
import { Coins, MonitorPlay, Store } from 'lucide-react';
import { FlipCard } from '../../components/FlipCard';
import { ScreenTimerCard } from '../../components/ScreenTimerCard';
import { Avatar } from '../../components/ui/Avatar';
import { Card } from '../../components/ui/Card';
import { RewardClaims } from '../tasks/RewardClaims';
import type { Member } from '../../types';

export function CoinsHomeCard({
  isParent,
  myId,
  kids,
  coinBalances,
  screenTimeMap,
  pendingCount,
  getMember,
  onOpenShop,
}: {
  isParent: boolean;
  myId: string;
  kids: Member[];
  coinBalances: Record<string, number>;
  screenTimeMap: Record<string, number>;
  pendingCount: number;
  getMember: (id: string) => Member | undefined;
  onOpenShop: () => void;
}) {
  const shown = isParent ? kids : kids.filter((k) => k.id === myId);
  return (
    <FlipCard
      storageKey="coins-timer"
      frontLabel="Coins"
      backLabel="Timer"
      frontBadge={isParent && pendingCount > 0 ? `${pendingCount} to approve` : undefined}
      front={
        <Card className="!p-4 lg:!p-5 space-y-3 h-full flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-fg flex items-center gap-2 text-lg">
              <Coins className="w-4 h-4 text-amber-500" /> Coins
            </h2>
            <button
              type="button"
              onClick={onOpenShop}
              className="text-xs text-accent inline-flex items-center gap-1"
            >
              <Store className="w-3.5 h-3.5" /> Shop →
            </button>
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-muted">Coins are earned by kids completing tasks.</p>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {shown.map((k) => {
                const m = getMember(k.id) || k;
                return (
                  <li
                    key={k.id}
                    className="flex items-center gap-3 rounded-xl border border-border bg-inset/50 px-3 py-2"
                  >
                    <Avatar {...m} size="sm" profileId={k.id} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-fg truncate">{m.name}</p>
                      <p className="text-xs text-muted flex items-center gap-2 tabular-nums">
                        <span className="text-amber-600 font-semibold">🪙 {coinBalances[k.id] ?? 0}</span>
                        <span className="inline-flex items-center gap-0.5">
                          <MonitorPlay className="w-3 h-3" /> {screenTimeMap[k.id] ?? 0}m
                        </span>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <RewardClaims />
        </Card>
      }
      back={<ScreenTimerCard />}
    />
  );
}
