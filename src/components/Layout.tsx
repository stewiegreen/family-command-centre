import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { Store,
  Home,
  Calendar,
  CheckSquare,
  Sword,
  StickyNote,
  BookOpen,
  Library,
  Gamepad2,
  GraduationCap,
  ChefHat,
  MessageCircle,
  Film,
  Palette,
  Settings,
  Menu,
  X,
  LogOut,
  Bell,
  BellOff,
  ShoppingCart,
  PanelLeftClose,
  PanelLeftOpen,
  GripVertical,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Avatar } from './ui/Avatar';
import { ProfileSwitcher } from './ProfileSwitcher';
import { cn } from '../lib/cn';
import { nameFlairLabel } from '../lib/flair';
import { WeatherHeaderChip } from './WeatherHeaderChip';
import type { ViewId } from '../types';
import { FAMILY_CHANNEL_ID } from '../types';
import {
  getNotificationPermission,
  isNotificationsEnabled,
  requestNotificationPermission,
  setNotificationsEnabled,
} from '../lib/notifications';
import { registerFcmToken, syncFcmToken, disableFcmForMember } from '../lib/fcm';
import { hasLocalThemeStudioUnlock } from '../lib/themeStudioUnlock';
import { isNavViewId, reorderNavDrop } from '../lib/navOrder';
import { todaySeed } from '../lib/wordle';

const NAV: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'todos', label: 'Tasks', icon: CheckSquare },
  { id: 'chores', label: 'Chores', icon: Sword },
  { id: 'shop', label: 'Shop', icon: Store },
  { id: 'school', label: 'School', icon: GraduationCap },
  { id: 'shopping', label: 'Shopping', icon: ShoppingCart },
  { id: 'recipes', label: 'Recipes', icon: ChefHat },
  { id: 'notes', label: 'Notes', icon: StickyNote },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'media', label: 'Media', icon: Film },
  { id: 'comics', label: 'Comics', icon: Library },
  { id: 'themestudio', label: 'Theme Studio', icon: Palette },
  { id: 'play', label: 'Play', icon: Gamepad2 },
];

const SIDEBAR_KEY = 'fcc-sidebar-collapsed';

function loadCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

export function Layout({ children }: { children: ReactNode }) {
  const { data, view, setView, currentUser, isParent, isMediaOnly, syncStatus, cloudError, pendingWrites, signOut, authUser, update, myNavOrder, setMyNavOrder } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsedState] = useState(loadCollapsed);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notifOn, setNotifOn] = useState(isNotificationsEnabled);
  const [navDragging, setNavDragging] = useState<string | null>(null);
  const [navDropTarget, setNavDropTarget] = useState<string | null>(null);

  const { settings } = data;

  // Refresh FCM token when notifications already enabled (token can rotate —
  // syncFcmToken replaces this device's previous token instead of just
  // appending the rotated one alongside it, which used to leave stale
  // entries piling up and each getting its own duplicate push).
  useEffect(() => {
    if (!notifOn) return;
    let cancelled = false;
    void (async () => {
      const token = await registerFcmToken();
      if (cancelled || !token) return;
      const memberId = currentUser?.id || settings.currentUserId;
      if (!memberId) return;
      update((d) => syncFcmToken(d, memberId, token));
    })();
    return () => {
      cancelled = true;
    };
  }, [notifOn, currentUser?.id, settings.currentUserId, update]);

  const setCollapsed = (v: boolean) => {
    setCollapsedState(v);
    try {
      localStorage.setItem(SIDEBAR_KEY, v ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const sync = () => setNotifOn(isNotificationsEnabled());
    window.addEventListener('fcc:notif-pref', sync);
    return () => window.removeEventListener('fcc:notif-pref', sync);
  }, []);

  const toggleNotifs = async () => {
    if (notifOn) {
      const memberId = currentUser?.id || settings.currentUserId;
      if (memberId) update((d) => disableFcmForMember(d, memberId));
      setNotificationsEnabled(false);
      setNotifOn(false);
      window.dispatchEvent(new Event('fcc:notif-pref'));
      return;
    }
    let perm = getNotificationPermission();
    if (perm === 'default') perm = await requestNotificationPermission();
    if (perm !== 'granted') return;
    setNotificationsEnabled(true);
    setNotifOn(true);
    window.dispatchEvent(new Event('fcc:notif-pref'));
    // Register FCM so pushes work when the site is closed
    void (async () => {
      const token = await registerFcmToken();
      if (!token) return;
      const memberId = currentUser?.id || settings.currentUserId;
      if (!memberId) return;
      update((d) => syncFcmToken(d, memberId, token));
    })();
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  const unread = data.messages.filter((m) => {
    if (m.channel === 'family' || m.toId === FAMILY_CHANNEL_ID) {
      return m.fromId !== settings.currentUserId && !(m.readBy || []).includes(settings.currentUserId);
    }
    return m.toId === settings.currentUserId && !m.read;
  }).length;
  const themeStudioUnlocked = !!(
    currentUser &&
    (data.appearance?.[currentUser.id]?.unlockThemeStudio ||
      hasLocalThemeStudioUnlock(currentUser.id))
  );
  const navById = Object.fromEntries(NAV.map((i) => [i.id, i])) as Record<
    string,
    (typeof NAV)[number]
  >;
  const orderedIds = isMediaOnly
    ? (['media', 'comics'] as ViewId[])
    : myNavOrder.filter((id) => id !== 'themestudio' || themeStudioUnlocked);
  const navItems = orderedIds
    .map((id) => navById[id])
    .filter(Boolean) as typeof NAV;

  const canReorderNav = !isMediaOnly;
  const tabItems = navItems.slice(0, 4);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSidebarOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  const onNavDragStart = (e: DragEvent, id: ViewId) => {
    if (!canReorderNav) return;
    e.dataTransfer.setData('text/hq-nav', id);
    e.dataTransfer.effectAllowed = 'move';
    setNavDragging(id);
  };

  const onNavDragEnd = () => {
    setNavDragging(null);
    setNavDropTarget(null);
  };

  const onNavDragOver = (e: DragEvent, id: ViewId) => {
    if (!canReorderNav || !navDragging || navDragging === id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (navDropTarget !== id) setNavDropTarget(id);
  };

  const onNavDrop = (e: DragEvent, toId: ViewId) => {
    if (!canReorderNav) return;
    e.preventDefault();
    e.stopPropagation();
    const fromId = e.dataTransfer.getData('text/hq-nav') || navDragging || '';
    setNavDragging(null);
    setNavDropTarget(null);
    if (!isNavViewId(fromId) || fromId === toId) return;
    setMyNavOrder(reorderNavDrop(myNavOrder, fromId, toId));
  };

  const navBtn = (active: boolean, opts?: { dragging?: boolean; dropTarget?: boolean }) =>
    cn(
      'group w-full flex items-center rounded-xl text-sm font-medium transition-all',
      collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5',
      active ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-nav-hover hover:text-fg',
      opts?.dragging && 'opacity-40',
      opts?.dropTarget && 'ring-2 ring-accent/50 bg-accent/10',
      canReorderNav && 'cursor-grab active:cursor-grabbing',
    );

  return (
    <div
      className="hq-shell h-dvh max-h-dvh flex overflow-hidden bg-page text-fg relative"
      style={{
        // Pattern wallpapers paint here; photo wallpapers use the blur layer below
        backgroundImage:
          'var(--app-wallpaper-image, none)',
        backgroundSize: 'var(--app-wallpaper-size, auto)',
        backgroundRepeat: 'var(--app-wallpaper-repeat, repeat)',
        backgroundAttachment: 'var(--app-wallpaper-attachment, scroll)',
      }}
    >
      {/* Soft blur under content when wallpaper is a picture-frame photo */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.92]"
        style={{
          display: 'var(--app-wallpaper-photo-layer, none)',
          zIndex: 0,
        }}
        aria-hidden
      >
        <div
          className="absolute inset-[-24px]"
          style={{
            backgroundImage: 'var(--app-wallpaper-image, none)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(var(--app-wallpaper-blur, 28px))',
          }}
        />
      </div>
      {cloudError && (
        <div className="fixed top-0 inset-x-0 z-[100] bg-red-500 text-white text-sm font-medium px-4 py-2 flex items-center justify-center gap-2 shadow-lg">
          <span>⚠️ Something didn't save: {cloudError}. Don't close this yet — trying again.</span>
        </div>
      )}
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'relative z-10',
          'hidden lg:flex flex-col shrink-0 h-full max-h-dvh border-r border-border bg-sidebar transition-[width] duration-200 ease-out',
          collapsed ? 'w-[4.25rem]' : 'w-64',
        )}
      >
        <div className={cn('border-b border-border', collapsed ? 'p-3' : 'p-5')}>
          <div className={cn('flex items-center', collapsed ? 'justify-center' : 'gap-3')}>
            <img
              src="/hq-mark.png"
              alt="GreenHQ"
              width={40}
              height={40}
              className="w-10 h-10 rounded-xl shrink-0 shadow-sm"
              title={settings.familyName}
            />
            {!collapsed && (
              <div className="min-w-0">
                <h1 className="font-semibold truncate text-fg">{settings.familyName}</h1>
                <p className="text-xs text-faint">
                  {pendingWrites > 0 ? (
                    <span className="text-amber-500">● Saving…</span>
                  ) : cloudError ? (
                    <span className="text-red-500" title={cloudError}>
                      ● Not saved — {cloudError}
                    </span>
                  ) : syncStatus === 'live' ? (
                    <span className="text-accent">● Synced</span>
                  ) : syncStatus === 'connecting' ? (
                    <span className="text-amber-500">● Syncing…</span>
                  ) : syncStatus === 'error' ? (
                    <span className="text-red-500">● Offline</span>
                  ) : (
                    'Command Centre · local'
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        <nav className={cn('flex-1 min-h-0 overflow-y-auto space-y-1', collapsed ? 'p-2' : 'p-3')}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              draggable={canReorderNav}
              onDragStart={(e) => onNavDragStart(e, item.id)}
              onDragEnd={onNavDragEnd}
              onDragOver={(e) => onNavDragOver(e, item.id)}
              onDrop={(e) => onNavDrop(e, item.id)}
              onClick={() => setView(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
              aria-label={item.label}
              className={navBtn(view === item.id, {
                dragging: navDragging === item.id,
                dropTarget: navDropTarget === item.id && navDragging !== item.id,
              })}
              title={canReorderNav ? `${item.label} — drag to reorder` : item.label}
            >
              {!collapsed && canReorderNav && (
                <GripVertical className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover:opacity-40 group-focus-visible:opacity-40" aria-hidden />
              )}
              <span className="relative">
                <item.icon className="w-5 h-5 shrink-0" />
                {item.id === 'messages' && unread > 0 && collapsed && (
                  <span className="absolute -top-1 -right-1 bg-accent text-accent-ink text-[9px] font-bold min-w-[14px] h-3.5 px-0.5 rounded-full flex items-center justify-center">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </span>
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === 'messages' && unread > 0 && (
                    <span className="bg-accent text-accent-ink text-xs font-bold px-1.5 py-0.5 rounded-full">
                      {unread}
                    </span>
                  )}
                </>
              )}
            </button>
          ))}
        </nav>

        <div className={cn('border-t border-border space-y-2', collapsed ? 'p-2' : 'p-3')}>
          {isParent && (
            <button
              type="button"
              onClick={() => setView('settings')}
              className={navBtn(view === 'settings')}
              title="Settings"
            >
              <Settings className="w-5 h-5 shrink-0" />
              {!collapsed && 'Settings'}
            </button>
          )}

          {currentUser && !collapsed && (
            <div className="pt-2 px-2 space-y-2">
              <p className="text-xs text-faint px-1 mb-1">Signed in as</p>
              <button
                type="button"
                onClick={() => setSwitcherOpen(true)}
                className="w-full flex items-center gap-2.5 px-1 py-1.5 rounded-xl bg-surface-2 border border-border hover:border-accent/40 transition text-left"
                title="Switch profile"
                aria-label="Switch profile"
              >
                <Avatar {...currentUser} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate text-fg">
                    {currentUser.name}
                    <span className="text-[11px] font-normal text-faint capitalize ml-1.5">
                      · {currentUser.role}
                    </span>
                  </p>
                  {nameFlairLabel(currentUser.nameFlairText) ? (
                    <p
                      className={cn(
                        'text-[11px] truncate font-medium',
                        !currentUser.nameFlairColor && 'text-accent',
                      )}
                      style={
                        currentUser.nameFlairColor
                          ? { color: currentUser.nameFlairColor }
                          : undefined
                      }
                    >
                      {nameFlairLabel(currentUser.nameFlairText)}
                    </p>
                  ) : null}
                </div>
              </button>
              <button
                type="button"
                onClick={() => void toggleNotifs()}
                className={cn(
                  'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors',
                  notifOn
                    ? 'text-accent bg-accent/10 hover:bg-accent/15'
                    : 'text-muted hover:bg-nav-hover hover:text-fg',
                )}
              >
                {notifOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                {notifOn ? 'Notifications on' : 'Enable notifications'}
              </button>
              {authUser && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" />
                  {signingOut ? 'Signing out…' : 'Log out'}
                </button>
              )}
            </div>
          )}

          {currentUser && collapsed && (
            <div className="flex flex-col items-center gap-1">
              <button type="button" onClick={() => setSwitcherOpen(true)} title="Switch profile">
                <Avatar {...currentUser} size="sm" />
              </button>
              <button
                type="button"
                onClick={() => void toggleNotifs()}
                className={cn(
                  'p-2 rounded-xl transition-colors',
                  notifOn ? 'text-accent hover:bg-accent/10' : 'text-muted hover:bg-nav-hover',
                )}
                title={notifOn ? 'Notifications on' : 'Enable notifications'}
              >
                {notifOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </button>
              {authUser && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                  className="p-2 rounded-xl text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                  title="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

        </div>
      </aside>

      <div className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0 h-full">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 lg:px-6 h-14 border-b border-border bg-header backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/hq-mark.png" alt="" width={32} height={32} className="lg:hidden w-8 h-8 rounded-lg shrink-0" />
            {/* Desktop: toggle sidebar collapse from the header */}
            <button
              type="button"
              className="hidden lg:inline-flex p-2 -ml-1 rounded-xl hover:bg-nav-hover text-muted"
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? 'Expand menu' : 'Collapse menu'}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-5 h-5" />
              ) : (
                <PanelLeftClose className="w-5 h-5" />
              )}
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate text-fg lg:hidden">{settings.familyName}</p>
              <p className="text-sm font-medium truncate text-muted hidden lg:block">
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
              {nameFlairLabel(currentUser?.nameFlairText) ? (
                <p
                  className={cn(
                    'text-xs truncate font-medium',
                    !currentUser?.nameFlairColor && 'text-accent',
                  )}
                  style={
                    currentUser?.nameFlairColor
                      ? { color: currentUser.nameFlairColor }
                      : undefined
                  }
                >
                  {nameFlairLabel(currentUser?.nameFlairText)}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <WordleHeaderChip />
            <WeatherHeaderChip />
            <button
              type="button"
              onClick={() => void toggleNotifs()}
              className={cn(
                'hidden lg:block p-2 rounded-xl transition-colors',
                notifOn ? 'text-accent hover:bg-accent/10' : 'text-muted hover:bg-nav-hover',
              )}
              title={notifOn ? 'Notifications on — click to disable' : 'Enable notifications'}
              aria-label={notifOn ? 'Turn notifications off' : 'Turn notifications on'}
            >
              {notifOn ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
            </button>
            {currentUser && (
              <button
                type="button"
                onClick={() => setSwitcherOpen(true)}
                className="shrink-0 rounded-full ring-offset-2 ring-offset-page hover:ring-2 hover:ring-accent/50 transition"
                title="Switch profile"
                aria-label="Switch profile"
              >
                <Avatar {...currentUser} size="sm" />
              </button>
            )}
          </div>
        </header>
        <main className={cn('flex-1 min-h-0 overflow-y-auto', view !== 'messages' && 'pb-6')}>{children}</main>

        {/* Phone / tablet tab bar: the first four pages in this member's order */}
        <nav
          data-tabbar
          aria-label="Main"
          className="lg:hidden shrink-0 flex border-t border-border bg-header backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
        >
          {tabItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
              className={cn(
                'flex-1 min-w-0 h-16 flex flex-col items-center justify-center gap-1 text-xs font-medium',
                view === item.id ? 'text-accent' : 'text-muted',
              )}
            >
              <item.icon className="w-6 h-6" aria-hidden />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-haspopup="dialog"
            className={cn(
              'flex-1 min-w-0 h-16 flex flex-col items-center justify-center gap-1 text-xs font-medium',
              tabItems.some((i) => i.id === view) ? 'text-muted' : 'text-accent',
            )}
          >
            <span className="relative">
              <Menu className="w-6 h-6" aria-hidden />
              {unread > 0 && !tabItems.some((i) => i.id === 'messages') && (
                <span className="absolute -top-1 -right-3 bg-accent text-accent-ink text-[10px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center">
                  {unread > 9 ? '9+' : unread}
                  <span className="sr-only"> unread messages</span>
                </span>
              )}
            </span>
            More
          </button>
        </nav>
      </div>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-[min(100%,18rem)] max-w-full h-full bg-sidebar border-r border-border flex flex-col shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/hq-mark.png"
                  alt="GreenHQ"
                  width={36}
                  height={36}
                  className="w-9 h-9 rounded-xl shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-semibold truncate">{settings.familyName}</p>
                  <p className="text-xs text-faint truncate">
                    {pendingWrites > 0
                      ? 'Saving…'
                      : cloudError
                        ? 'Not saved — check connection'
                        : syncStatus === 'live'
                          ? 'Live sync'
                          : 'Local'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="p-2 rounded-xl hover:bg-nav-hover text-muted"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  draggable={canReorderNav}
                  onDragStart={(e) => onNavDragStart(e, item.id)}
                  onDragEnd={onNavDragEnd}
                  onDragOver={(e) => onNavDragOver(e, item.id)}
                  onDrop={(e) => onNavDrop(e, item.id)}
                  onClick={() => {
                    setView(item.id);
                    setSidebarOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all',
                    view === item.id
                      ? 'bg-accent/15 text-accent'
                      : 'text-muted hover:bg-nav-hover hover:text-fg',
                    navDragging === item.id && 'opacity-40',
                    navDropTarget === item.id && navDragging !== item.id && 'ring-2 ring-accent/50 bg-accent/10',
                    canReorderNav && 'cursor-grab active:cursor-grabbing',
                  )}
                >
                  <item.icon className="w-5 h-5" /> {item.label}
                </button>
              ))}
              {isParent && (
                <button
                  type="button"
                  onClick={() => {
                    setView('settings');
                    setSidebarOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all',
                    view === 'settings'
                      ? 'bg-accent/15 text-accent'
                      : 'text-muted hover:bg-nav-hover hover:text-fg',
                  )}
                >
                  <Settings className="w-5 h-5" /> Settings
                </button>
              )}
            </nav>
            {currentUser && (
              <div className="p-3 border-t border-border space-y-2">
                <div className="flex items-center gap-2.5 px-1 py-1.5 rounded-xl bg-surface-2 border border-border">
                  <Avatar {...currentUser} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate text-fg">
                      {currentUser.name}
                      <span className="text-[11px] font-normal text-faint capitalize ml-1.5">
                        · {currentUser.role}
                      </span>
                    </p>
                    {nameFlairLabel(currentUser.nameFlairText) ? (
                      <p
                        className={cn(
                          'text-[11px] truncate font-medium',
                          !currentUser.nameFlairColor && 'text-accent',
                        )}
                        style={
                          currentUser.nameFlairColor
                            ? { color: currentUser.nameFlairColor }
                            : undefined
                        }
                      >
                        {nameFlairLabel(currentUser.nameFlairText)}
                      </p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleNotifs()}
                  className={cn(
                    'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors',
                    notifOn
                      ? 'text-accent bg-accent/10 hover:bg-accent/15'
                      : 'text-muted hover:bg-nav-hover hover:text-fg',
                  )}
                >
                  {notifOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  {notifOn ? 'Notifications on' : 'Enable notifications'}
                </button>
                {authUser && (
                  <button
                    type="button"
                    onClick={() => {
                      setSidebarOpen(false);
                      void handleSignOut();
                    }}
                    disabled={signingOut}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                  >
                    <LogOut className="w-4 h-4" />
                    {signingOut ? 'Signing out…' : 'Log out'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <ProfileSwitcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />

    </div>
  );
}


/** Always-visible daily Wordle competition strip in the main header. */
function WordleHeaderChip() {
  const { data, getMember, setView, currentUser } = useApp();
  const seed = todaySeed();
  const daily = data.wordleDaily;
  const solves =
    daily && daily.seed === seed
      ? [...daily.solves].sort(
          (a, b) => a.guesses - b.guesses || a.at.localeCompare(b.at),
        )
      : [];

  const iSolved = currentUser
    ? solves.some((s) => s.memberId === currentUser.id)
    : false;

  const names =
    solves.length === 0
      ? 'nobody yet — tap to play'
      : solves
          .map((s) => {
            const m = getMember(s.memberId);
            const name = m?.name || s.name;
            return `${name} (${s.guesses}/6)`;
          })
          .join(', ');

  const goPlay = () => {
    setView('play');
  };

  return (
    <button
      type="button"
      onClick={() => goPlay()}
      className={cn(
        'relative z-40 cursor-pointer select-none',
        'flex items-center gap-1.5 shrink-0 min-h-9 whitespace-nowrap',
        'text-xs font-semibold rounded-full px-3 py-1.5 border transition-colors',
        'active:scale-[0.98]',
        solves.length === 0
          ? 'border-border text-muted hover:border-accent/50 hover:text-accent hover:bg-accent/10'
          : iSolved
            ? 'border-success/50 text-success bg-success/10 hover:bg-success/20'
            : 'border-accent/50 text-accent bg-accent/10 hover:bg-accent/20',
      )}
      aria-label={`Today's Wordle solvers: ${names}. Open Play.`}
      title={`Today's solvers: ${names}`}
    >
      <span className="shrink-0" aria-hidden>
        {solves.length === 0 ? '🔤' : '🏆'}
      </span>
      <span>{solves.length === 0 ? 'Wordle' : `Wordle · ${solves.length} solved`}</span>
    </button>
  );
}
