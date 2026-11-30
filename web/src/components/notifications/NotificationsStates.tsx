'use client';

import { AlertCircle, BellOff, CheckCheck, SearchX } from 'lucide-react';
import { useT } from '../../lib/i18n';
import type { ListFilter, StatusCounts } from '../../lib/notifications';

const button = 'min-h-10 rounded-lg px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400';

export function NotificationsSkeleton() {
  const t = useT();
  return (
    <div role="status" className="divide-y divide-slate-100 dark:divide-slate-800">
      <span className="sr-only">{t('Chargement des notifications…')}</span>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} aria-hidden className="flex gap-3 px-5 py-4">
          <span className="h-8 w-8 shrink-0 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
          <span className="flex-1 space-y-2.5 pt-0.5">
            <span className="block h-3 w-28 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
            <span className="block h-3.5 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function NotificationsError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="px-6 py-16 text-center">
      <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"><AlertCircle size={22} /></span>
      <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">{t('Impossible de charger les notifications.')}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Vos notifications sont conservées. Vérifiez votre connexion puis réessayez.')}</p>
      <button type="button" onClick={onRetry} className={`${button} mt-5 bg-slate-950 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500`}>{t('Réessayer')}</button>
    </div>
  );
}

type EmptyProps = {
  status: ListFilter;
  /** A type or a search is applied. */
  filtered: boolean;
  totals: StatusCounts | undefined;
  onReset: () => void;
  onShow: (status: ListFilter) => void;
};

/** Nothing to list, said for the reason it is: nothing at all, everything read, nothing handled, or nothing for these filters. */
export function NotificationsEmpty({ status, filtered, totals, onReset, onShow }: EmptyProps) {
  const t = useT();
  let icon = <BellOff size={22} />;
  let title: string;
  let text: string;
  let action: { label: string; run: () => void } | null = null;

  if (filtered) {
    icon = <SearchX size={22} />;
    title = t('Aucun résultat');
    text = t('Aucune notification ne correspond à votre recherche dans cette vue.');
    action = { label: t('Réinitialiser les filtres'), run: onReset };
  } else if (status === 'unread') {
    icon = <CheckCheck size={22} />;
    title = t('Tout est à jour');
    text = t('Vous n’avez aucune notification non lue.');
  } else if (status === 'archived') {
    title = t('Aucune notification traitée');
    text = t('Une notification traitée est conservée un mois, puis supprimée.');
  } else if ((totals?.archived ?? 0) > 0) {
    title = t('Votre boîte est vide');
    text = t('Vos notifications traitées sont dans l’onglet Traitées.');
    action = { label: t('Voir les notifications traitées'), run: () => onShow('archived') };
  } else {
    title = t('Aucune notification pour le moment');
    text = t('Les échecs, les décisions à prendre et les rapports prêts apparaîtront ici.');
  }

  return (
    <div className="px-6 py-16 text-center">
      <span aria-hidden className={`mx-auto flex h-11 w-11 items-center justify-center rounded-xl ${status === 'unread' && !filtered ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{icon}</span>
      <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-400">{text}</p>
      {action && <button type="button" onClick={action.run} className={`${button} mt-5 border border-slate-200 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800`}>{action.label}</button>}
    </div>
  );
}
