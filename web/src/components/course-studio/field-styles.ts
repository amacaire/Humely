// Shared with the /formations/create form's own field styling, kept as constants here so every studio form (slide, question,
// pedagogical block, settings) looks like one coherent product instead of drifting apart.
export const fieldClass = 'w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-500/20';
export const labelClass = 'block text-xs font-semibold text-slate-700 dark:text-slate-300';
export const hintClass = 'mt-1 text-[11px] leading-4 text-slate-400 dark:text-slate-500';
export const errorClass = 'mt-1 text-[11px] leading-4 text-rose-600 dark:text-rose-400';

// Roomier variants used by the question editor, where the fields are the content being authored (not a settings form): a stronger
// border so a field reads as a field, 15px text, and hints at 13px with enough contrast to be read rather than skipped.
export const fieldLgClass = 'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-[15px] leading-6 text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 focus:ring-4 focus:ring-violet-100 dark:focus:ring-violet-500/20 disabled:bg-slate-50 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-400';
export const labelLgClass = 'block text-sm font-semibold text-slate-800 dark:text-slate-200';
export const hintLgClass = 'mt-1.5 text-[13px] leading-5 text-slate-500 dark:text-slate-400';
