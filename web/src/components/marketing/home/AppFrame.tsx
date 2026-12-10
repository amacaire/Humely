import Image from 'next/image';
import { getAsset, type AssetKey } from '../../../lib/marketing-assets';

/**
 * A real capture of the application in the homepage's window frame. The frame is drawn in CSS (a thin title bar
 * with the page name), never the interface itself: the content is always the untouched capture from the registry.
 * Renders nothing when the file is absent, so a section never shows an empty frame.
 *
 * `fade` softens the bottom edge of a capture cut short on purpose (the screen continues below).
 */
export function AppFrame({
  asset, title, sizes, priority = false, fade = false, caption = true, tone = 'light', className = '', imgClassName = '', motion, children,
}: {
  asset: AssetKey;
  /** The page name shown in the title bar. Omit for a borderless crop. */
  title?: string;
  sizes: string;
  priority?: boolean;
  fade?: boolean;
  caption?: boolean;
  /** `dark` adapts the outline and caption to an ink background. */
  tone?: 'light' | 'dark';
  className?: string;
  imgClassName?: string;
  /** Value of the data-media attribute read by HomeMotion (`reveal`, `rise`…). */
  motion?: string;
  /** Absolutely positioned overlays (annotation pins), placed in percentages of the image itself. */
  children?: React.ReactNode;
}) {
  const a = getAsset(asset);
  if (!a) return null;
  const dark = tone === 'dark';

  return (
    <figure className={`m-0 min-w-0 ${className}`}>
      <div
        data-media={motion}
        className={`hm-frame relative overflow-hidden rounded-[14px] bg-white ${dark ? 'ring-1 ring-white/15 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.65)]' : 'ring-1 ring-ink/10 shadow-[0_30px_60px_-30px_rgba(30,27,75,0.35)]'}`}
      >
        {title && (
          <div className="flex h-8 items-center gap-2 border-b border-slate-200/80 bg-[#f6f5fb] px-3.5" aria-hidden>
            <span className="h-2 w-2 rounded-full bg-signal/70" />
            <span className="truncate font-mono text-[11px] tracking-wide text-slate-500">{title}</span>
          </div>
        )}
        <div className="relative">
          <Image
            src={a.src}
            width={a.width}
            height={a.height}
            alt={a.alt}
            sizes={sizes}
            preload={priority}
            className={`hm-media block h-auto w-full ${imgClassName}`}
          />
          {children}
          {fade && <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white to-white/0" />}
        </div>
      </div>
      {caption && <figcaption className={`mt-3 text-xs leading-5 ${dark ? 'text-mist/80' : 'text-slate-500'}`}>{a.caption}</figcaption>}
    </figure>
  );
}
