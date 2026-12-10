import Image from 'next/image';
import { getAsset, type AssetKey } from '../../../lib/marketing-assets';

/**
 * A real capture fitted inside a fixed-height stage without distortion: its width is the smaller of the stage width
 * and what its aspect ratio allows at `maxH`. Used by the sticky process stage, where captures of different shapes
 * take turns in the same frame.
 */
export function StageShot({ asset, label, maxH = '62vh', sizes = '(min-width: 1024px) 760px, 100vw', dot = 'bg-rose-500/70' }: { asset: AssetKey; label: string; maxH?: string; sizes?: string; dot?: string }) {
  const a = getAsset(asset);
  if (!a) return null;
  const ratio = a.width / a.height;
  return (
    <figure className="m-0" style={{ width: `min(100%, calc(${maxH} * ${ratio.toFixed(3)}))` }}>
      <div className="overflow-hidden rounded-[14px] bg-white ring-1 ring-ink/10 shadow-[0_40px_80px_-40px_rgba(16,14,43,0.45)]">
        <div aria-hidden className="flex h-8 items-center gap-2 border-b border-slate-200/80 bg-[#f6f5fb] px-3.5">
          <span className={`h-2 w-2 rounded-full ${dot}`} />
          <span className="truncate font-mono text-[11px] tracking-wide text-slate-500">{label}</span>
        </div>
        <Image src={a.src} width={a.width} height={a.height} alt={a.alt} sizes={sizes} className="block h-auto w-full" />
      </div>
    </figure>
  );
}
