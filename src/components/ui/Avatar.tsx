import { cn } from '../../lib/cn';
import { avatarFlairBoxShadow, avatarFlairShapeClass } from '../../lib/flair';
import { isAnyPortraitId, portraitSrc } from '../../lib/portraitPath';

interface AvatarProps {
  name?: string;
  color?: string;
  emoji?: string;
  initials?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /** Portrait id — roster "03_12" or cobra "cobra_01_09" */
  avatarPortraitId?: string | null;
  /** Custom uploaded photo URL (R2). Wins over portrait packs when set. */
  avatarCustomUrl?: string | null;
  avatarFlairId?: string;
  avatarFlairShape?: string;
  avatarFlairColor?: string;
  /** Member id: tapping the avatar opens that person's profile card. */
  profileId?: string;
}

export function Avatar({
  name,
  color = '#6366f1',
  emoji,
  initials,
  size = 'md',
  className,
  avatarPortraitId,
  avatarCustomUrl,
  avatarFlairShape,
  avatarFlairColor,
  profileId,
}: AvatarProps) {
  const s = { sm: 'w-10 h-10 text-xl', md: 'w-12 h-12 text-2xl', lg: 'w-16 h-16 text-3xl' }[size];
  const shape = avatarFlairShapeClass(avatarFlairShape || 'circle');
  const glow = avatarFlairBoxShadow(avatarFlairColor);
  const custom = (avatarCustomUrl || '').trim() || null;
  const packSrc = portraitSrc(avatarPortraitId);
  const src = custom || (isAnyPortraitId(avatarPortraitId) ? packSrc : null);
  const useImage = !!src;

  const open = profileId
    ? (e: React.SyntheticEvent) => {
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent('fcc:open-profile', { detail: profileId }));
      }
    : undefined;

  return (
    <div
      {...(open
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `${name || 'Member'}'s page`,
            onClick: open,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                open(e);
              }
            },
          }
        : {})}
      className={cn(
        open && 'cursor-pointer hover:ring-2 hover:ring-accent/50 transition',
        'flex items-center justify-center font-semibold text-white shrink-0 leading-none overflow-hidden',
        s,
        shape,
        className,
      )}
      style={{
        backgroundColor: useImage ? '#f8fafc' : color,
        boxShadow: glow,
      }}
      title={name}
    >
      {useImage ? (
        <img
          src={src!}
          alt={name || 'Avatar'}
          className="w-full h-full object-cover"
          draggable={false}
        />
      ) : (
        emoji || initials
      )}
    </div>
  );
}
