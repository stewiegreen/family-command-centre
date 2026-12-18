import { Check, Coins, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../../components/ui/Avatar';
import { approveClaim, multiplierLabel, pendingClaims, rejectClaim } from '../../lib/taskCoins';
import { fireConfetti } from '../../lib/confetti';

/**
 * Coin tasks waiting for approval.
 * Parents get approve / reject buttons; kids just see what is pending for them.
 */
export function RewardClaims({ className = '' }: { className?: string }) {
  const { data, update, isParent, currentUser, getMember } = useApp();
  const myId = currentUser?.id || data.settings.currentUserId;
  const claims = pendingClaims(data).filter((c) => isParent || c.memberId === myId);
  if (claims.length === 0) return null;

  return (
    <section
      aria-label="Coins waiting for approval"
      className={`rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 ${className}`}
    >
      <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
        <Coins className="w-4 h-4 text-amber-600" />
        {isParent ? 'To approve' : 'Waiting for approval'}
        <span className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-full bg-surface-2 text-muted">
          {claims.length}
        </span>
      </h2>
      <ul className="space-y-1.5">
        {claims.map((c) => {
          const kid = getMember(c.memberId);
          return (
            <li
              key={c.id}
              className="flex items-center gap-2 rounded-xl bg-surface border border-border px-3 py-2"
            >
              {kid && <Avatar {...kid} size="sm" profileId={kid.id} />}
              <div className="min-w-0 flex-1">
                <p className="text-sm text-fg truncate">{c.title}</p>
                <p className="text-[11px] text-muted">
                  {kid?.name || 'Someone'} · <span className="text-amber-600 font-medium">+{c.coins} coins</span>
                  {multiplierLabel(c.multiplier) && ` (${c.baseCoins} × ${multiplierLabel(c.multiplier)})`}
                </p>
              </div>
              {isParent ? (
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Reject ${c.title}`}
                    onClick={() => currentUser && update((d) => rejectClaim(d, c.id, currentUser.id))}
                    className="p-2 rounded-lg text-muted hover:text-danger hover:bg-nav-hover"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Approve ${c.title}`}
                    onClick={() => {
                      if (!currentUser) return;
                      update((d) => approveClaim(d, c.id, currentUser.id));
                      fireConfetti({ count: 60, power: 10, origin: { x: 0.5, y: 0.4 } });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-accent text-white text-xs font-semibold"
                  >
                    <Check className="w-4 h-4" /> Approve
                  </button>
                </div>
              ) : (
                <span className="text-[11px] text-muted shrink-0">Pending</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
