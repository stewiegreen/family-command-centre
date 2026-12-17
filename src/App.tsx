import { lazy, Suspense, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { MusicPlayerProvider } from './context/MusicPlayerContext';
import { MiniMusicPlayer } from './components/music/MiniMusicPlayer';
import { MusicPlayer } from './components/music/MusicPlayer';
import { Layout } from './components/Layout';
import { AuthScreen } from './components/AuthScreen';
import { FamilySetupScreen } from './components/FamilySetupScreen';
import { Dashboard } from './pages/Dashboard';
// Eager: Quick add signals these pages right after switching to them
import { CalendarPage } from './pages/CalendarPage';
import { TodosPage } from './pages/TodosPage';
import { ChangeEmailPage } from './pages/ChangeEmailPage';
import { KidPinGate } from './components/PinGate';
import { NotificationWatcher } from './components/NotificationWatcher';
import { QuickAddFab } from './components/QuickAddFab';
import { HAS_BUILT_IN_CONFIG } from './lib/firebaseConfig';
import { registerNotificationSw } from './lib/notifications';
import { Loading, PageBoundary } from './components/ui/PageState';

const ChoresPage = lazy(() => import('./pages/ChoresPage').then((m) => ({ default: m.ChoresPage })));
const SchoolPage = lazy(() => import('./pages/SchoolPage').then((m) => ({ default: m.SchoolPage })));
const ShoppingPage = lazy(() => import('./pages/ShoppingPage').then((m) => ({ default: m.ShoppingPage })));
const RecipesPage = lazy(() => import('./pages/RecipesPage').then((m) => ({ default: m.RecipesPage })));
const NotesPage = lazy(() => import('./pages/NotesPage').then((m) => ({ default: m.NotesPage })));
const JournalPage = lazy(() => import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage })));
const MediaPage = lazy(() => import('./pages/MediaPage').then((m) => ({ default: m.MediaPage })));
const ComicsPage = lazy(() => import('./pages/ComicsPage').then((m) => ({ default: m.ComicsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ShopPage = lazy(() => import('./pages/ShopPage').then((m) => ({ default: m.ShopPage })));
const RatesPage = lazy(() => import('./pages/RatesPage').then((m) => ({ default: m.RatesPage })));
const CoinMathPage = lazy(() => import('./pages/CoinMathPage').then((m) => ({ default: m.CoinMathPage })));
const ThemeStudioPage = lazy(() => import('./pages/ThemeStudioPage').then((m) => ({ default: m.ThemeStudioPage })));
const PlayPage = lazy(() => import('./pages/PlayPage').then((m) => ({ default: m.PlayPage })));

function AppShell() {
  const {
    view,
    isParent,
    isMediaOnly,
    setView,
    authReady,
    authUser,
    needsFamilySetup,
    cloudReady,
    familyId,
    loadCloudConfig,
    syncStatus,
  } = useApp();

  useEffect(() => {
    void registerNotificationSw();
  }, []);

  useEffect(() => {
    if (isMediaOnly && view !== 'media' && view !== 'comics') setView('media');
    else if (view === 'settings' && !isParent) setView(isMediaOnly ? 'media' : 'dashboard');
  }, [view, isParent, isMediaOnly, setView]);

  if (!authReady) return <Loading full />;

  const hasCfg = HAS_BUILT_IN_CONFIG || !!loadCloudConfig();

  // Built-in or saved config: require sign-in before the main app
  if (hasCfg && !authUser) {
    // Wait until cloud init finished (or failed into auth screen anyway)
    if (!cloudReady && syncStatus === 'connecting') {
      return <Loading full label="Connecting…" />;
    }
    return <AuthScreen />;
  }

  // TEMP: /#change-email — remove ChangeEmailPage + this block after @greenhq.io migration
  if (authUser && typeof window !== 'undefined' && window.location.hash.replace(/^#/, '') === 'change-email') {
    return <ChangeEmailPage />;
  }

  if (authUser && (needsFamilySetup || !familyId) && syncStatus !== 'live' && syncStatus !== 'connecting') {
    return <FamilySetupScreen />;
  }

  return (
    <KidPinGate>
      <NotificationWatcher />
      <Layout>
        <PageBoundary key={view}>
        <Suspense fallback={<Loading />}>
        {isMediaOnly ? (
          <MediaPage />
        ) : (
          <>
            {view === 'dashboard' && <Dashboard />}
            {view === 'calendar' && <CalendarPage />}
            {view === 'todos' && <TodosPage />}
            {view === 'chores' && <ChoresPage />}
            {view === 'shop' && <ShopPage />}
            {view === 'rates' && isParent && <RatesPage />}
            {view === 'school' && <SchoolPage />}
            {view === 'shopping' && <ShoppingPage />}
            {view === 'recipes' && <RecipesPage />}
            {view === 'notes' && <NotesPage />}
            {view === 'journal' && <JournalPage />}
            {view === 'messages' && <MessagesPage />}
            {view === 'media' && <MediaPage />}
            {view === 'comics' && <ComicsPage />}
            {view === 'themestudio' && <ThemeStudioPage />}
            {view === 'play' && <PlayPage />}
            {view === 'settings' && isParent && <SettingsPage />}
            {view === 'coinmath' && isParent && <CoinMathPage />}
          </>
        )}
        </Suspense>
        </PageBoundary>
        <QuickAddFab />
        <MiniMusicPlayer />
        <MusicPlayer />
      </Layout>
    </KidPinGate>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MusicPlayerProvider>
        <AppShell />
      </MusicPlayerProvider>
    </AppProvider>
  );
}
