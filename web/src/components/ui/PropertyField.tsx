// A labelled field in the compact, uppercase-caption style of the settings forms (moved here from the old template editor's
// properties panel, which the Creator Studio replaced; the Studio has its own controls in components/studio/controls.tsx).
export function PropertyField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</label>
      {children}
    </div>
  );
}

export const inputCls = 'h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 text-sm outline-none focus:border-violet-400';
