import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Palette, Plus, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { EditorModal, useLookEditorState } from '../ProfileLookEditor';
import { FavoritePicker, favoriteImage } from './FavoritePicker';
import { withAppearance } from '../../lib/appearance';
import { nameFlairLabel } from '../../lib/flair';
import { GAME_ICONS, GAME_LABELS } from '../../lib/gameStats';
import { cn } from '../../lib/cn';
import type { FavoriteItem, FavoriteKind, GameStatKey } from '../../types';

const KINDS: { id: FavoriteKind; label: string; icon: string }[] = [
  { id: 'comics', label: 'Comics', icon: '📚' },
  { id: 'movies', label: 'Movies', icon: '🎬' },
  { id: 'tv', label: 'TV', icon: '📺' },
  { id: 'music', label: 'Music', icon: '🎵' },
];
const MAX = 5;

/** Listens for `fcc:open-profile` (fired by <Avatar profileId>) and shows that member's page. */
export function ProfileCardHost() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const h = (e: Event) => setId(String((e as CustomEvent).detail || '') || null);
    window.addEventListener('fcc:open-profile', h);
    return () => window.removeEventListener('fcc:open-profile', h);
  }, []);
  if (!id) return null;
  return <ProfileCard memberId={id} onClose={() => setId(null)} />;
}

function ProfileCard({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const { data, update, currentUser, isParent } = useApp();
  const member = data.members.find((m) => m.id === memberId);
  const look = useLookEditorState();
  const [kind, setKind] = useState<FavoriteKind>('comics');
  const [picking, setPicking] = useState(false);
  const [aboutDraft, setAboutDraft] = useState<string | null>(null);
  if (!member) return null;

  const me = currentUser?.id === memberId;
  const canEdit = me || isParent;
  const shown = withAppearance(member, data);
  const flair = nameFlairLabel(shown.nameFlairText);
  const page = data.profiles?.[memberId] || {};
  const list = page.favorites?.[kind] || [];
  const stats = data.gameStats?.[memberId] || {};

  const setList = (next: FavoriteItem[]) =>
    update((d) => ({
      ...d,
      profiles: {
        ...(d.profiles || {}),
        [memberId]: {
          ...((d.profiles || {})[memberId] || {}),
          favorites: { ...(((d.profiles || {})[memberId] || {}).favorites || {}), [kind]: next.slice(0, MAX) },
        },
      },
    }));
  const saveAbout = (text: string) =>
    update((d) => ({
      ...d,
      profiles: {
        ...(d.profiles || {}),
        [memberId]: { ...((d.profiles || {})[memberId] || {}), about: text.trim().slice(0, 140) },
      },
    }));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    setList(n);
  };

  const gameRows = (Object.keys(GAME_LABELS) as GameStatKey[])
    .map((g) => ({ g, e: stats[g] }))
    .filter((r) => r.e && r.e.played > 0);

  return (
    <>
      <Modal open onClose={onClose} title={`${member.name}'s page`} size="lg">
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar {...shown} size="lg" className="!w-20 !h-20 !text-4xl" />
            <div className="min-w-0 flex-1">
              <p className="text-xl font-bold text-fg truncate">{member.name}</p>
              {flair && <p className="text-xs text-accent font-medium truncate">{flair}</p>}
              {canEdit && aboutDraft !== null ? (
                <input
                  autoFocus
                  value={aboutDraft}
                  maxLength={140}
                  onChange={(e) => setAboutDraft(e.target.value)}
                  onBlur={() => {
                    saveAbout(aboutDraft);
                    setAboutDraft(null);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  placeholder="Write something about you…"
                  className="mt-1 w-full bg-input border border-border-strong rounded-lg px-2 py-1.5 text-sm text-fg"
                />
              ) : (
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setAboutDraft(page.about || '')}
                  className="mt-1 text-sm text-muted text-left disabled:cursor-default"
                >
                  {page.about || (canEdit ? 'Tap to write something about you' : '')}
                </button>
              )}
            </div>
          </div>

          {me && (
            <Button variant="secondary" size="sm" onClick={look.openEditor}>
              <Palette className="w-4 h-4" /> Edit my look
            </Button>
          )}

          {gameRows.length > 0 && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">Games</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {gameRows.map(({ g, e }) => (
                  <div key={g} className="rounded-xl border border-border bg-inset/40 px-3 py-2">
                    <p className="text-xs text-muted">
                      {GAME_ICONS[g]} {GAME_LABELS[g]}
                    </p>
                    <p className="text-sm font-semibold text-fg tabular-nums">
                      {e!.won} win{e!.won === 1 ? '' : 's'}
                      {e!.streak > 1 ? ` · 🔥${e!.streak}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">Top 5 favourites</h3>
            <div className="flex gap-1.5 mb-3" role="tablist">
              {KINDS.map((k) => (
                <button
                  key={k.id}
                  role="tab"
                  aria-selected={kind === k.id}
                  type="button"
                  onClick={() => setKind(k.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs border',
                    kind === k.id ? 'border-accent bg-accent/15 text-accent font-semibold' : 'border-border text-muted',
                  )}
                >
                  {k.icon} {k.label}
                </button>
              ))}
            </div>
            {list.length === 0 && (
              <p className="text-sm text-muted py-2">
                {canEdit ? 'Nothing here yet. Add your favourites!' : `${member.name} hasn't picked any yet.`}
              </p>
            )}
            <ol className="space-y-2">
              {list.map((f, i) => (
                <li key={`${f.id}-${i}`} className="flex items-center gap-3 rounded-xl border border-border bg-inset/40 p-2">
                  <span className="w-6 text-center text-lg font-bold text-accent tabular-nums">{i + 1}</span>
                  <img
                    src={favoriteImage(f, currentUser?.id)}
                    alt=""
                    className="w-10 h-14 rounded object-cover bg-inset shrink-0"
                    loading="lazy"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-fg truncate">{f.title}</p>
                    <p className="text-[11px] text-muted truncate">{[f.sub, f.year].filter(Boolean).join(' · ')}</p>
                  </div>
                  {canEdit && (
                    <div className="flex items-center shrink-0">
                      <button type="button" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="p-1.5 text-muted hover:text-fg disabled:opacity-30">
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button type="button" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === list.length - 1} className="p-1.5 text-muted hover:text-fg disabled:opacity-30">
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button type="button" aria-label={`Remove ${f.title}`} onClick={() => setList(list.filter((_, j) => j !== i))} className="p-1.5 text-muted hover:text-danger">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
            {canEdit && list.length < MAX && (
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => setPicking(true)}>
                <Plus className="w-4 h-4" /> Add {KINDS.find((k) => k.id === kind)!.label.toLowerCase()}
              </Button>
            )}
          </section>
        </div>
      </Modal>
      <FavoritePicker
        kind={kind}
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(f) => !list.some((x) => x.id === f.id && x.src === f.src) && setList([...list, f])}
      />
      {me && <EditorModal s={look} />}
    </>
  );
}
