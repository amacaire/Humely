import Image from 'next/image';

// The Humely lockup is the star-burst/shield mark + "HUMELY" wordmark PNG (background-removed from
// the brand-supplied source, see HumelyLogoShield's former doc comment in git history for the
// extraction notes) — adopted site-wide after trialling on /tarification and /produits/simulation.
// The mark-alone SVGs below are still the old mascot icon: no icon-only crop of the new mark exists
// yet, so HumelyMark intentionally still renders the previous design until one is made.
const LOGO_RATIO = 850 / 337;
const MARK_RATIO = 1.003;

type Variant = 'color' | 'white';

/** The Humely lockup (mark + wordmark). `height` is the height of the whole lockup, descender included. */
export function HumelyLogo({ height = 32, variant = 'color', className, priority = false }: { height?: number; variant?: Variant; className?: string; priority?: boolean }) {
  return <Image src={variant === 'white' ? '/brand/humely-logo-shield-white.png' : '/brand/humely-logo-shield.png'} alt="Humely" width={Math.round(height * LOGO_RATIO)} height={height} unoptimized priority={priority} className={className} />;
}

/** The mark alone: the Humely mascot's head and chest. For places too small or too square for the full lockup. */
export function HumelyMark({ height = 28, variant = 'color', className, decorative = false }: { height?: number; variant?: Variant; className?: string; decorative?: boolean }) {
  return <Image src={variant === 'white' ? '/brand/humely-mark-white.svg' : '/brand/humely-mark.svg'} alt={decorative ? '' : 'Humely'} aria-hidden={decorative || undefined} width={Math.round(height * MARK_RATIO)} height={height} unoptimized className={className} />;
}
