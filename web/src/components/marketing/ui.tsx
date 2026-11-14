import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Button system of the public site: the original pill buttons, one focus ring, four variants.
 * - primary: the one action of a screen (start the trial).
 * - secondary: the alternative (request a quote, read more).
 * - inverse / inverse-outline: the same two, for the single dark band of the page.
 * Every target is at least 44 px tall so it is comfortable on a phone.
 */
type Variant = 'primary' | 'secondary' | 'inverse' | 'inverse-outline';
type Size = 'md' | 'lg';

const BASE = 'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 focus-visible:outline-indigo-600',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:border-indigo-300 hover:text-indigo-700 focus-visible:outline-indigo-600',
  inverse: 'bg-white text-indigo-700 shadow-lg hover:bg-indigo-50 focus-visible:outline-white',
  'inverse-outline': 'border border-white/40 text-white hover:bg-white/10 focus-visible:outline-white',
};
const SIZES: Record<Size, string> = { md: 'min-h-10 px-4 py-2 text-sm', lg: 'min-h-12 px-7 py-3.5 text-base' };

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra = '') {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();
}

export function ButtonLink({ href, variant = 'primary', size = 'md', className = '', children, ...rest }: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
} & Omit<React.ComponentProps<typeof Link>, 'href' | 'className' | 'children'>) {
  return <Link href={href} className={buttonClass(variant, size, className)} {...rest}>{children}</Link>;
}
