// One look for the tools of the top bar (theme, notifications, quick start, search on a phone): a 40 px square with a soft radius, no border at rest, a faintly
// tinted background on hover and while its panel is open, and the same focus ring as the sidebar. The icons are 18 px with a 1.75 stroke, like the sidebar's.
export const TOOL_BUTTON = 'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 outline-none transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 aria-expanded:bg-slate-100 aria-expanded:text-slate-900 motion-reduce:transition-none dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:aria-expanded:bg-slate-800 dark:aria-expanded:text-slate-100';
export const TOOL_ICON = { size: 18, strokeWidth: 1.75 } as const;
/** A popover hung from the bar (results, notifications, account): same radius, border and shadow, so they read as one family. */
export const POPOVER = 'rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40';
