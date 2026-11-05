"use client";

const STYLE: Record<string, { label: string; cls: string }> = {
  VERY_WEAK: { label: 'Très faible', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  WEAK: { label: 'Faible', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  FAIR: { label: 'Moyenne', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  STRONG: { label: 'Forte', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  VERY_STRONG: { label: 'Très forte', cls: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
};
export const STRENGTH_RANK: Record<string, number> = { VERY_WEAK: 0, WEAK: 1, FAIR: 2, STRONG: 3, VERY_STRONG: 4 };

/** Level of the value typed on the simulated page. Always written in words (never colour alone). The value itself is never known. */
export function PasswordStrengthBadge({ level, prefix, hideWhenMissing }: { level?: string | null; /** e.g. "Mot de passe" → "Mot de passe : Faible" (used next to a person's name). */ prefix?: string; hideWhenMissing?: boolean }) {
  if ((!level || !STYLE[level]) && hideWhenMissing) return null;
  if (!level || !STYLE[level]) return <span className="text-slate-300" aria-label="Non mesuré">—</span>;
  const s = STYLE[level];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${s.cls}`}>{prefix ? `${prefix} : ` : ''}{s.label}</span>;
}
