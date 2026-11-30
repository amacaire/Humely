import { ProviderLogo } from '../provider-logos';

/** The provider's official mark on a quiet square, so Microsoft and Google read as two different products at a glance. */
export function ProviderMark({ provider, size = 36 }: { provider: 'microsoft' | 'google'; size?: number }) {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200 dark:ring-slate-700" style={{ width: size, height: size }}>
      <ProviderLogo provider={provider} size={Math.round(size * 0.55)} />
    </span>
  );
}
