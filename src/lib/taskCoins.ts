import type { FamilyData, Quest, RewardClaim, Todo, TodoStatus } from '../types';
import { FAMILY_LIST_ID } from '../types';
import { isRecurringTodo, nextDueAt } from './todoRecurrence';
import { isoWeekId } from './quest';

/** Effective kanban status for a todo. */
export function todoStatusOf(t: Todo): TodoStatus {
  if (t.status === 'todo' || t.status === 'doing' || t.status === 'done') return t.status;
  return t.completed ? 'done' : 'todo';
}

const newId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * Timing bonus, judged when the task is marked done:
 *  on or before the due time → 2×; after it but the same day → 1×;
 *  any later (next day or beyond) → 0.5×. No due date → 1×.
 */
export function coinMultiplier(dueAt: string | undefined, doneAt: Date = new Date()): number {
  if (!dueAt) return 1;
  const due = new Date(dueAt);
  if (isNaN(due.getTime())) return 1;
  if (doneAt.getTime() <= due.getTime()) return 2;
  const sameDay =
    doneAt.getFullYear() === due.getFullYear() &&
    doneAt.getMonth() === due.getMonth() &&
    doneAt.getDate() === due.getDate();
  return sameDay ? 1 : 0.5;
}

/** Card label showing what finishing the task *right now* would earn. */
export function coinBadgeText(t: Pick<Todo, 'coins' | 'dueAt' | 'completed' | 'status'>): string {
  const base = cleanCoins(t.coins);
  if (!base) return '';
  const done = t.status === 'done' || t.completed;
  if (done || !t.dueAt) return `🪙 ${base} coins`;
  const m = coinMultiplier(t.dueAt);
  const now = Math.max(1, Math.round(base * m));
  if (m === 2) return `🪙 ${now} coins if done by the due time`;
  return `🪙 ${now} coins now (${m === 1 ? 'late, 1×' : 'overdue, 0.5×'})`;
}

export function multiplierLabel(m?: number): string {
  return m === 2 ? '2× on time' : m === 0.5 ? '0.5× late' : m === 1 ? '1× same day' : '';
}

/** Coin amounts are whole numbers between 0 and 9999. */
export function cleanCoins(n: unknown): number | undefined {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v <= 0) return undefined;
  return Math.min(v, 9999);
}

/**
 * Who receives coins for a completed task: the kid whose list it is, or the kid
 * who completed a shared family task. Parents never earn coins.
 */
export function coinRecipient(data: FamilyData, todo: Todo, actorId?: string): string | undefined {
  const isKid = (id?: string) => !!id && data.members.find((m) => m.id === id)?.role === 'kid';
  if (todo.memberId && todo.memberId !== FAMILY_LIST_ID) {
    return isKid(todo.memberId) ? todo.memberId : undefined;
  }
  return isKid(actorId) ? actorId : undefined;
}

/**
 * Apply a todo status change. Completing a task that carries coins files a
 * pending claim for a parent to approve (nothing is paid yet). Un-completing
 * withdraws a claim that has not been decided.
 */
export function applyTodoStatus(
  data: FamilyData,
  todoId: string,
  status: TodoStatus,
  opts?: { actorId?: string },
): FamilyData {
  const todo = data.todos.find((t) => t.id === todoId);
  if (!todo) return data;

  const prev = todoStatusOf(todo);
  const completed = status === 'done';
  const at = new Date().toISOString();
  const rolling = completed && prev !== 'done' && isRecurringTodo(todo);

  const todos = data.todos.map((t) => {
    if (t.id !== todoId) return t;
    if (rolling) {
      return {
        ...t,
        status: 'todo' as const,
        completed: false,
        dueAt: nextDueAt(t, new Date()),
        lastCompletedAt: at,
      };
    }
    return { ...t, status, completed };
  });

  let claims = data.rewardClaims || [];
  const coins = cleanCoins(todo.coins);
  if (completed && prev !== 'done' && coins) {
    const memberId = coinRecipient(data, todo, opts?.actorId);
    const mult = coinMultiplier(todo.dueAt, new Date());
    if (memberId) {
      const claim: RewardClaim = {
        id: newId(),
        todoId,
        title: todo.text,
        coins: Math.max(1, Math.round(coins * mult)),
        baseCoins: coins,
        multiplier: mult,
        memberId,
        submittedAt: at,
        status: 'pending',
      };
      claims = [claim, ...claims].slice(0, 300);
    }
  } else if (!completed && prev === 'done') {
    // Moved back out of Done: withdraw the newest undecided claim for this task
    const idx = claims.findIndex((c) => c.todoId === todoId && c.status === 'pending');
    if (idx >= 0) claims = claims.filter((_, i) => i !== idx);
  }

  return { ...data, todos, rewardClaims: claims };
}

/** Parent approves a claim: pays the coins and writes a ledger entry. */
export function approveClaim(data: FamilyData, claimId: string, byId: string): FamilyData {
  const claim = (data.rewardClaims || []).find((c) => c.id === claimId);
  if (!claim || claim.status !== 'pending') return data;
  const at = new Date().toISOString();
  const bal = (data.coinBalances || {})[claim.memberId] ?? 0;
  return {
    ...data,
    rewardClaims: (data.rewardClaims || []).map((c) =>
      c.id === claimId ? { ...c, status: 'approved' as const, decidedAt: at, decidedById: byId } : c,
    ),
    coinBalances: { ...(data.coinBalances || {}), [claim.memberId]: bal + claim.coins },
    coinLedger: [
      {
        id: newId(),
        memberId: claim.memberId,
        delta: claim.coins,
        reason: 'task' as const,
        label: claim.title,
        refId: claim.id,
        byId,
        at,
        weekId: isoWeekId(),
      },
      ...(data.coinLedger || []),
    ].slice(0, 200),
  };
}

export function rejectClaim(data: FamilyData, claimId: string, byId: string): FamilyData {
  const claim = (data.rewardClaims || []).find((c) => c.id === claimId);
  if (!claim || claim.status !== 'pending') return data;
  const at = new Date().toISOString();
  return {
    ...data,
    rewardClaims: (data.rewardClaims || []).map((c) =>
      c.id === claimId ? { ...c, status: 'rejected' as const, decidedAt: at, decidedById: byId } : c,
    ),
  };
}

export function pendingClaims(data: FamilyData): RewardClaim[] {
  return (data.rewardClaims || []).filter((c) => c.status === 'pending');
}

/**
 * Safety net for kid accounts: whatever the UI did, a non-parent cannot add or
 * change coins on tasks, decide claims, or raise any coin balance.
 * (Client-side only — Firestore rules would be needed to stop dev-tools tampering.)
 */
export function guardKidChanges(prev: FamilyData, next: FamilyData, actorIsParent: boolean): FamilyData {
  if (actorIsParent || prev === next) return next;
  const prevTodos = new Map(prev.todos.map((t) => [t.id, t]));
  let todos = next.todos;
  if (todos !== prev.todos) {
    todos = todos.map((t) => {
      const before = prevTodos.get(t.id);
      const want = before ? before.coins : undefined;
      if (t.coins === want) return t;
      const { coins: _ignored, ...rest } = t;
      void _ignored;
      return want ? { ...rest, coins: want } : rest;
    });
  }
  const prevClaims = new Map((prev.rewardClaims || []).map((c) => [c.id, c]));
  const claims = (next.rewardClaims || []).filter((c) => {
    const before = prevClaims.get(c.id);
    if (!before) return c.status === 'pending'; // kids can only file pending claims
    return true;
  }).map((c) => {
    const before = prevClaims.get(c.id);
    return before && before.status !== c.status ? before : c;
  });
  const balances = { ...(next.coinBalances || {}) };
  for (const [id, v] of Object.entries(balances)) {
    const old = (prev.coinBalances || {})[id] ?? 0;
    if (v > old) balances[id] = old;
  }
  return { ...next, todos, rewardClaims: claims, coinBalances: balances };
}

/**
 * One-off conversion of ChoreQuest data into coin tasks. Old rows stay in
 * `chores` untouched (nothing is deleted); they just stop being used.
 */
export function migrateQuestsToTasks(data: FamilyData): FamilyData {
  if (data.questsMigrated) return data;
  const quests: Quest[] = data.chores || [];
  let todos = data.todos;
  let claims = data.rewardClaims || [];
  const at = new Date().toISOString();

  // Tasks linked to a quest inherit its coins
  todos = todos.map((t) => {
    if (!t.questId || t.coins) return t;
    const q = quests.find((x) => x.id === t.questId);
    const coins = cleanCoins(q?.coins);
    return coins ? { ...t, coins } : t;
  });

  for (const q of quests) {
    const coins = cleanCoins(q.coins);
    if (q.status === 'pending') {
      const memberId = creditMemberForQuest(data, q);
      if (memberId && coins) {
        claims = [
          {
            id: newId(),
            todoId: q.todoId || '',
            title: q.title,
            coins,
            memberId,
            submittedAt: q.submittedAt || at,
            status: 'pending' as const,
          },
          ...claims,
        ];
      }
    }
  }
  return { ...data, todos, rewardClaims: claims, questsMigrated: true };
}

/** Member who would be paid for a legacy pending quest. */
function creditMemberForQuest(data: FamilyData, quest: Quest): string | undefined {
  const forId = quest.submittedById || quest.approvedForId;
  if (!forId) return undefined;
  const member = data.members.find((m) => m.id === forId);
  if (member?.role === 'parent' && quest.todoId) {
    const todo = data.todos.find((t) => t.id === quest.todoId);
    if (todo?.memberId && todo.memberId !== FAMILY_LIST_ID) return todo.memberId;
  }
  return member?.role === 'kid' ? forId : undefined;
}
