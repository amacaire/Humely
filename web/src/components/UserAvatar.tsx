import { initials } from '../lib/avatar-color';

const SIZES = {
  sm: 'h-8 w-8 text-[10px]',
  md: 'h-9 w-9 text-[11px]',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
} as const;

/** Avatar of the signed-in account: its photo when one was set, otherwise initials — colour/background is left to the
 * caller via `className` (the compact top-bar button and the menu header already use two different treatments, and the
 * settings page preview a third). The photo is a validated raster data URL (never SVG), same discipline as OrgAvatar. */
export function UserAvatar({ name, avatarDataUrl, size = 'md', className = '' }: { name: string; avatarDataUrl?: string | null; size?: keyof typeof SIZES; className?: string }) {
  if (avatarDataUrl && avatarDataUrl.startsWith('data:image/')) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={avatarDataUrl} alt="" className={`shrink-0 rounded-full object-cover ${SIZES[size]} ${className}`} />;
  }
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-bold ${SIZES[size]} ${className}`}>
      {initials(name) || '?'}
    </span>
  );
}
