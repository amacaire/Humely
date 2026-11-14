import Image from 'next/image';
import { getAsset, type AssetKey } from '../../lib/marketing-assets';

/**
 * A real capture of the application, in the site's card frame, with its mandatory caption (taken from the asset registry,
 * lib/marketing-assets.ts). Renders nothing when the file is absent: the surrounding section never shows an empty
 * frame or a drawn interface. `crop` limits the visible height and aligns the image to its top, so a long screen can
 * be shown cut at the bottom, the way a product page shows "there is more".
 */
export function ProductShot({ asset, sizes, crop, phone = false, plain = false, priority = false, showCaption = true, className = '' }: {
  asset: AssetKey;
  sizes?: string;
  /** Tailwind max-height utility applied to the image frame, e.g. `max-h-[34rem]`. */
  crop?: string;
  phone?: boolean;
  /** Image only (rounded, thin border), for use inside a card that already has its own frame. */
  plain?: boolean;
  priority?: boolean;
  showCaption?: boolean;
  className?: string;
}) {
  const a = getAsset(asset);
  if (!a) return null;

  const frame = phone
    ? 'mx-auto w-56 overflow-hidden rounded-[2rem] border-[9px] border-slate-900 bg-white shadow-xl sm:w-60'
    : plain
      ? 'overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm'
      : 'marketing-card overflow-hidden rounded-3xl border border-indigo-100 bg-white p-2.5 shadow-2xl shadow-indigo-900/10';

  return (
    <figure className={`m-0 min-w-0 ${className}`}>
      <div className={`${frame} ${crop ?? ''}`}>
        <Image
          src={a.src}
          width={a.width}
          height={a.height}
          alt={a.alt}
          sizes={sizes ?? '(min-width: 1024px) 560px, 100vw'}
          preload={priority}
          className={`block h-auto w-full ${!phone && !plain ? 'rounded-2xl' : ''}`}
        />
      </div>
      {showCaption && <figcaption className="mt-3 px-2 text-center text-xs leading-5 text-slate-600">{a.caption}</figcaption>}
    </figure>
  );
}
