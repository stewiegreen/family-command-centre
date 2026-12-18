/**
 * Firebase is loaded on demand so local-only users never download Auth/Firestore.
 */
import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { FamilyData, FirebaseConfig, Invite, JournalEntry, Member, Message, Role, TicTacToeGame, TicCell, Connect4Game, Connect4Cell, FamilyGame, BattleshipGame, BattleshipShot, Fleet, GameChatMessage } from '../types';
import { MEMBER_COLORS, MEMBER_EMOJIS, migratePayload } from './defaults';
import { makeFamilyCode, makeInviteCode, uid } from './uid';
import { CURRENT_USER_KEY, FAMILY_ID_KEY } from './storage';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let loading: Promise<void> | null = null;

type AppMod = typeof import('firebase/app');
type AuthMod = typeof import('firebase/auth');
type FsMod = typeof import('firebase/firestore');

let appMod: AppMod | null = null;
let authMod: AuthMod | null = null;
let fsMod: FsMod | null = null;

async function loadModules(): Promise<{ appMod: AppMod; authMod: AuthMod; fsMod: FsMod }> {
  if (appMod && authMod && fsMod) return { appMod, authMod, fsMod };
  if (!loading) {
    loading = (async () => {
      const [a, au, f] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ]);
      appMod = a;
      authMod = au;
      fsMod = f;
    })();
  }
  await loading;
  return { appMod: appMod!, authMod: authMod!, fsMod: fsMod! };
}

export function getFirebaseAuth(): Auth | null {
  return auth;
}

export function getDb(): Firestore | null {
  return db;
}

export async function initFirebase(cfg: FirebaseConfig): Promise<boolean> {
  if (!cfg?.apiKey || !cfg?.projectId) return false;
  try {
    const { appMod: a, authMod: au, fsMod: f } = await loadModules();
    if (app) {
      auth = au.getAuth(app);
      db = f.getFirestore(app);
      return true;
    }
    if (a.getApps().length) {
      app = a.getApps()[0]!;
    } else {
      app = a.initializeApp(cfg);
    }
    auth = au.getAuth(app);
    db = f.getFirestore(app);
    return true;
  } catch (e) {
    console.error('Firebase init failed', e);
    app = null;
    auth = null;
    db = null;
    return false;
  }
}

export function resetFirebase(): void {
  app = null;
  auth = null;
  db = null;
}

function familyRef(familyId: string) {
  return fsMod!.doc(db!, 'families', familyId);
}

function userRef(userId: string) {
  return fsMod!.doc(db!, 'users', userId);
}

function inviteRef(code: string) {
  return fsMod!.doc(db!, 'invites', code);
}

export function makeMemberFromAuth(user: User, name: string, role: Role): Member {
  const display = (name || user.displayName || user.email?.split('@')[0] || 'Member').trim();
  const color = MEMBER_COLORS[Math.floor(Math.random() * MEMBER_COLORS.length)]!;
  const emoji = MEMBER_EMOJIS[Math.floor(Math.random() * MEMBER_EMOJIS.length)]!;
  return {
    id: uid(),
    uid: user.uid,
    name: display,
    color,
    emoji,
    initials: display.charAt(0).toUpperCase(),
    role: role || 'kid',
  };
}

export async function cloudCreateFamily(
  seedData: FamilyData,
  authUser: User,
  displayName: string,
): Promise<{ familyId: string; memberId: string; payload: FamilyData }> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const id = makeFamilyCode();
  const adminMember = makeMemberFromAuth(authUser, displayName, 'parent');
  // Never seed calendar/todos/notes/messages from local or another family —
  // that was leaking data into newly created families.
  void seedData;
  const payload: FamilyData = {
    members: [adminMember],
    events: [],
    todos: [],
    chores: [],
    shopping: [],
    recipes: [],
    notes: [],
    messages: [],
    settings: {
      familyName: 'The Family',
      emby: { webUrl: '' },
      embyUrl: '',
      komga: { webUrl: '' },
      komgaUrl: '',
      theme: 'dark',
      currentUserId: adminMember.id,
      embedMedia: false,
      pinnedAnnouncement: '',
    },
    memberUids: [authUser.uid],
    parentUids: [authUser.uid],
    adminUid: authUser.uid,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const { currentUserId: _, ...settingsWithoutUser } = payload.settings;
  await fsMod.setDoc(familyRef(id), {
    ...payload,
    messages: [],
    settings: settingsWithoutUser,
  });
  await fsMod.setDoc(
    userRef(authUser.uid),
    {
      familyId: id,
      memberId: adminMember.id,
      displayName: adminMember.name,
      email: authUser.email || '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
  localStorage.setItem(FAMILY_ID_KEY, id);
  localStorage.setItem(CURRENT_USER_KEY, adminMember.id);
  return { familyId: id, memberId: adminMember.id, payload };
}

export async function cloudCreateInvite(
  familyId: string,
  authUser: User,
  opts: { role: Role; label: string },
): Promise<Invite> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const code = makeInviteCode();
  const payload = {
    familyId,
    role: (opts.role === 'parent' || opts.role === 'media' ? opts.role : 'kid') as Role,
    label: (opts.label || '').trim(),
    createdAt: new Date().toISOString(),
    createdBy: authUser.uid,
    used: false,
    usedBy: null as string | null,
  };
  await fsMod.setDoc(inviteRef(code), payload);
  return { code, ...payload };
}

export async function cloudListInvites(familyId: string): Promise<Invite[]> {
  if (!db || !fsMod) return [];
  const q = fsMod.query(fsMod.collection(db, 'invites'), fsMod.where('familyId', '==', familyId));
  const snap = await fsMod.getDocs(q);
  return snap.docs.map((d) => ({ code: d.id, ...(d.data() as Omit<Invite, 'code'>) }));
}

export async function cloudRevokeInvite(code: string): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.deleteDoc(inviteRef(code));
}

/**
 * Join without requiring a prior family read (members-only read rules).
 * Uses arrayUnion so the client does not need the current document.
 */

/** Validate invite before Auth signup (anonymous get; rules allow unused only). */
export async function cloudPeekInvite(inviteCode: string): Promise<{ role: Role; label?: string }> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const clean = (inviteCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 6) throw new Error('Enter a valid invite code');
  const invSnap = await fsMod.getDoc(inviteRef(clean));
  if (!invSnap.exists()) throw new Error('Invite not found. Ask a parent for a new invite.');
  const inv = invSnap.data() as { used?: boolean; role?: Role; label?: string; familyId?: string };
  if (inv.used) throw new Error('This invite has already been used.');
  if (!inv.familyId) throw new Error('Invalid invite');
  const role: Role = inv.role === 'parent' || inv.role === 'media' ? inv.role : 'kid';
  return { role, label: inv.label };
}

export async function cloudJoinWithInvite(
  inviteCode: string,
  authUser: User,
  displayName: string,
): Promise<{ familyId: string; memberId: string; data: FamilyData }> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const clean = (inviteCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 6) throw new Error('Enter a valid invite code');

  const invSnap = await fsMod.getDoc(inviteRef(clean));
  if (!invSnap.exists()) throw new Error('Invite not found. Ask the admin for a new invite.');
  const inv = invSnap.data() as Omit<Invite, 'code'>;
  if (inv.used) throw new Error('This invite has already been used.');
  const familyId = inv.familyId;
  if (!familyId) throw new Error('Invalid invite');

  // Already a member? (user doc may still point here)
  const userSnap = await fsMod.getDoc(userRef(authUser.uid));
  if (userSnap.exists() && userSnap.data().familyId === familyId) {
    const memberId = (userSnap.data().memberId as string) || '';
    localStorage.setItem(FAMILY_ID_KEY, familyId);
    if (memberId) localStorage.setItem(CURRENT_USER_KEY, memberId);
    const famSnap = await fsMod.getDoc(familyRef(familyId));
    if (famSnap.exists()) {
      return { familyId, data: migratePayload(famSnap.data() as FamilyData), memberId };
    }
  }

  const role: Role = inv.role === 'parent' || inv.role === 'media' ? inv.role : 'kid';
  const newMember = makeMemberFromAuth(authUser, inv.label || displayName, role);

  const batch = fsMod.writeBatch(db);
  // arrayUnion allows join without reading the family doc first
  const familyUpdate: Record<string, unknown> = {
    memberUids: fsMod.arrayUnion(authUser.uid),
    members: fsMod.arrayUnion(newMember),
    updatedAt: new Date().toISOString(),
    lastInviteCode: clean, // lets the security rule verify this exact invite server-side
  };
  if (role === 'parent') {
    familyUpdate.parentUids = fsMod.arrayUnion(authUser.uid);
  }
  batch.update(familyRef(familyId), familyUpdate);
  batch.update(inviteRef(clean), {
    used: true,
    usedBy: authUser.uid,
    usedAt: new Date().toISOString(),
  });
  batch.set(
    userRef(authUser.uid),
    {
      familyId,
      memberId: newMember.id,
      displayName: newMember.name,
      email: authUser.email || '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
  await batch.commit();

  // Now a member — read is allowed
  const famSnap = await fsMod.getDoc(familyRef(familyId));
  if (!famSnap.exists()) throw new Error('Family no longer exists.');
  const data = migratePayload(famSnap.data() as FamilyData);

  localStorage.setItem(FAMILY_ID_KEY, familyId);
  localStorage.setItem(CURRENT_USER_KEY, newMember.id);
  return { familyId, memberId: newMember.id, data };
}

/** Firestore rejects `undefined` anywhere in the document tree. */
function stripUndefined<T>(value: T): T {
  if (value === undefined) return value;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = stripUndefined(v);
  }
  return out as T;
}

export async function cloudWrite(familyId: string, data: FamilyData): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const memberUids = (data.members || []).map((m) => m.uid).filter(Boolean) as string[];
  const parentUids = (data.members || [])
    .filter((m) => m.role === 'parent' && m.uid)
    .map((m) => m.uid!) as string[];
  const { currentUserId: _, ...settingsRest } = data.settings;

  const authUid = getFirebaseAuth()?.currentUser?.uid || '';
  const writerIsParent =
    !!authUid &&
    (parentUids.includes(authUid) ||
      (data as { adminUid?: string }).adminUid === authUid ||
      (data.members || []).some((m) => m.uid === authUid && m.role === 'parent'));

  // ONLY fields on the member rules allowlist (+ updatedAt).
  // Never send members/settings/memberUids/parentUids on the content path —
  // those keys outside hasOnly cause the whole write to be denied.
  const content: Record<string, unknown> = {
    events: data.events || [],
    todos: data.todos || [],
    chores: data.chores || [],
    gameStats: data.gameStats ?? {},
    profiles: data.profiles ?? {},
    rewardClaims: (data.rewardClaims || []).slice(0, 300),
    questsMigrated: data.questsMigrated ?? false,
    shopping: data.shopping || [],
    recipes: data.recipes || [],
    presence: data.presence || {},
    appearance: data.appearance || {},
    screenTime: data.screenTime || {},
    screenTimeLog: (data.screenTimeLog || []).slice(0, 80),
    screenTimers: data.screenTimers || {},
    screenTimeAlerts: (data.screenTimeAlerts || []).slice(0, 30),
    fcmTokens: data.fcmTokens || {},
    notes: data.notes || [],
    studySubjects: data.studySubjects || [],
    studyBlocks: data.studyBlocks || [],
    studyConfig: data.studyConfig ?? null,
    studyTemplates: data.studyTemplates || [],
    studyDayPlans: data.studyDayPlans || [],
    studyStreaks: data.studyStreaks || {},
    memberProgress: data.memberProgress || {},
    coinBalances: data.coinBalances || {},
    coinLedger: (data.coinLedger || []).slice(0, 200),
    rewardCatalog: data.rewardCatalog || [],
    questCatalog: data.questCatalog || [],
    shoppingCatalog: data.shoppingCatalog || [],
    shoppingStoreOrder: data.shoppingStoreOrder || [],
    redemptions: (data.redemptions || []).slice(0, 100),
    weekState: data.weekState ?? null,
    choreQuest: data.choreQuest ?? null,
    wordleDaily: data.wordleDaily ?? null,
    word500Daily: data.word500Daily ?? null,
    comicRecommendations: (data.comicRecommendations || []).slice(0, 100),
    mediaRecommendations: (data.mediaRecommendations || []).slice(0, 100),
    updatedAt: new Date().toISOString(),
  };

  // Parents may also update identity + settings (full parent rule path).
  const payload = stripUndefined(
    writerIsParent
      ? {
          ...content,
          members: data.members,
          settings: settingsRest,
          memberUids,
          parentUids,
        }
      : content,
  );

  // Temporary diagnostics — remove once confirmed working
  console.info('[cloudWrite]', {
    familyId,
    writerIsParent,
    authUid: authUid ? authUid.slice(0, 8) + '…' : '(none)',
    keys: Object.keys(payload),
    hasChoreQuest: payload.choreQuest != null,
    hasProgress: payload.memberProgress != null,
    hasCoins: payload.coinBalances != null,
  });

  try {
    await fsMod.setDoc(familyRef(familyId), payload, { merge: true });
    console.info('[cloudWrite] ok');
  } catch (err) {
    console.error('[cloudWrite] FAILED', err);
    throw err;
  }
}



function messagesCol(familyId: string) {
  return fsMod!.collection(db!, 'families', familyId, 'messages');
}

export async function cloudSendMessage(
  familyId: string,
  msg: Omit<Message, 'id'> & { id?: string },
): Promise<Message> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const id = msg.id || uid();
  const payload: Omit<Message, 'id'> = {
    fromId: msg.fromId,
    toId: msg.toId,
    fromUid: msg.fromUid || '',
    toUid: msg.toUid || '',
    text: msg.text,
    timestamp: msg.timestamp || new Date().toISOString(),
    read: false,
  };
  if (msg.channel) payload.channel = msg.channel;
  if (msg.replyToId) payload.replyToId = msg.replyToId;
  // Reuses the recursive stripUndefined already defined above (used by
  // cloudWrite) — attachment builders can pass `subtitle: cond ? x :
  // undefined`, which Firestore's SDK otherwise throws on outright.
  if (msg.attachment) payload.attachment = stripUndefined(msg.attachment);
  if (msg.channel === 'family') payload.readBy = msg.readBy || [];
  await fsMod.setDoc(fsMod.doc(messagesCol(familyId), id), payload);
  return { id, ...payload };
}

/** Toggle a reaction emoji for the current member on a message.
 *  One reaction per person per message: picking a new emoji replaces any prior one.
 *  Tapping the same emoji again clears it.
 */
export async function cloudToggleMessageReaction(
  familyId: string,
  messageId: string,
  emoji: string,
  memberId: string,
  current: Record<string, string[]> | undefined,
): Promise<Record<string, string[]>> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const next: Record<string, string[]> = {};
  for (const [em, ids] of Object.entries(current || {})) {
    const filtered = ids.filter((id) => id !== memberId);
    if (filtered.length) next[em] = filtered;
  }
  const already = (current?.[emoji] || []).includes(memberId);
  if (!already) {
    next[emoji] = [...(next[emoji] || []), memberId];
  }
  await fsMod.updateDoc(fsMod.doc(messagesCol(familyId), messageId), { reactions: next });
  return next;
}

export async function cloudMarkMessageRead(familyId: string, messageId: string): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.updateDoc(fsMod.doc(messagesCol(familyId), messageId), { read: true });
}

/** Mark a family-channel message seen by memberId (readBy array). */
export async function cloudMarkFamilyMessageRead(
  familyId: string,
  messageId: string,
  memberId: string,
  currentReadBy: string[] | undefined,
): Promise<string[]> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const next = [...(currentReadBy || [])];
  if (!next.includes(memberId)) next.push(memberId);
  await fsMod.updateDoc(fsMod.doc(messagesCol(familyId), messageId), { readBy: next });
  return next;
}

export async function cloudDeleteMessage(familyId: string, messageId: string): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.deleteDoc(fsMod.doc(messagesCol(familyId), messageId));
}

/** Max messages kept per conversation (pair of members). Older ones are deleted. */
export const MAX_MESSAGES_PER_THREAD = 50;

/**
 * Split messages into kept (last N per pair) and candidates to delete.
 * Only messages the caller is allowed to delete should be passed to cloudDeleteMessage
 * (sender or parent per rules).
 */
export function partitionMessagesForPrune(
  messages: Message[],
  opts: { myMemberId: string; myUid?: string; canDeleteAny?: boolean },
): { kept: Message[]; toDelete: Message[] } {
  const pairs = new Map<string, Message[]>();
  for (const m of messages) {
    const key =
      m.channel === 'family' || m.toId === '__family__'
        ? '__family__'
        : (() => {
            const a = m.fromId < m.toId ? m.fromId : m.toId;
            const b = m.fromId < m.toId ? m.toId : m.fromId;
            return `${a}|${b}`;
          })();
    const list = pairs.get(key);
    if (list) list.push(m);
    else pairs.set(key, [m]);
  }
  const kept: Message[] = [];
  const toDelete: Message[] = [];
  for (const list of pairs.values()) {
    list.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (list.length <= MAX_MESSAGES_PER_THREAD) {
      kept.push(...list);
      continue;
    }
    const drop = list.slice(0, list.length - MAX_MESSAGES_PER_THREAD);
    kept.push(...list.slice(list.length - MAX_MESSAGES_PER_THREAD));
    for (const m of drop) {
      const iSent =
        m.fromId === opts.myMemberId ||
        (!!opts.myUid && m.fromUid === opts.myUid);
      if (opts.canDeleteAny || iSent) toDelete.push(m);
    }
  }
  kept.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  return { kept, toDelete };
}


export function subscribeMessages(
  familyId: string,
  myUid: string,
  onData: (messages: Message[]) => void,
  onError: (err: Error) => void,
): () => void {
  if (!db || !fsMod) {
    onError(new Error('Cloud not connected'));
    return () => {};
  }
  // from me / to me / shared family room (toId == __family__)
  const col = messagesCol(familyId);
  const qFrom = fsMod.query(col, fsMod.where('fromUid', '==', myUid));
  const qTo = fsMod.query(col, fsMod.where('toUid', '==', myUid));
  const qFamily = fsMod.query(col, fsMod.where('toId', '==', '__family__'));
  let fromMsgs: Message[] = [];
  let toMsgs: Message[] = [];
  let familyMsgs: Message[] = [];
  const emit = () => {
    const map = new Map<string, Message>();
    for (const m of [...fromMsgs, ...toMsgs, ...familyMsgs]) map.set(m.id, m);
    onData(Array.from(map.values()).sort((a, b) => a.timestamp.localeCompare(b.timestamp)));
  };
  const unsub1 = fsMod.onSnapshot(
    qFrom,
    (snap) => {
      fromMsgs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) }));
      emit();
    },
    (err) => onError(err),
  );
  const unsub2 = fsMod.onSnapshot(
    qTo,
    (snap) => {
      toMsgs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) }));
      emit();
    },
    (err) => onError(err),
  );
  const unsub3 = fsMod.onSnapshot(
    qFamily,
    (snap) => {
      familyMsgs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) }));
      emit();
    },
    (err) => onError(err),
  );
  return () => {
    unsub1();
    unsub2();
    unsub3();
  };
}

function journalCol(familyId: string) {
  return fsMod!.collection(db!, 'families', familyId, 'journal');
}

export async function cloudCreateJournalEntry(
  familyId: string,
  entry: Omit<JournalEntry, 'id'> & { id?: string },
): Promise<JournalEntry> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const id = entry.id || uid();
  const payload: Record<string, unknown> = {
    authorId: entry.authorId,
    authorUid: entry.authorUid,
    visibility: entry.visibility,
    text: entry.text,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
  if (entry.mood) payload.mood = entry.mood;
  if (entry.promptId) payload.promptId = entry.promptId;
  await fsMod.setDoc(fsMod.doc(journalCol(familyId), id), payload);
  return { id, ...(payload as Omit<JournalEntry, 'id'>) };
}

export async function cloudUpdateJournalEntry(
  familyId: string,
  entryId: string,
  patch: Partial<Pick<JournalEntry, 'text' | 'mood' | 'visibility' | 'updatedAt' | 'promptId'>>,
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) clean[k] = v;
  }
  await fsMod.updateDoc(fsMod.doc(journalCol(familyId), entryId), clean);
}

export async function cloudDeleteJournalEntry(
  familyId: string,
  entryId: string,
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.deleteDoc(fsMod.doc(journalCol(familyId), entryId));
}

/**
 * Merge up to three queries: my entries, family-tier, and (if parent) parents-tier.
 * Same multi-listener Map merge pattern as subscribeMessages.
 */
export function subscribeJournalEntries(
  familyId: string,
  myUid: string,
  isParent: boolean,
  onData: (entries: JournalEntry[]) => void,
  onError: (err: Error) => void,
): () => void {
  if (!db || !fsMod) {
    onError(new Error('Cloud not connected'));
    return () => {};
  }
  const col = journalCol(familyId);
  const qMine = fsMod.query(col, fsMod.where('authorUid', '==', myUid));
  const qFamily = fsMod.query(col, fsMod.where('visibility', '==', 'family'));
  const qParents = isParent
    ? fsMod.query(col, fsMod.where('visibility', '==', 'parents'))
    : null;

  let mine: JournalEntry[] = [];
  let family: JournalEntry[] = [];
  let parents: JournalEntry[] = [];

  const mapDoc = (d: { id: string; data: () => Record<string, unknown> }) =>
    ({ id: d.id, ...(d.data() as Omit<JournalEntry, 'id'>) });

  const emit = () => {
    const map = new Map<string, JournalEntry>();
    for (const e of [...mine, ...family, ...parents]) map.set(e.id, e);
    onData(
      Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  };

  const unsubs: Array<() => void> = [];
  unsubs.push(
    fsMod.onSnapshot(
      qMine,
      (snap: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => {
        mine = snap.docs.map(mapDoc);
        emit();
      },
      (err: Error) => onError(err),
    ),
  );
  unsubs.push(
    fsMod.onSnapshot(
      qFamily,
      (snap: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => {
        family = snap.docs.map(mapDoc);
        emit();
      },
      (err: Error) => onError(err),
    ),
  );
  if (qParents) {
    unsubs.push(
      fsMod.onSnapshot(
        qParents,
        (snap: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => {
          parents = snap.docs.map(mapDoc);
          emit();
        },
        (err: Error) => onError(err),
      ),
    );
  }

  return () => {
    for (const u of unsubs) u();
  };
}


export function subscribeFamily(
  familyId: string,
  onData: (data: FamilyData) => void,
  onError: (err: Error) => void,
): () => void {
  if (!db || !fsMod) {
    onError(new Error('Cloud not connected'));
    return () => {};
  }
  return fsMod.onSnapshot(
    familyRef(familyId),
    (snap) => {
      if (!snap.exists()) {
        onError(new Error('Family document missing.'));
        return;
      }
      onData(migratePayload(snap.data() as FamilyData));
    },
    (err) => onError(err),
  );
}

export async function fetchUserFamily(uid: string): Promise<{ familyId?: string; memberId?: string } | null> {
  if (!db || !fsMod) return null;
  const snap = await fsMod.getDoc(userRef(uid));
  if (!snap.exists()) return null;
  return snap.data() as { familyId?: string; memberId?: string };
}

export async function clearUserFamily(uid: string): Promise<void> {
  if (!db || !fsMod) return;
  await fsMod.setDoc(userRef(uid), { familyId: null, memberId: null }, { merge: true });
}

export async function deleteCurrentUser(): Promise<void> {
  if (!auth || !authMod) throw new Error('Auth not ready');
  const u = auth.currentUser;
  if (!u) throw new Error('Not signed in');
  await authMod.deleteUser(u);
}

export async function createUserWithEmailAndPassword(email: string, password: string) {
  const { authMod: au } = await loadModules();
  if (!auth) throw new Error('Cloud not connected');
  return au.createUserWithEmailAndPassword(auth, email, password);
}

export async function signInWithEmailAndPassword(email: string, password: string) {
  const { authMod: au } = await loadModules();
  if (!auth) throw new Error('Cloud not connected');
  return au.signInWithEmailAndPassword(auth, email, password);
}

export async function fbSignOut() {
  const { authMod: au } = await loadModules();
  if (!auth) return;
  return au.signOut(auth);
}

/**
 * TEMP family migration helper — change the signed-in user's login email.
 * Sends a confirmation link to the *new* address. Same uid / family link kept.
 * Requires a recent password (reauthenticate).
 */
export async function changeSignInEmail(newEmail: string, currentPassword: string) {
  const { authMod: au } = await loadModules();
  if (!auth?.currentUser) throw new Error('Not signed in');
  const user = auth.currentUser;
  const email = user.email;
  if (!email) throw new Error('Current account has no email');
  const cred = au.EmailAuthProvider.credential(email, currentPassword);
  await au.reauthenticateWithCredential(user, cred);
  await au.verifyBeforeUpdateEmail(user, newEmail.trim());
}

export async function updateProfile(user: User, profile: { displayName?: string }) {
  const { authMod: au } = await loadModules();
  return au.updateProfile(user, profile);
}

export function onAuthStateChanged(callback: (user: User | null) => void): () => void {
  if (!auth || !authMod) {
    callback(null);
    return () => {};
  }
  return authMod.onAuthStateChanged(auth, callback);
}

export type { User };



// ─── Multiplayer games (families/{id}/games) ───────────────────────────────

function gamesCol(familyId: string) {
  return fsMod!.collection(db!, 'families', familyId, 'games');
}

function gameChatCol(familyId: string, gameId: string) {
  return fsMod!.collection(db!, 'families', familyId, 'games', gameId, 'chat');
}

/** Live chat for one multiplayer game — both players only (rules-enforced). */
export function subscribeGameChat(
  familyId: string,
  gameId: string,
  onData: (messages: GameChatMessage[]) => void,
  onError: (err: Error) => void,
): () => void {
  if (!db || !fsMod) {
    onError(new Error('Cloud not connected'));
    return () => {};
  }
  const q = fsMod.query(
    gameChatCol(familyId, gameId),
    fsMod.orderBy('timestamp', 'asc'),
    fsMod.limit(200),
  );
  return fsMod.onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Omit<GameChatMessage, 'id'>) }) as GameChatMessage,
        ),
      ),
    (err) => onError(err instanceof Error ? err : new Error(String(err))),
  );
}

/** Send a short message into a multiplayer game's chat. */
export async function cloudSendGameChat(
  familyId: string,
  gameId: string,
  msg: { fromUid: string; fromMemberId: string; text: string },
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const text = msg.text.trim().slice(0, 240);
  if (!text) return;
  await fsMod.addDoc(gameChatCol(familyId, gameId), {
    fromUid: msg.fromUid,
    fromMemberId: msg.fromMemberId,
    text,
    timestamp: new Date().toISOString(),
  });
}

function gameDocToGame(id: string, data: Record<string, unknown>): FamilyGame | null {
  const type = data.type as string;
  const base = {
    id,
    status: (data.status as FamilyGame['status']) || 'waiting',
    hostMemberId: String(data.hostMemberId || ''),
    hostUid: String(data.hostUid || ''),
    guestMemberId: (data.guestMemberId as string | null) ?? null,
    guestUid: (data.guestUid as string | null) ?? null,
    createdAt: String(data.createdAt || ''),
    updatedAt: String(data.updatedAt || ''),
  };
  if (type === 'connect4') {
    const board = (data.board as Connect4Cell[]) || [];
    return {
      ...base,
      type: 'connect4',
      board: board.length === 42 ? board : Array.from({ length: 42 }, () => '' as Connect4Cell),
      turn: data.turn === 'Y' ? 'Y' : 'R',
      winner: (data.winner as Connect4Game['winner']) ?? null,
    };
  }
  if (type === 'tictactoe' || type === 'tictactoe_infinite') {
    const board = (data.board as TicCell[]) || ['', '', '', '', '', '', '', '', ''];
    return {
      ...base,
      type,
      board: board.length === 9 ? board : ['', '', '', '', '', '', '', '', ''],
      turn: data.turn === 'O' ? 'O' : 'X',
      winner: (data.winner as TicTacToeGame['winner']) ?? null,
      xMoves: Array.isArray(data.xMoves) ? (data.xMoves as number[]) : [],
      oMoves: Array.isArray(data.oMoves) ? (data.oMoves as number[]) : [],
    };
  }
  if (type === 'battleship') {
    return {
      ...base,
      type: 'battleship',
      hostReady: !!data.hostReady,
      guestReady: !!data.guestReady,
      turn: data.turn === 'guest' ? 'guest' : 'host',
      hostShots: Array.isArray(data.hostShots) ? (data.hostShots as BattleshipShot[]) : [],
      guestShots: Array.isArray(data.guestShots) ? (data.guestShots as BattleshipShot[]) : [],
      pendingShot: (data.pendingShot as BattleshipGame['pendingShot']) ?? null,
      winner: (data.winner as BattleshipGame['winner']) ?? null,
      lastEvent: (data.lastEvent as string | null) ?? null,
    };
  }
  return null;
}

/** Live list of recent family games. */
export function subscribeGames(
  familyId: string,
  onData: (games: FamilyGame[]) => void,
  onError: (err: Error) => void,
): () => void {
  if (!db || !fsMod) {
    onError(new Error('Cloud not connected'));
    return () => {};
  }
  const q = fsMod.query(gamesCol(familyId), fsMod.orderBy('updatedAt', 'desc'), fsMod.limit(40));
  return fsMod.onSnapshot(
    q,
    (snap) => {
      const list: FamilyGame[] = [];
      for (const d of snap.docs) {
        const g = gameDocToGame(d.id, d.data() as Record<string, unknown>);
        if (g) list.push(g);
      }
      onData(list);
    },
    (err) => onError(err instanceof Error ? err : new Error(String(err))),
  );
}

export async function cloudCreateTicTacToe(
  familyId: string,
  host: { memberId: string; uid: string },
  mode: 'tictactoe' | 'tictactoe_infinite' = 'tictactoe',
): Promise<TicTacToeGame> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const id = uid();
  const now = new Date().toISOString();
  const game: TicTacToeGame = {
    id,
    type: mode,
    status: 'waiting',
    hostMemberId: host.memberId,
    hostUid: host.uid,
    guestMemberId: null,
    guestUid: null,
    board: ['', '', '', '', '', '', '', '', ''],
    turn: 'X',
    winner: null,
    xMoves: [],
    oMoves: [],
    createdAt: now,
    updatedAt: now,
  };
  const { id: _id, ...payload } = game;
  await fsMod.setDoc(fsMod.doc(gamesCol(familyId), id), payload);
  return game;
}

export async function cloudCreateConnect4(
  familyId: string,
  host: { memberId: string; uid: string },
): Promise<Connect4Game> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const id = uid();
  const now = new Date().toISOString();
  const game: Connect4Game = {
    id,
    type: 'connect4',
    status: 'waiting',
    hostMemberId: host.memberId,
    hostUid: host.uid,
    guestMemberId: null,
    guestUid: null,
    board: Array.from({ length: 42 }, () => ''),
    turn: 'R',
    winner: null,
    createdAt: now,
    updatedAt: now,
  };
  const { id: _id, ...payload } = game;
  await fsMod.setDoc(fsMod.doc(gamesCol(familyId), id), payload);
  return game;
}

export async function cloudJoinGame(
  familyId: string,
  gameId: string,
  guest: { memberId: string; uid: string },
  nextStatus: 'active' | 'placing' = 'active',
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.updateDoc(fsMod.doc(gamesCol(familyId), gameId), {
    guestMemberId: guest.memberId,
    guestUid: guest.uid,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });
}


/** @deprecated use cloudJoinGame */
export async function cloudJoinTicTacToe(
  familyId: string,
  gameId: string,
  guest: { memberId: string; uid: string },
): Promise<void> {
  return cloudJoinGame(familyId, gameId, guest);
}

export async function cloudTicTacToeMove(
  familyId: string,
  gameId: string,
  patch: {
    board: TicCell[];
    turn: 'X' | 'O';
    winner: TicTacToeGame['winner'];
    status: TicTacToeGame['status'];
    xMoves: number[];
    oMoves: number[];
  },
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.updateDoc(fsMod.doc(gamesCol(familyId), gameId), {
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

export async function cloudConnect4Move(
  familyId: string,
  gameId: string,
  patch: {
    board: Connect4Cell[];
    turn: 'R' | 'Y';
    winner: Connect4Game['winner'];
    status: Connect4Game['status'];
  },
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.updateDoc(fsMod.doc(gamesCol(familyId), gameId), {
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

export async function cloudDeleteGame(familyId: string, gameId: string): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.deleteDoc(fsMod.doc(gamesCol(familyId), gameId));
}


export async function cloudCreateBattleship(
  familyId: string,
  host: { memberId: string; uid: string },
): Promise<BattleshipGame> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const id = uid();
  const now = new Date().toISOString();
  const game: BattleshipGame = {
    id,
    type: 'battleship',
    status: 'waiting',
    hostMemberId: host.memberId,
    hostUid: host.uid,
    guestMemberId: null,
    guestUid: null,
    hostReady: false,
    guestReady: false,
    turn: 'host',
    hostShots: [],
    guestShots: [],
    pendingShot: null,
    winner: null,
    lastEvent: null,
    createdAt: now,
    updatedAt: now,
  };
  const { id: _id, ...payload } = game;
  await fsMod.setDoc(fsMod.doc(gamesCol(familyId), id), payload);
  return game;
}

function fleetDoc(familyId: string, gameId: string, playerUid: string) {
  return fsMod!.doc(db!, 'families', familyId, 'games', gameId, 'fleets', playerUid);
}

/** Save private fleet (only the owner can write this doc). */
export async function cloudSaveFleet(
  familyId: string,
  gameId: string,
  playerUid: string,
  ships: Fleet['ships'],
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.setDoc(fleetDoc(familyId, gameId, playerUid), {
    uid: playerUid,
    ships,
  });
}

export async function cloudLoadFleet(
  familyId: string,
  gameId: string,
  playerUid: string,
): Promise<Fleet | null> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const snap = await fsMod.getDoc(fleetDoc(familyId, gameId, playerUid));
  if (!snap.exists()) return null;
  const data = snap.data() as Fleet;
  return { uid: playerUid, ships: data.ships || [] };
}

/** Mark ready after placing; when both ready → active. */
export async function cloudBattleshipReady(
  familyId: string,
  gameId: string,
  role: 'host' | 'guest',
  bothReady: boolean,
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  const patch: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (role === 'host') patch.hostReady = true;
  else patch.guestReady = true;
  if (bothReady) {
    patch.status = 'active';
    patch.turn = 'host';
    patch.lastEvent = 'Both fleets ready — host fires first.';
  }
  await fsMod.updateDoc(fsMod.doc(gamesCol(familyId), gameId), patch);
}

/** Shooter writes a pending shot; defender must resolve. */
export async function cloudBattleshipFire(
  familyId: string,
  gameId: string,
  shooter: 'host' | 'guest',
  cell: number,
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  await fsMod.updateDoc(fsMod.doc(gamesCol(familyId), gameId), {
    pendingShot: { shooter, cell },
    lastEvent: 'Shot fired — waiting for result…',
    updatedAt: new Date().toISOString(),
  });
}

/** Defender resolves pending shot against their private fleet. */
function sanitizeShots(shots: BattleshipShot[]): BattleshipShot[] {
  return shots.map((s) => {
    const out: BattleshipShot = { cell: s.cell, result: s.result ?? null };
    if (s.sunkShip) out.sunkShip = s.sunkShip;
    return out;
  });
}

export async function cloudBattleshipResolve(
  familyId: string,
  gameId: string,
  patch: {
    hostShots: BattleshipShot[];
    guestShots: BattleshipShot[];
    pendingShot: null;
    turn: 'host' | 'guest';
    status: BattleshipGame['status'];
    winner: BattleshipGame['winner'];
    lastEvent: string;
  },
): Promise<void> {
  if (!db || !fsMod) throw new Error('Cloud not connected');
  // Firestore rejects `undefined` anywhere in the payload (e.g. sunkShip?: undefined).
  const payload: Record<string, unknown> = {
    hostShots: sanitizeShots(patch.hostShots),
    guestShots: sanitizeShots(patch.guestShots),
    pendingShot: null,
    turn: patch.turn,
    status: patch.status,
    winner: patch.winner ?? null,
    lastEvent: patch.lastEvent || null,
    updatedAt: new Date().toISOString(),
  };
  await fsMod.updateDoc(fsMod.doc(gamesCol(familyId), gameId), payload);
}
