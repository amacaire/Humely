"use client";

import { avatarTone } from '../../lib/league-format';
import { getApiOrigin } from '../../lib/api';
import { BadgeIcon } from '../gamification/BadgeIcon';

const SIZE = { sm: 'h-8 w-8 text-[11px]', md: 'h-11 w-11 text-sm', lg: 'h-14 w-14 text-base', xl: 'h-20 w-20 text-xl' } as const;
const ICON = { sm: 15, md: 20, lg: 26, xl: 36 } as const;

/**
 * Avatar without any photo: the initials on a stable colour, or — in anonymous mode, where nobody is identified — the level's
 * icon on a neutral disc. The name is always written next to it: the colour never carries information on its own.
 */
export function PersonAvatar({ label, initials, levelIcon, size = 'md', ring, className, avatarUrl }: { label: string; initials: string | null; levelIcon: string; size?: keyof typeof SIZE; ring?: 'gold' | 'you'; className?: string; avatarUrl?: string | null }) {
  const ringClass = ring === 'gold' ? 'ring-[3px] ring-amber-400 ring-offset-2 ring-offset-white' : ring === 'you' ? 'ring-2 ring-violet-500 ring-offset-2 ring-offset-white' : '';
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`${getApiOrigin()}${avatarUrl}`} alt="" className={`shrink-0 rounded-full object-cover ${SIZE[size]} ${ringClass} ${className ?? ''}`} />
    );
  }
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${SIZE[size]} ${initials ? avatarTone(label) : 'bg-slate-600'} ${ringClass} ${className ?? ''}`}>
      {initials ? initials : <BadgeIcon name={levelIcon} size={ICON[size]} />}
    </span>
  );
}
