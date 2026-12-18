export type Role = 'parent' | 'kid' | 'media';
export type Priority = 'low' | 'medium' | 'high';
export type ViewId = 'dashboard' | 'calendar' | 'todos' | 'shopping' | 'recipes' | 'notes' | 'journal' | 'messages' | 'media' | 'comics' | 'themestudio' | 'play' | 'shop' | 'rates' | 'settings';
export type SyncStatus = 'local' | 'connecting' | 'live' | 'error' | 'auth';
export type ChoreCadence = 'daily' | 'weekly' | 'once'; // legacy
export type ChoreStatus = 'open' | 'pending' | 'done';
export type QuestDifficulty = 'easy' | 'medium' | 'epic';
export type QuestStatus = 'open' | 'pending' | 'done';
export type CoinReason =
  | 'task'
  | 'quest'
  | 'streak_chest'
  | 'interest'
  | 'house_inspection'
  | 'redeem'
  | 'adjust'
  | 'study'
  | 'study_day_bonus';
export type RewardKind =
  | 'screen_time'
  | 'treat'
  | 'choice'
  | 'late_bed'
  | 'allowance'
  | 'avatar_flair'
  | 'name_flair'
  | 'picture_frame'
  | 'picture_frame_2'
  | 'theme_studio'
  | 'theme_slot'
  | 'theme_accents'
  | 'theme_wallpapers'
  | 'theme_fonts'
  | 'custom';
export type RedemptionStatus = 'pending' | 'fulfilled' | 'cancelled';
/** Simple presence — no GPS. */
export type PresenceStatus = 'home' | 'school' | 'work' | 'out' | 'away';
export type ThemeId = 'dark' | 'light' | 'neon' | 'spyfamily';

/** Shared family-wide todo list (not assigned to one person). */
export const FAMILY_LIST_ID = '__family__';

export const PRESENCE_OPTIONS: { id: PresenceStatus; label: string; emoji: string }[] = [
  { id: 'home', label: 'Home', emoji: '🏠' },
  { id: 'school', label: 'School', emoji: '🎒' },
  { id: 'work', label: 'Work', emoji: '💼' },
  { id: 'out', label: 'Out', emoji: '🚗' },
  { id: 'away', label: 'Away', emoji: '✈️' },
];

export interface Member {
  id: string;
  uid?: string;
  name: string;
  color: string;
  emoji?: string;
  /** Built-in roster portrait id (e.g. "03_12"). */
  avatarPortraitId?: string | null;
  /** Custom uploaded avatar URL. */
  avatarCustomUrl?: string | null;
  initials: string;
  role: Role;
  /** Optional 4–6 digit unlock PIN for this profile (client-gated). */
  pin?: string;
  /**
   * Linked Emby user id (identifier only — not a secret).
   * Used by Media to load that member's Continue Watching / Views via the proxy.
   */
  embyUserId?: string;
  /** Display-only overlays from appearance (not stored on the member row). */
  avatarFlairId?: string;
  nameFlairId?: string;
  avatarFlairShape?: string;
  avatarFlairColor?: string;
  nameFlairText?: string;
  nameFlairColor?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  /** ISO datetime (UTC). For all-day events, use local noon on the start date. */
  start: string;
  /** ISO datetime (UTC). Exclusive end for all-day (local midnight of day after last day). */
  end: string;
  allDay: boolean;
  /** Primary / legacy single assignee (first of memberIds after migration). */
  memberId: string;
  /** All assigned members (kids doing an activity together, etc.). Prefer this over memberId. */
  memberIds?: string[];
  /** none | daily | weekly | monthly — expanded on read, not stored as instances. */
  recurrence?: string;
  /** Optional ISO end date for repeating series (inclusive day). */
  recurrenceUntil?: string;
  /** Local YYYY-MM-DD dates to skip when expanding a recurring series. */
  exceptionDates?: string[];
  location?: string;
  notes?: string;
  /**
   * Event type for filtering + CalDAV CATEGORIES.
   * general | school | sport | medical | family | travel | birthday | chore | other
   */
  category?: string;
  /** Optional link to a Notes entry (packing list, prep checklist, etc.). */
  linkedNoteId?: string;
}

/** Virtual instance produced by expanding a recurring master event. */
export interface ExpandedEvent extends CalendarEvent {
  /** Master event id (same as id for non-recurring). */
  masterId: string;
  /** Instance start (ISO). */
  instanceStart: string;
  /** Instance end (ISO). */
  instanceEnd: string;
}

export type TodoStatus = 'todo' | 'doing' | 'done';

/** How a todo repeats after completion (independent of ChoreQuest). */
export type TodoRecurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'every_n_days';

/** A completed coin task waiting for (or past) parent approval. */
export interface RewardClaim {
  id: string;
  todoId: string;
  title: string;
  coins: number;
  /** Coins set on the task, before the timing multiplier. */
  baseCoins?: number;
  /** 2 = on time, 1 = same day, 0.5 = later. */
  multiplier?: number;
  /** Kid who gets the coins. */
  memberId: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedAt?: string;
  decidedById?: string;
}

export interface Todo {
  id: string;
  text: string;
  /** Member id, or FAMILY_LIST_ID for shared family tasks. */
  memberId: string;
  createdById: string;
  completed: boolean;
  priority: Priority;
  createdAt: string;
  /** Optional due datetime (ISO). Used for calendar chips and “due soon”. */
  dueAt?: string;
  /**
   * Kanban column. Legacy todos without status: completed → done, else todo.
   * Keep completed in sync (done ↔ true) for older digests.
   */
  status?: TodoStatus;
  /**
   * Optional link to a ChoreQuest quest (FamilyData.chores).
   * When set, the task shows XP/Treasure and completing the todo can submit the quest.
   */
  questId?: string;
  /** Coins paid when a parent approves this task as done. Parent-set only. */
  coins?: number;
  /** Repeat rule. Omitted / 'none' = one-shot. */
  recurrence?: TodoRecurrence;
  /** For every_n_days — default 2 when that rule is selected. */
  recurrenceInterval?: number;
  /** Last time this recurring todo was completed (ISO). */
  lastCompletedAt?: string;
}

/**
 * ChoreQuest quest (replaces legacy Chore).
 * Parent posts → kid marks finished → parent approves → XP + coins.
 * Field name in FamilyData remains `chores` for back-compat with Dashboard digests.
 */
export interface Quest {
  id: string;
  title: string;
  difficulty: QuestDifficulty;
  /** XP awarded on approval (from difficulty table, overridable). */
  xp: number;
  /** Coins (Treasure) awarded on approval. */
  coins: number;
  /**
   * Legacy screen-time minutes. Still applied on approval so old expectations work;
   * new flow prefers coins → shop → screen-time redeem.
   */
  rewardMinutes: number;
  status: QuestStatus;
  submittedById?: string;
  submittedAt?: string;
  approvedForId?: string;
  approvedById?: string;
  approvedAt?: string;
  createdById: string;
  createdAt: string;
  /** Optional link back to catalog template this was posted from. */
  templateId?: string;
  /** Whether this quest returns to open after approval and can be completed again. Defaults true. */
  repeatable?: boolean;
  /** Optional link to a Todo that drives this quest. */
  todoId?: string;
  /** @deprecated rotation model */
  rotation?: string[];
  turnIndex?: number;
  cadence?: ChoreCadence;
  lastCompletedAt?: string;
  lastCompletedById?: string;
}

/**
 * Reusable quest template (master chore list).
 * Not on the live board until a parent posts it as a Quest.
 * Soft-hide with active:false instead of deleting.
 */
export interface QuestTemplate {
  id: string;
  title: string;
  difficulty: QuestDifficulty;
  /** Optional XP override; omit to use difficulty defaults at post time. */
  xp?: number;
  /** Optional coins override; omit to use difficulty defaults at post time. */
  coins?: number;
  /** Soft-hide without deleting (like shop items). */
  active: boolean;
  sort: number;
  createdAt: string;
  updatedAt?: string;
}

/** @deprecated Use Quest */
export type Chore = Quest;

/** Per-kid XP / level (not spendable). */
export interface MemberProgress {
  xp: number;
  level: number;
}

/** Coin (Treasure) ledger — source of truth for balances. */
export interface CoinLedgerEntry {
  id: string;
  memberId: string;
  delta: number;
  reason: CoinReason;
  label: string;
  refId?: string;
  byId: string;
  at: string;
  weekId: string;
}

/** Shop catalog item (Phase 2). Stubs present so types compile. */
export interface RewardItem {
  id: string;
  label: string;
  icon: string;
  kind: RewardKind;
  coinCost: number;
  screenMinutes?: number;
  featured?: boolean;
  active: boolean;
  sort: number;
}

export interface RedemptionRecord {
  id: string;
  /** Who paid the coins. */
  memberId: string;
  /**
   * Who receives screen time (screen_time items only).
   * Defaults to memberId when omitted (self-purchase).
   */
  forMemberId?: string;
  rewardItemId: string;
  label: string;
  kind: RewardKind;
  coinCost: number;
  screenMinutes?: number;
  status: RedemptionStatus;
  requestedAt: string;
  fulfilledAt?: string;
  fulfilledById?: string;
}

/** Current ISO-week state (Phase 3). Stub shape for forward compat. */
export interface WeekState {
  weekId: string;
  weekdayCompletions: Record<string, number>;
  streakClaimed?: Record<string, boolean>;
  houseInspectionPassed?: boolean;
  houseInspectionAt?: string;
  houseInspectionById?: string;
  interestPaid?: Record<string, boolean>;
  inspectionPaid?: Record<string, boolean>;
}

/** Ledger entry for screen-time earn/spend. */
export interface ScreenTimeLogEntry {
  id: string;
  memberId: string;
  /** Positive = earned, negative = spent. */
  delta: number;
  reason: string;
  byId: string;
  at: string;
}

/** Active non-Emby screen-time countdown (Nintendo, web, TV, etc.). */
export interface ScreenTimerSession {
  memberId: string;
  /** Who started the timer. */
  byId: string;
  /** ISO end time (countdown target). */
  endsAt: string;
  startedAt: string;
  /** Minutes prepaid/debited when the timer started. */
  totalMin: number;
  /** Optional label e.g. Nintendo, YouTube. */
  label?: string;
}

/** Parent-facing alert when a timer hits zero. */
export interface ScreenTimeAlert {
  id: string;
  memberId: string;
  memberName: string;
  message: string;
  at: string;
}


/** Homeschool subject (parent-defined). */
export interface StudySubject {
  id: string;
  name: string;
  /** Optional accent colour for chips. */
  color?: string;
  active?: boolean;
  sort?: number;
}

export type StudyBlockStatus = 'open' | 'pending' | 'done';

/** One scheduled school work block for a kid on a date. */
export interface StudyBlock {
  id: string;
  kidId: string;
  /** Local calendar date YYYY-MM-DD. */
  date: string;
  title: string;
  subjectId?: string;
  /** Optional wall-clock times HH:mm (local). */
  startTime?: string;
  endTime?: string;
  /** Optional duration hint (minutes). */
  minutes?: number;
  xp: number;
  coins: number;
  status: StudyBlockStatus;
  /** When true, Done → pending until parent approves. Default false (auto-credit). */
  requiresApproval?: boolean;
  submittedAt?: string;
  submittedById?: string;
  approvedAt?: string;
  approvedById?: string;
  /** @deprecated Was linked calendar event; cleaned on next upsert. */
  calendarEventId?: string;
  /** Linked Tasks item id (auto-managed). */
  taskId?: string;
  notes?: string;
  /**
   * When true, this block is part of the day's choice pool.
   * Kid must finish `pickCount` choice blocks (see StudyDayPlan) in addition to all required ones.
   */
  choicePool?: boolean;
  /** Display order within the day (lower first). */
  sort?: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

/** Snapshot of a reusable school-day layout (no dates/status). */
export interface StudyTemplateItem {
  title: string;
  subjectId?: string;
  startTime?: string;
  endTime?: string;
  minutes?: number;
  xp: number;
  coins: number;
  requiresApproval?: boolean;
  choicePool?: boolean;
  notes?: string;
  sort?: number;
}

export interface StudyTemplate {
  id: string;
  name: string;
  /** Optional: template aimed at one kid; still apply-able to others. */
  kidId?: string;
  items: StudyTemplateItem[];
  createdAt: string;
  updatedAt: string;
}

/** Per kid+date plan knobs (choice count). */
export interface StudyDayPlan {
  /** `${kidId}:${date}` */
  id: string;
  kidId: string;
  date: string;
  /** How many choice-pool blocks must be finished (0 = none required from pool). */
  pickCount?: number;
}

/** School rewards / day-bonus knobs. */
export interface StudyConfig {
  /** XP granted once when all of a kid's blocks for a day are done. */
  dayBonusXp?: number;
  /** Coins granted once when all of a kid's blocks for a day are done. */
  dayBonusCoins?: number;
  /** Extra XP when a school-day streak continues (granted with day bonus). */
  streakBonusXp?: number;
  /** Extra coins when a school-day streak continues. */
  streakBonusCoins?: number;
}

/** Rolling school-day completion streak per kid. */
export interface StudyStreak {
  current: number;
  /** Last local YYYY-MM-DD that counted toward the streak. */
  lastDate: string;
}

/** One ingredient line on a recipe (Phase A — manual). */
export interface RecipeIngredient {
  id: string;
  /** Display name, e.g. "yellow onion". */
  name: string;
  /** Free-form amount, e.g. "2", "1/2", "400". */
  quantity?: string;
  /** Free-form unit, e.g. "cups", "g", "tbsp". */
  unit?: string;
  /** Optional shopping category hint (ShoppingCategory string). */
  category?: string;
  /** Optional note (e.g. "room temperature"). */
  note?: string;
}

/** Family recipe book entry — stored on FamilyData, not a subcollection. */
export interface Recipe {
  id: string;
  title: string;
  /** How many servings the ingredient amounts are written for. */
  servings?: number;
  ingredients: RecipeIngredient[];
  /** Optional free-form steps / notes. */
  instructions?: string;
  /** Optional source URL or book reference (manual for Phase A). */
  source?: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  /** Soft-archive instead of hard-delete when useful later. */
  archived?: boolean;
  /** Free-form labels, e.g. dinner, quick, favorite. Lowercase, unique. */
  tags?: string[];
}

/** Shared shopping / errands list item. */
export interface ShoppingItem {
  id: string;
  text: string;
  store?: string;
  /** e.g. "2", "500g", "1 L" — free-form for flexibility. */
  quantity?: string;
  /** Preferred brand or short note (e.g. "Coles brand", "organic"). */
  brand?: string;
  /** Grocery aisle/type. Missing/unrecognized → treated as 'other'. */
  category?: string;
  claimedById?: string | null;
  bought: boolean;
  createdById: string;
  createdAt: string;
  /** Lower = higher in list. Used for drag-reorder. */
  sort?: number;
}

/** Reusable "Usual Items" template for the shopping list. */
export interface ShoppingCatalogItem {
  id: string;
  text: string;
  category?: string;
  defaultQuantity?: string;
  defaultBrand?: string;
  defaultStore?: string;
  archived: boolean;
  sort: number;
  createdAt: string;
}

export type JournalVisibility = 'private' | 'parents' | 'family';

/** One document in families/{familyId}/journal/{entryId} — not a FamilyData field. */
export interface JournalEntry {
  id: string;
  /** Member.id of the author. */
  authorId: string;
  /** Firebase Auth uid — rules key for privacy. Shared for PIN-only profiles under one login. */
  authorUid: string;
  visibility: JournalVisibility;
  text: string;
  /** Optional mood emoji. */
  mood?: string;
  /** Optional prompt-of-the-day id. */
  promptId?: string;
  createdAt: string;
  updatedAt: string;
}

/** free = text, checklist = shared checklist, notice = must-read until each kid acknowledges */
export type NoteKind = 'free' | 'checklist' | 'notice';

export interface NoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  /**
   * Parent-only: surface on the Home dashboard (fixed top strip).
   * Kids cannot toggle this or dismiss non-notice home notes.
   */
  showOnHome?: boolean;
  /** Defaults to 'free' when missing (legacy notes). */
  kind?: NoteKind;
  /** Used when kind === 'checklist'. */
  checklist?: NoteChecklistItem[];
  /**
   * Member ids who tapped "I read this" on a notice.
   * Notice stays on a kid's Home until their id is listed here.
   */
  readBy?: string[];
  authorId: string;
  createdAt: string;
  updatedAt: string;
}

/** Shared family channel id — never a real Member.id. */
export const FAMILY_CHANNEL_ID = '__family__';

export type MessageAttachmentType = 'todo' | 'event' | 'note' | 'shopping' | 'quest';

/** Snapshot of a GreenHQ item shared into chat (explicit, not live). */
export interface MessageAttachment {
  type: MessageAttachmentType;
  id: string;
  title: string;
  /** Optional one-line context, e.g. due date. */
  subtitle?: string;
}

export interface Message {
  id: string;
  fromId: string;
  /**
   * DM: other member's id.
   * Family channel: FAMILY_CHANNEL_ID ('__family__').
   */
  toId: string;
  /** Auth uids — used by Firestore rules for private message access. */
  fromUid?: string;
  /** Empty string for family channel messages. */
  toUid?: string;
  /** 'family' for the shared household room; omit or 'dm' for private. */
  channel?: 'dm' | 'family';
  text: string;
  timestamp: string;
  /** DM only: recipient has opened the thread. */
  read: boolean;
  /** Family channel: memberIds who have seen this message. */
  readBy?: string[];
  /** Optional reply to another message in the same thread. */
  replyToId?: string;
  /**
   * Emoji reactions: emoji → list of memberIds who reacted.
   * Keep the set small (family); e.g. { "👍": ["abc"], "❤️": ["xyz"] }.
   */
  reactions?: Record<string, string[]>;
  /** Optional GreenHQ deep-link card (todo / event / note / shopping / quest). */
  attachment?: MessageAttachment;
}


/** Parent-tunable ChoreQuest economy (Phase 5). */
export interface ChoreQuestConfig {
  streakTarget: number;
  streakCoins: number;
  streakXp: number;
  /** Fraction, e.g. 0.1 = 10%. */
  interestRate: number;
  interestMinBalance: number;
  inspectionCoins: number;
  inspectionXp: number;
  easyXp?: number;
  easyCoins?: number;
  mediumXp?: number;
  mediumCoins?: number;
  epicXp?: number;
  epicCoins?: number;
}

export interface EmbySettings {
  /** Public web URL for deep links / "Open Emby". Not a secret. */
  webUrl?: string;
  /** Emby ServerId from /System/Info/Public — needed for deep links. Not a secret. */
  serverId?: string;
}

export interface KomgaSettings {
  /** Public web URL for deep links / "Open Komga". Not a secret. */
  webUrl?: string;
}

export interface Settings {
  familyName: string;
  /**
   * @deprecated Prefer settings.emby.webUrl. Kept for migrate-on-read only.
   */
  embyUrl?: string;
  /** Emby public config (no API key — key lives only in Cloudflare env). */
  emby?: EmbySettings;
  /**
   * @deprecated Prefer settings.komga.webUrl.
   */
  komgaUrl?: string;
  /** Komga public config (no API key — key lives only in Cloudflare env). */
  komga?: KomgaSettings;
  /** Family default theme (used when member has no personal theme). */
  theme: ThemeId;
  currentUserId: string;
  /** @deprecated Emby/Komga no longer embed; kept for older clients. */
  embedMedia: boolean;
  pinnedAnnouncement: string;
  /** Parent PIN required for sensitive settings actions (invites, roles, leave). */
  parentPin?: string;
  /** User opted in to browser notifications on this device. */
  notificationsEnabled?: boolean;
  /** Shared family weather location (Open-Meteo). */
  weather?: {
    latitude: number;
    longitude: number;
    /** Display name, e.g. "Brisbane". */
    label: string;
  };
  /**
   * Secret token for the read-only calendar .ics subscription feed.
   * Anyone with the URL can read family events; regenerate to revoke.
   */
  calendarFeedToken?: string;
  /**
   * Per-member CalDAV passwords (memberId → token).
   * Lets a kid connect with only their calendars/tasks without the family token.
   */
  calendarMemberTokens?: Record<string, string>;
}

export interface PresenceEntry {
  status: PresenceStatus;
  updatedAt: string;
}

/** Family comic recommendation — Komga id is source of truth for the title. */
export type ComicRecommendation = {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  /** Prefer series when recommending a run; book for a specific issue. */
  kind: 'book' | 'series';
  komgaBookId?: string;
  komgaSeriesId?: string;
  /** Display snapshot (title can change in Komga; id still resolves). */
  title: string;
  message?: string;
  createdAt: string;
  status: 'unread' | 'opened' | 'dismissed';
};

/** Family media recommendation — Emby item id is source of truth (no media copy in Firestore). */
export type MediaRecommendation = {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  embyItemId: string;
  /** Emby Type snapshot: Movie, Series, Episode, MusicAlbum, … */
  mediaType?: string;
  /** Display snapshot only; live metadata comes from Emby. */
  title: string;
  message?: string;
  createdAt: string;
  status: 'unread' | 'opened' | 'dismissed';
};

export interface FamilyData {
  members: Member[];
  events: CalendarEvent[];
  todos: Todo[];
  /** Quest board (legacy field name `chores`). */
  chores: Quest[];
  /** Coin-task completions awaiting parent approval (newest first). */
  rewardClaims?: RewardClaim[];
  /** Lifetime game stats per member. */
  gameStats?: GameStats;
  /** Public profile pages (about + top-5 favourites) by member id. */
  profiles?: Record<string, ProfilePage>;
  /** Set once legacy ChoreQuest data has been converted to coin tasks. */
  questsMigrated?: boolean;
  shopping: ShoppingItem[];
  /** Manual recipe book (Phase A). */
  recipes?: Recipe[];
  /** Reusable usual-items catalog (tap to add to live list). */
  shoppingCatalog?: ShoppingCatalogItem[];
  /** Preferred store-tab order (store names). New stores append. */
  shoppingStoreOrder?: string[];
  notes: Note[];
  /** Family comic recommendations (Phase 4). */
  comicRecommendations?: ComicRecommendation[];
  /** Family Emby recommendations (Media Step 4). */
  mediaRecommendations?: MediaRecommendation[];
  /** Homeschool subjects. */
  studySubjects?: StudySubject[];
  /** Homeschool work blocks. */
  studyBlocks?: StudyBlock[];
  /** School day-bonus settings. */
  studyConfig?: StudyConfig | null;
  /** Reusable school-day templates. */
  studyTemplates?: StudyTemplate[];
  /** Per-day choice rules keyed by plan id. */
  studyDayPlans?: StudyDayPlan[];
  /** memberId → school-day streak. */
  studyStreaks?: Record<string, StudyStreak>;
  messages: Message[];
  settings: Settings;
  /** memberId → presence (writable by all members; not on the members array). */
  presence?: Record<string, PresenceEntry>;
  /** memberId → emoji/color/theme/homescreen overrides (self-serve). */
  appearance?: Record<
    string,
    {
      emoji?: string;
      /** Roster portrait id; when set, Avatar shows the image (flair still applies). */
      avatarPortraitId?: string | null;
      /** Uploaded custom photo avatar URL (R2). Prefer over portrait packs when set. */
      avatarCustomUrl?: string | null;
      /** Saved photo avatars (newest first). Switching style keeps these for re-pick. */
      avatarCustomUrls?: string[];
      color?: string;
      theme?: ThemeId;
      /** Permanent shop unlocks */
      unlockAvatarFlair?: boolean;
      unlockNameFlair?: boolean;
      /** @deprecated legacy preset frame id */
      avatarFlairId?: string;
      /** @deprecated legacy preset title id */
      nameFlairId?: string;
      /** circle | pixel */
      avatarFlairShape?: string;
      /** Hex colour for avatar ring */
      avatarFlairColor?: string;
      /** Custom title under real name (max ~24 chars) */
      nameFlairText?: string;
      /** Hex colour for name flair text */
      nameFlairColor?: string;
      /** Shop unlock: personal dashboard picture-frame card */
      unlockPictureFrame?: boolean;
      /** Shop unlock: second picture-frame card */
      unlockPictureFrame2?: boolean;
      /** Shop unlock: Theme Studio (custom colour themes) */
      unlockThemeStudio?: boolean;
      /** Saved custom themes (v2: multiple slots) */
      customThemes?: {
        id: string;
        name: string;
        basedOn: ThemeId;
        tokens: {
          page: string;
          elevated: string;
          accent: string;
          fg: string;
          secondary?: string;
          /** Sidebar / nav rail */
          sidebar?: string;
          /** Top header bar */
          header?: string;
        };
        createdAt: string;
        updatedAt: string;
      }[];
      /** Active custom theme id — layered on top of `theme` preset. null = cleared (must persist to Firestore). */
      activeCustomThemeId?: string | null;
      /**
       * Extra Theme Studio save slots purchased in the shop.
       * Total slots = 3 (included with Studio) + extraThemeSlots, capped at 8.
       */
      extraThemeSlots?: number;
      /** Shop: unlock curated accent colour packs in Theme Studio */
      unlockAccentPacks?: boolean;
      /** Shop: unlock wallpaper patterns in Theme Studio */
      unlockWallpapers?: boolean;
      /** Active wallpaper id (null clears). Pack id or frame:1 / frame:2. */
      activeWallpaperId?: string | null;
      /** Card look: soft (default) | sharp | glassy — Theme Studio */
      cardStyle?: 'soft' | 'sharp' | 'glassy' | null;
      /** Card shadow: none | soft | glow */
      cardShadow?: 'none' | 'soft' | 'glow' | null;
      /** Soft neon-style glow on accent controls */
      accentGlow?: boolean;
      /** Card surface opacity 0.5–1 (default 1) */
      cardOpacity?: number | null;
      /** Wallpaper / background blur in px 0–40 (default 28 for photos) */
      wallpaperBlur?: number | null;
      /** Shop: unlock font vibe packs */
      unlockFontPacks?: boolean;
      /** Active font pack id (null / default = app fonts) */
      activeFontPackId?: string | null;
      /** Public URL of the framed image (R2 via messages upload) */
      pictureFrameUrl?: string;
      /** Second frame image URL */
      pictureFrameUrl2?: string;
      /** Ordered list of dashboard widget ids for this member only. */
      /** Ordered list of dashboard widget ids for this member only (legacy). */
      homescreenOrder?: string[];
      /**
       * @deprecated legacy order + full/half width per widget.
       * Migrated into homescreenRows on first load; kept only so old
       * saved data still parses.
       */
      homescreenLayout?: { id: string; span: 'full' | 'half' }[];
      /**
       * Preferred layout: explicit rows of 1 (full width) or 2 (shared
       * row) widget ids. Source of truth when present. Stored as
       * { ids: string[] }[] (not string[][]) because Firestore rejects
       * arrays nested directly inside arrays.
       */
      homescreenRows?: { ids: string[] }[];
      /** Dashboard widget ids this member has chosen to hide from their homescreen. */
      hiddenWidgets?: string[];
      /**
       * Per-widget width when sharing a row: 1 = ⅓ (narrow), 2 = ⅔ (wide).
       * Both missing or both 1 → equal halves. Solo rows ignore this.
       */
      homescreenSpans?: Record<string, 1 | 2>;
      /** Message partner memberIds pinned to top of conversation list (this user only). */
      pinnedConversations?: string[];
      /** Sidebar page order for this member only (ViewIds; settings stays pinned). */
      navOrder?: string[];
    }
  >;
  /** memberId → earned screen-time minutes balance. */
  screenTime?: Record<string, number>;
  /** Recent earn/spend history (newest first, trimmed client-side). */
  screenTimeLog?: ScreenTimeLogEntry[];
  /** Active non-Emby timers keyed by memberId. */
  screenTimers?: Record<string, ScreenTimerSession>;
  /** Recent timer-expired alerts for parents (newest first). */
  screenTimeAlerts?: ScreenTimeAlert[];
  /**
   * FCM web push device tokens per member (multi-device).
   * Used to notify parents when a screen timer ends, etc.
   */
  fcmTokens?: Record<string, string[]>;
  /** memberId → XP / level. */
  memberProgress?: Record<string, MemberProgress>;
  /** memberId → coin balance (cache; ledger is source of truth). */
  coinBalances?: Record<string, number>;
  /** Coin ledger, newest first (trim client-side). */
  coinLedger?: CoinLedgerEntry[];
  /** Reward shop catalog (Phase 2). */
  rewardCatalog?: RewardItem[];
  /** Reusable quest templates (master chore list). Not live until posted. */
  questCatalog?: QuestTemplate[];
  /** Redemptions (Phase 2). */
  redemptions?: RedemptionRecord[];
  /** Current week cycle state (Phase 3). */
  weekState?: WeekState;
  /** Parent-tunable quest economy (Phase 5). */
  choreQuest?: ChoreQuestConfig;
  memberUids?: string[];
  /** Auth uids of members with role === 'parent'. Enforced by security rules. */
  parentUids?: string[];
  adminUid?: string;
  createdAt?: string;
  updatedAt?: string;
  lastInviteCode?: string;
  /** Today's Wordle solve board (shared family banner). */
  wordleDaily?: {
    seed: string;
    solves: { memberId: string; name: string; guesses: number; at: string }[];
    /** Member ids who finished one Daily attempt today (only first counts). */
    finishedMemberIds?: string[];
    /** memberId → in-progress guesses for today's seed. */
    inProgress?: Record<string, { guesses: string[] }>;
  };
  /** Today's Word500 solve board (shared family banner). */
  word500Daily?: {
    seed: string;
    solves: {
      memberId: string;
      name: string;
      guesses: number;
      points: number;
      at: string;
    }[];
    finishedMemberIds?: string[];
    inProgress?: Record<string, { guesses: string[] }>;
  };
}

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export interface Invite {
  code: string;
  familyId: string;
  role: Role;
  label: string;
  createdAt: string;
  createdBy: string;
  used: boolean;
  usedBy?: string | null;
  usedAt?: string;
}


/** A favourite picked from the Emby or Komga library. */
export interface FavoriteItem {
  src: 'emby' | 'komga';
  id: string;
  title: string;
  year?: number;
  /** Emby item type, e.g. Movie, Series, MusicAlbum, Audio. */
  kind?: string;
  /** Artist / series name shown under the title (music). */
  sub?: string;
}
export type FavoriteKind = 'comics' | 'movies' | 'tv' | 'music';
/** Public "My page" content for one member. */
export interface ProfilePage {
  about?: string;
  favorites?: Partial<Record<FavoriteKind, FavoriteItem[]>>;
}

/** Lifetime stats for one member in one game (see lib/gameStats.ts). */
export interface GameStatEntry {
  played: number;
  won: number;
  lost: number;
  drawn: number;
  streak: number;
  bestStreak: number;
  /** Daily games: last day (YYYY-MM-DD) a win was recorded, for streaks. */
  lastWinDay?: string;
  /** Wordle / Word500: wins by number of guesses used. */
  dist?: Record<string, number>;
  /** Word500 total points. */
  points?: number;
  /** Versus games: record against each opponent. */
  vs?: Record<string, { w: number; l: number; d: number }>;
  /** Recent multiplayer game ids already counted (dedupe). */
  seen?: string[];
  lastAt?: string;
}
export type GameStatKey = 'wordle' | 'word500' | 'tictactoe' | 'tictactoe_infinite' | 'connect4' | 'battleship';
/** memberId → game → stats */
export type GameStats = Record<string, Partial<Record<GameStatKey, GameStatEntry>>>;

/** Live multiplayer games (Firestore subcollection families/{id}/games). */
export type GameType = 'tictactoe' | 'tictactoe_infinite' | 'connect4' | 'battleship';
export type TicCell = '' | 'X' | 'O';
export type Connect4Cell = '' | 'R' | 'Y';

export type GameStatus = 'waiting' | 'placing' | 'active' | 'finished';

export type TicTacToeGame = {
  id: string;
  type: 'tictactoe' | 'tictactoe_infinite';
  status: GameStatus;
  hostMemberId: string;
  hostUid: string;
  guestMemberId: string | null;
  guestUid: string | null;
  /** Length 9, row-major. */
  board: TicCell[];
  turn: 'X' | 'O';
  winner: null | 'X' | 'O' | 'draw';
  /** Infinite: cell indices per player, oldest first (max 3). */
  xMoves?: number[];
  oMoves?: number[];
  createdAt: string;
  updatedAt: string;
};

/** Connect 4: 7 columns × 6 rows (42 cells). Row 0 = top of the board. */
export type Connect4Game = {
  id: string;
  type: 'connect4';
  status: GameStatus;
  hostMemberId: string;
  hostUid: string;
  guestMemberId: string | null;
  guestUid: string | null;
  board: Connect4Cell[];
  /** Host plays Red, guest Yellow. */
  turn: 'R' | 'Y';
  winner: null | 'R' | 'Y' | 'draw';
  createdAt: string;
  updatedAt: string;
};

export type ShipType = 'carrier' | 'battleship' | 'cruiser' | 'submarine' | 'destroyer';
export type ShotResult = 'hit' | 'miss' | null;

export type BattleshipShot = {
  cell: number;
  result: ShotResult;
  sunkShip?: ShipType;
};

export type BattleshipGame = {
  id: string;
  type: 'battleship';
  status: GameStatus;
  hostMemberId: string;
  hostUid: string;
  guestMemberId: string | null;
  guestUid: string | null;
  hostReady: boolean;
  guestReady: boolean;
  turn: 'host' | 'guest';
  hostShots: BattleshipShot[];
  guestShots: BattleshipShot[];
  /** Shot awaiting defender resolution. */
  pendingShot: { shooter: 'host' | 'guest'; cell: number } | null;
  winner: null | 'host' | 'guest';
  lastEvent: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Private fleet — families/{id}/games/{gameId}/fleets/{uid} only. */
export type Fleet = {
  uid: string;
  ships: { type: ShipType; cells: number[] }[];
};

export type FamilyGame = TicTacToeGame | Connect4Game | BattleshipGame;

/** Short-lived chat under families/{id}/games/{gameId}/chat/{messageId}. */
export interface GameChatMessage {
  id: string;
  fromUid: string;
  fromMemberId: string;
  text: string;
  /** ISO string, client-set — same convention as Message.timestamp. */
  timestamp: string;
}

