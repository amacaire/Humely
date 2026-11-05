import { Eye, EyeOff } from 'lucide-react';

/**
 * What managers see, told to every employee in the same words (api: gamification settings `managerNames`, off by default).
 * ON: staff who may see employees see the rankings with names (people who take part) and each person's level, points and
 * badges. OFF: they see the rankings exactly as employees do, and no per-person figure.
 */
export function managerVisibilityText(managerNames: boolean): string {
  return managerNames
    ? 'Votre organisation a choisi d’afficher les noms à ses responsables : les personnes qui pilotent la sensibilisation voient le classement avec le nom des participants, ainsi que le niveau, les points et les badges de chaque collaborateur.'
    : 'Les responsables de votre organisation voient le classement exactement comme vous, sans nom supplémentaire, et ne voient ni vos points ni vos badges.';
}

/** `alwaysLight`: for a page drawn in light colours whatever the system theme ("Mon espace"), where the dark text colours would vanish. */
export function ManagerVisibilityNote({ managerNames, className = '', alwaysLight = false }: { managerNames: boolean; className?: string; alwaysLight?: boolean }) {
  const Icon = managerNames ? Eye : EyeOff;
  if (alwaysLight) {
    return (
      <p className={`flex items-start gap-2 text-xs leading-5 ${managerNames ? 'text-amber-900' : 'text-slate-600'} ${className}`}>
        <Icon size={14} aria-hidden className="mt-0.5 shrink-0" />
        <span>{managerVisibilityText(managerNames)}</span>
      </p>
    );
  }
  return (
    <p className={`flex items-start gap-2 text-xs leading-5 ${managerNames ? 'text-amber-900 dark:text-amber-200' : 'text-slate-600 dark:text-slate-400'} ${className}`}>
      <Icon size={14} aria-hidden className="mt-0.5 shrink-0" />
      <span>{managerVisibilityText(managerNames)}</span>
    </p>
  );
}
