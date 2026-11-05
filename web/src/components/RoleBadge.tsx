const STYLES: Record<string, string> = {
  OWNER: 'bg-violet-100 text-violet-700',
  ADMIN: 'bg-blue-100 text-blue-700',
  ANALYST: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
};

export const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Propriétaire',
  ADMIN: 'Administrateur',
  ANALYST: 'Analyste',
};

export function RoleBadge({ role, className = '' }: { role: string; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${STYLES[role] ?? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'} ${className}`}>
      {ROLE_LABELS[role] ?? role}
    </span>
  );
}
