import { getOrgColor, initials } from '../lib/avatar-color';
import { publicApiUrl } from '../lib/api';

const SIZES = {
  sm: 'h-7 w-7 text-[10px]',
  md: 'h-9 w-9 text-[11px]',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-xl rounded-2xl',
} as const;

/** Avatar of an organization: its logo when one was set, otherwise colored initials — the color is a deterministic hash of its
 * id, so it stays stable across renames and lets a reseller managing several organizations tell them apart at a glance in
 * the switcher, the management page, and the creation preview. The logo is the API's cacheable logo path
 * (`/public/branding/:id/logo?v=…`, a validated PNG/JPEG/WebP — never SVG), or a data URL for a local preview. */
export function OrgAvatar({ id, name, size = 'md', logoUrl }: { id: string; name: string; size?: keyof typeof SIZES; logoUrl?: string | null }) {
  const src = logoUrl?.startsWith('data:image/') ? logoUrl : logoUrl?.startsWith('/public/branding/') ? publicApiUrl(logoUrl) : null;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={`shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-slate-200 dark:ring-slate-700 ${SIZES[size]}`} />;
  }
  const color = getOrgColor(id);
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-lg font-bold ${color.bg} ${color.text} ${SIZES[size]}`}>
      {initials(name) || '?'}
    </span>
  );
}
