// src/pages/chores/RatesTab.tsx
//
// Parents-only: manual coin and screen-time adjustments.

import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { isoWeekId } from '../../lib/quest';
import { cn } from '../../lib/cn';

function newId() {
  return crypto.randomUUID();
}

export function RatesTab() {
  const { data, update, currentUser, getMember } = useApp();
  const me = currentUser;
  const coinBalances = data.coinBalances || {};
  const screenTimeMap = data.screenTime || {};

  const [adjKidId, setAdjKidId] = useState('');
  // String state so users can type "-" without the controlled Number() eating it
  const [adjCoins, setAdjCoins] = useState('');
  const [adjScreen, setAdjScreen] = useState('');
  const [adjNote, setAdjNote] = useState('');
  const [adjMsg, setAdjMsg] = useState('');

  // Default to the first kid once on mount.
  useEffect(() => {
    const first = (data.members || []).filter((m) => m.role === 'kid')[0];
    setAdjKidId((prev) => prev || first?.id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kids = (data.members || []).filter((m) => m.role === 'kid');
  const kidId = adjKidId || kids[0]?.id || '';
  const coins = coinBalances[kidId] ?? 0;
  const screen = screenTimeMap[kidId] ?? 0;

  const applyAdjustment = () => {
    if (!kidId || !me) return;
    const coinD = Math.trunc(Number(adjCoins) || 0);
    const screenD = Math.trunc(Number(adjScreen) || 0);
    if (!coinD && !screenD) return;
    const at = new Date().toISOString();
    const weekId = isoWeekId();
    const note = adjNote.trim() || 'Manual adjustment';
    update((d) => {
      let next = { ...d };
      if (coinD) {
        const prevC = next.coinBalances?.[kidId] ?? 0;
        const newC = Math.max(0, prevC + coinD);
        const entry = {
          id: `adjust:${kidId}:${at}`,
          memberId: kidId,
          delta: coinD,
          reason: 'adjust' as const,
          label: note,
          byId: me.id,
          at,
          weekId,
        };
        next = {
          ...next,
          coinBalances: {
            ...(next.coinBalances || {}),
            [kidId]: newC,
          },
          coinLedger: [entry, ...(next.coinLedger || [])].slice(0, 200),
        };
      }
      if (screenD) {
        const prevS = next.screenTime?.[kidId] ?? 0;
        const newS = Math.max(0, prevS + screenD);
        next = {
          ...next,
          screenTime: {
            ...(next.screenTime || {}),
            [kidId]: newS,
          },
          screenTimeLog: [
            {
              id: newId(),
              memberId: kidId,
              delta: screenD,
              reason: note,
              byId: me.id,
              at,
            },
            ...(next.screenTimeLog || []),
          ].slice(0, 100),
        };
      }
      return next;
    });
    const parts: string[] = [];
    if (coinD) parts.push(`${coinD > 0 ? '+' : ''}${coinD} coins`);
    if (screenD) parts.push(`${screenD > 0 ? '+' : ''}${screenD}m screen`);
    setAdjMsg(`Applied ${parts.join(', ')} to ${getMember(kidId)?.name || 'kid'}.`);
    setAdjCoins('');
    setAdjScreen('');
    setAdjNote('');
  };

  return (
    <section className="space-y-4">
      {/* Manual balance adjustments — fix mistakes / test */}
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted mb-1">
          Adjust balances
        </h2>
        <p className="text-xs text-muted mb-3">
          Add or subtract coins or screen minutes for a kid. Use negative numbers to
          remove. Written to the ledger so you can see what changed.
        </p>
        <Card className="!p-4 space-y-4">
          <div>
            <label className="text-xs text-muted mb-1 block">Kid</label>
            <div className="flex flex-wrap gap-2">
              {kids.map((k) => {
                const look = getMember(k.id) || k;
                const on = kidId === k.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setAdjKidId(k.id);
                      setAdjMsg('');
                    }}
                    className={cn(
                      'flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-sm transition-colors',
                      on
                        ? 'border-accent bg-accent/10 text-fg'
                        : 'border-border text-muted hover:bg-nav-hover',
                    )}
                  >
                    <Avatar {...look} size="sm" className="!w-7 !h-7 !text-sm" />
                    {look.name}
                  </button>
                );
              })}
            </div>
          </div>

          {kidId ? (
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-inset border border-border px-2 py-2">
                <p className="text-lg font-bold text-fg tabular-nums">{coins}</p>
                <p className="text-[11px] text-muted">Coins</p>
              </div>
              <div className="rounded-xl bg-inset border border-border px-2 py-2">
                <p className="text-lg font-bold text-sky-500 tabular-nums">{screen}m</p>
                <p className="text-[11px] text-muted">Screen bank</p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">No kids in the family yet.</p>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted mb-1 block">Coins delta</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="-?[0-9]*"
                className="w-full rounded-xl border border-border bg-inset px-3 py-2 text-fg text-sm outline-none focus:border-accent"
                value={adjCoins}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (v === '' || v === '-' || /^-?\d+$/.test(v)) setAdjCoins(v);
                }}
                placeholder="e.g. 10 or -5"
              />
            </div>
            <div>
              <label className="text-xs text-muted mb-1 block">Screen minutes delta</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="-?[0-9]*"
                className="w-full rounded-xl border border-border bg-inset px-3 py-2 text-fg text-sm outline-none focus:border-accent"
                value={adjScreen}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (v === '' || v === '-' || /^-?\d+$/.test(v)) setAdjScreen(v);
                }}
                placeholder="e.g. 15 or -10"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-muted mb-1 block">Note (optional)</label>
            <input
              className="w-full rounded-xl border border-border bg-inset px-3 py-2 text-fg text-sm outline-none focus:border-accent"
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              placeholder="e.g. Fix double-credit bug"
            />
          </div>

          {adjMsg ? <p className="text-xs text-accent">{adjMsg}</p> : null}

          <Button
            disabled={
              !kidId ||
              ![adjCoins, adjScreen].some((s) => s !== '' && s !== '-' && Number(s) !== 0)
            }
            onClick={applyAdjustment}
          >
            Apply adjustment
          </Button>
        </Card>
      </div>
    </section>
  );
}
