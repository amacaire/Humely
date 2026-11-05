import { publicApiUrl } from '../../lib/api';
import Image from 'next/image';

/** The Humely star-and-shield mark: the same mark on every employee page, in place of the former mascot head. */
function HumelyStarShield({ height, decorative, themed }: { height: number; decorative?: boolean; themed?: boolean }) {
  return <Image src="/brand/humely-star-shield.png" alt={decorative ? '' : 'Humely'} aria-hidden={decorative || undefined} width={height} height={height} unoptimized className={`shrink-0 ${themed ? 'dark:rounded-full dark:bg-white dark:p-px' : ''}`} />;
}

/** What the API sends on every employee-facing page (organizations/branding.service.ts): the organisation's name and logo. */
export type PublicBranding = { name: string; logoUrl: string | null };

/**
 * Header mark of an employee-facing page: the ORGANISATION first (its logo, or its name), Humely second — employees recognise
 * their employer's communication, and still see who runs it. Without branding (loading, invalid link): Humely only.
 */
/** `themed`: for a page that follows the system's dark theme; the others are drawn in light colours whatever the theme. */
export function OrgBrand({ branding, product, compact = false, themed = false }: { branding?: PublicBranding | null; product?: string; compact?: boolean; themed?: boolean }) {
  const name = branding?.name?.trim();
  if (!name) {
    return <div className="flex items-center gap-2 text-sm font-bold text-slate-900"><HumelyStarShield themed={themed} height={compact ? 24 : 28} decorative />Humely{product ? ` · ${product}` : ''}</div>;
  }
  return (
    <div className="flex min-w-0 items-center gap-3">
      {branding?.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={publicApiUrl(branding.logoUrl)} alt={name} className={`${compact ? 'h-7' : 'h-9'} w-auto max-w-[180px] object-contain`} />
      ) : (
        <span className={`truncate text-sm font-bold text-slate-900 ${themed ? 'dark:text-slate-100' : ''}`}>{name}</span>
      )}
      <span className={`flex shrink-0 items-center gap-1.5 border-l border-slate-200 pl-3 text-xs font-semibold text-slate-500 ${themed ? 'dark:border-slate-700 dark:text-slate-300' : ''}`}>
        <HumelyStarShield themed={themed} height={compact ? 16 : 18} decorative />
        <span>{product ?? 'Humely'}</span>
      </span>
    </div>
  );
}
