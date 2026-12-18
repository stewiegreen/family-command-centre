import { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Modal } from '../ui/Modal';
import { embyItems, embyImageUrl } from '../../lib/emby';
import { komgaSeries, komgaSeriesThumbUrl, seriesTitle } from '../../lib/komga';
import type { FavoriteItem, FavoriteKind } from '../../types';

const TITLES: Record<FavoriteKind, string> = {
  comics: 'Pick a comic',
  movies: 'Pick a movie',
  tv: 'Pick a TV show',
  music: 'Pick music',
};

export function favoriteImage(f: FavoriteItem, memberId?: string): string {
  return f.src === 'komga' ? komgaSeriesThumbUrl(f.id, memberId) : embyImageUrl(f.id, 240);
}

/** Search the family library (Emby / Komga) and choose one item. Library only — no free text. */
export function FavoritePicker({
  kind,
  open,
  onClose,
  onPick,
}: {
  kind: FavoriteKind;
  open: boolean;
  onClose: () => void;
  onPick: (f: FavoriteItem) => void;
}) {
  const { data, currentUser } = useApp();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [results, setResults] = useState<FavoriteItem[]>([]);
  const embyUserId =
    currentUser?.embyUserId?.trim() || data.members.find((m) => m.embyUserId?.trim())?.embyUserId?.trim() || '';

  useEffect(() => {
    if (!open) {
      setQ('');
      setResults([]);
      setErr('');
    }
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (!open || term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setBusy(true);
    setErr('');
    const t = window.setTimeout(async () => {
      try {
        let out: FavoriteItem[] = [];
        if (kind === 'comics') {
          const page = await komgaSeries({ search: term, size: 24, memberId: currentUser?.id });
          out = (page.content || []).map((s) => ({ src: 'komga' as const, id: s.id, title: seriesTitle(s) }));
        } else {
          if (!embyUserId) throw new Error('No Emby user is linked yet (Settings → Family).');
          const types =
            kind === 'movies' ? 'Movie' : kind === 'tv' ? 'Series' : 'MusicAlbum,Audio,MusicArtist';
          const { items } = await embyItems(embyUserId, {
            searchTerm: term,
            recursive: true,
            includeItemTypes: types,
            limit: 24,
          });
          out = items.map((i) => ({
            src: 'emby' as const,
            id: i.PrimaryImageItemId || i.Id,
            title: i.Name || 'Untitled',
            year: i.ProductionYear,
            kind: i.Type,
            sub: i.AlbumArtist || i.Artists?.[0] || undefined,
          }));
        }
        if (!cancelled) setResults(out);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Search failed');
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [q, kind, open, embyUserId, currentUser?.id]);

  return (
    <Modal open={open} onClose={onClose} title={TITLES[kind]}>
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search the library…"
            aria-label="Search the library"
            className="w-full bg-input border border-border-strong rounded-xl pl-9 pr-3 py-2.5 text-sm text-fg"
          />
        </div>
        {busy && (
          <p className="text-xs text-muted flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching…
          </p>
        )}
        {err && <p className="text-xs text-danger">{err}</p>}
        {!busy && !err && q.trim().length >= 2 && results.length === 0 && (
          <p className="text-sm text-muted">Nothing found in the library.</p>
        )}
        <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[55vh] overflow-y-auto">
          {results.map((r) => (
            <li key={`${r.src}-${r.id}-${r.title}`}>
              <button
                type="button"
                onClick={() => {
                  onPick(r);
                  onClose();
                }}
                className="w-full text-left rounded-xl border border-border bg-inset/40 hover:border-accent overflow-hidden"
              >
                <img
                  src={favoriteImage(r, currentUser?.id)}
                  alt=""
                  loading="lazy"
                  className="w-full aspect-[2/3] object-cover bg-inset"
                />
                <span className="block p-1.5 text-[11px] leading-tight text-fg line-clamp-2">
                  {r.title}
                  {r.year ? ` (${r.year})` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
