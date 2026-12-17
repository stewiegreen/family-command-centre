import { useEffect, useMemo, useState } from 'react';
import { MonitorPlay, Play, Square } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import type { ScreenTimerSession } from '../../types';
import { formatCountdown } from '../../lib/screenTimer';
import { cn } from '../../lib/cn';

/**
 * "Use Screen Time": spend minutes from the bank with a countdown timer.
 * Kids use it for themselves; parents pick which kid.
 */
export function ScreenTimePanel() {
  const { data, update, currentUser, isParent, getMember } = useApp();
  const me = currentUser;
  const myId = me?.id || data.settings.currentUserId;
  const kids = useMemo(() => data.members.filter((m) => m.role === 'kid'), [data.members]);
  const screenTimeMap = data.screenTime || {};
  const screenTimers = data.screenTimers || {};

  const [spendMins, setSpendMins] = useState(30);
  const [timerLabel, setTimerLabel] = useState('');
  const [now, setNow] = useState(Date.now());
  const [memberId, setMemberId] = useState(() =>
    isParent ? data.members.find((m) => m.role === 'kid')?.id || myId : myId,
  );

  useEffect(() => {
    if (isParent) {
      if (!kids.some((k) => k.id === memberId)) setMemberId(kids[0]?.id || myId);
    } else if (memberId !== myId) {
      setMemberId(myId);
    }
  }, [isParent, kids, memberId, myId]);

  const balance = screenTimeMap[memberId] ?? 0;
  const activeTimer = screenTimers[memberId];

  useEffect(() => {
    if (!Object.keys(screenTimers).length) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [Object.keys(screenTimers).length]);

  const remainingSec = activeTimer
    ? Math.max(0, Math.ceil((new Date(activeTimer.endsAt).getTime() - now) / 1000))
    : 0;

  const start = () => {
    if (!me) return;
    const m = Math.floor(spendMins);
    if (m <= 0) return;
    if (balance < m) {
      alert(`Only ${balance} minutes available.`);
      return;
    }
    if (screenTimers[memberId]) {
      alert('A timer is already running for this person. Stop it first.');
      return;
    }
    const startedAt = new Date().toISOString();
    const session: ScreenTimerSession = {
      memberId,
      byId: me.id,
      startedAt,
      endsAt: new Date(Date.now() + m * 60_000).toISOString(),
      totalMin: m,
      label: timerLabel.trim() || undefined,
    };
    update((d) => {
      const current = (d.screenTime || {})[memberId] ?? 0;
      if (current < m) return d;
      return {
        ...d,
        screenTime: { ...(d.screenTime || {}), [memberId]: current - m },
        screenTimeLog: [
          {
            id: crypto.randomUUID(),
            memberId,
            delta: -m,
            reason: `Timer: ${timerLabel.trim() || 'screen time'} (${m}m)`,
            byId: me.id,
            at: startedAt,
          },
          ...(d.screenTimeLog || []),
        ].slice(0, 100),
        screenTimers: { ...(d.screenTimers || {}), [memberId]: session },
      };
    });
    setTimerLabel('');
  };

  const stop = () => {
    if (!me || !activeTimer) return;
    const leftMs = Math.max(0, new Date(activeTimer.endsAt).getTime() - Date.now());
    const refund = Math.floor(leftMs / 60_000);
    if (!confirm(refund > 0 ? `Stop timer and refund ${refund} unused minute(s)?` : 'Stop timer?')) return;
    update((d) => {
      const nextTimers = { ...(d.screenTimers || {}) };
      delete nextTimers[memberId];
      const st = { ...(d.screenTime || {}) };
      let log = d.screenTimeLog || [];
      if (refund > 0) {
        st[memberId] = (st[memberId] ?? 0) + refund;
        log = [
          {
            id: crypto.randomUUID(),
            memberId,
            delta: refund,
            reason: `Timer stopped early — refund ${refund}m`,
            byId: me.id,
            at: new Date().toISOString(),
          },
          ...log,
        ].slice(0, 100);
      }
      return { ...d, screenTimers: nextTimers, screenTime: st, screenTimeLog: log };
    });
  };

  if (!me || me.role === 'media') return null;
  if (isParent && kids.length === 0) return null;

  return (
    <Card className="!p-4 lg:!p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MonitorPlay className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-sm font-semibold text-fg">Use Screen Time</h2>
        </div>
        <span className="text-xs text-muted tabular-nums">{balance}m bank</span>
      </div>
      <p className="text-[11px] text-muted">
        Starts a countdown and spends from the bank. Stop early to refund unused minutes.
      </p>

      {isParent && (
        <div
          className={cn(
            'grid gap-2 w-full',
            kids.length === 1 && 'grid-cols-1',
            kids.length === 2 && 'grid-cols-2',
            kids.length >= 3 && 'grid-cols-3',
          )}
        >
          {kids.map((k) => {
            const look = getMember(k.id) || k;
            const bal = screenTimeMap[k.id] ?? 0;
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => setMemberId(k.id)}
                className={cn(
                  'flex items-center gap-2.5 px-3 py-2.5 rounded-xl border-2 text-left transition-colors min-h-[3.25rem]',
                  memberId === k.id
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-border bg-inset hover:bg-nav-hover hover:border-border-strong',
                )}
              >
                <Avatar {...look} size="md" className="!w-11 !h-11 !text-2xl !rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg truncate">
                    {look.name}
                    {screenTimers[k.id] ? ' ⏱' : ''}
                  </p>
                  <p className={cn('text-[11px] tabular-nums font-medium', bal > 0 ? 'text-sky-600' : 'text-faint')}>
                    {bal}m bank
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {activeTimer ? (
        <div className="rounded-xl border border-accent/40 bg-accent/10 p-4 text-center space-y-2">
          <p className="text-xs text-muted">
            {activeTimer.label || 'Screen time'} · {getMember(activeTimer.memberId)?.name}
          </p>
          <p
            className={cn(
              'text-4xl font-bold tabular-nums tracking-tight',
              remainingSec <= 60 ? 'text-warn' : 'text-fg',
            )}
          >
            {formatCountdown(remainingSec)}
          </p>
          <Button size="sm" variant="secondary" onClick={stop}>
            <Square className="w-3.5 h-3.5" /> Stop · refund leftover
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[15, 30, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                disabled={m > balance}
                onClick={() => setSpendMins(m)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs border tabular-nums',
                  spendMins === m
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-border text-muted hover:text-fg',
                  m > balance && 'opacity-40 cursor-not-allowed',
                )}
              >
                {m}m
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              aria-label="Minutes"
              min={1}
              value={spendMins}
              onChange={(e) => setSpendMins(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-20 rounded-xl border border-border bg-inset px-3 py-2 text-sm text-fg outline-none focus:border-accent tabular-nums"
            />
            <input
              value={timerLabel}
              onChange={(e) => setTimerLabel(e.target.value)}
              placeholder="What? (Nintendo…)"
              className="flex-1 min-w-0 rounded-xl border border-border bg-inset px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            />
          </div>
          <Button size="sm" className="w-full" disabled={balance < spendMins || spendMins <= 0} onClick={start}>
            <Play className="w-3.5 h-3.5" /> Start · spend {Math.floor(spendMins)}m
          </Button>
          {balance <= 0 && (
            <p className="text-xs text-warn">No minutes in the bank — buy some below.</p>
          )}
        </div>
      )}
    </Card>
  );
}
