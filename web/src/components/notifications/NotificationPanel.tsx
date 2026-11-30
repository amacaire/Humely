'use client';

import Link from 'next/link';
import type { RefObject } from 'react';
import { AlertCircle, ArrowRight, BellOff, CheckCheck, Settings, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { DAY_GROUP_LABEL, groupByDay, unreadSummary, type Notification, type NotificationPanel as PanelData, type UnreadCount } from '../../lib/notifications';
import { NotificationRow } from './NotificationRow';
import { useNow } from './use-now';
import { OtherOrganizations } from './OtherOrganizations';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400';
const iconButton = `flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${focusRing}`;

function SectionHead({ id, label, shown, total }: { id: string; label: string; shown: number; total: number }) {
  const t = useT();
  return (
    <h3 id={id} className="sticky top-0 z-10 flex items-baseline justify-between border-y border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 first:border-t-0 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200">
      {label}
      <span className="font-medium tabular-nums text-slate-500 dark:text-slate-400">{shown < total ? t('{shown} sur {total}', { shown, total }) : total}</span>
    </h3>
  );
}

function Skeleton() {
  const t = useT();
  return (
    <div role="status" className="divide-y divide-slate-100 dark:divide-slate-800">
      <span className="sr-only">{t('Chargement des notifications…')}</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} aria-hidden className="flex gap-3 px-5 py-3.5">
          <span className="h-8 w-8 shrink-0 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
          <span className="flex-1 space-y-2 pt-0.5">
            <span className="block h-3 w-1/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
            <span className="block h-3.5 w-5/6 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
            <span className="block h-3 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
          </span>
        </div>
      ))}
    </div>
  );
}

type Props = {
  panelRef: RefObject<HTMLDivElement | null>;
  id: string;
  unread: UnreadCount | undefined;
  data: PanelData | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onClose: () => void;
  onOpenNotification: (notification: Notification) => void;
  onToggleRead: (notification: Notification) => void;
  onArchiveOrRestore: (notification: Notification) => void;
  onMarkAllRead: () => void;
  onOpenOrganization: (organizationId: string) => void;
  switchingId: string | null;
  logos: Record<string, string | null | undefined>;
  /** A phone: the panel is the whole screen, above the page (it is carried out of the top bar by the bell). */
  phone: boolean;
};

/** The content of the bell's panel: what needs handling, the latest information, what waits in the other organisations, and the way to the full list. */
export function NotificationPanelView({ panelRef, id, unread, data, isLoading, isError, onRetry, onClose, onOpenNotification, onToggleRead, onArchiveOrRestore, onMarkAllRead, onOpenOrganization, switchingId, logos, phone }: Props) {
  const t = useT();
  const now = useNow(true);
  const count = unread?.count ?? 0;
  const critical = unread?.critical ?? 0;
  const others = unread?.others ?? [];
  const empty = data && data.todo.length === 0 && data.recent.length === 0;
  const rowProps = { onOpen: onOpenNotification, onToggleRead, onArchiveOrRestore, now, compact: true };
  const days = data ? groupByDay(data.recent, now) : [];
  const total = data ? data.todoTotal + data.recentTotal : 0;

  return (
    <div
      ref={panelRef}
      id={id}
      role="dialog"
      aria-label={t('Notifications')}
      tabIndex={-1}
      // From a tablet up, a popover hung from the bell. On a phone, the whole screen, above the page and its floating buttons.
      className={`lx-panel-in flex flex-col overflow-hidden bg-white outline-none dark:bg-slate-900 ${phone ? 'fixed inset-0 z-[60] h-dvh' : 'absolute right-0 top-[calc(100%+10px)] z-40 max-h-[min(660px,calc(100dvh-104px))] w-[420px] rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:shadow-black/40'}`}
    >
      <header className="shrink-0 border-b border-slate-100 px-4 pb-2.5 pt-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight text-slate-950 dark:text-white">{t('Notifications')}</h2>
          <div className="-mr-2 flex items-center">
            <Link href="/settings/account/notifications" onClick={onClose} aria-label={t('Préférences de notification')} title={t('Préférences de notification')} className={iconButton}><Settings size={16} aria-hidden /></Link>
            <button type="button" onClick={onClose} aria-label={t('Fermer les notifications')} title={t('Fermer')} className={`${iconButton} ${phone ? '' : 'hidden'}`}><X size={18} aria-hidden /></button>
          </div>
        </div>
        {unread && (
          <div className="flex min-h-8 items-center justify-between gap-3">
            <p className={`flex min-w-0 items-center gap-1.5 text-[13px] ${count > 0 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
              {count > 0 ? <span aria-hidden className="h-2 w-2 rounded-full bg-violet-600 dark:bg-violet-400" /> : <CheckCheck size={14} aria-hidden className="text-emerald-600 dark:text-emerald-400" />}
              {unreadSummary(count, critical)}
            </p>
            {count > 0 && (
              <button type="button" onClick={onMarkAllRead} className={`-mr-2 inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 [@media(hover:none)]:min-h-10 ${focusRing}`}>
                <CheckCheck size={14} aria-hidden />{t('Tout marquer comme lu')}
              </button>
            )}
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {isLoading && !data && <Skeleton />}
        {isError && !data && (
          <div role="alert" className="px-6 py-10 text-center">
            <span aria-hidden className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"><AlertCircle size={20} /></span>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Impossible de charger les notifications.')}</p>
            <p className="mt-1 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{t('Vos notifications sont conservées. Vérifiez votre connexion puis réessayez.')}</p>
            <button type="button" onClick={onRetry} className={`mt-3 min-h-10 rounded-lg bg-slate-950 px-4 text-[13px] font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 ${focusRing}`}>{t('Réessayer')}</button>
          </div>
        )}
        {empty && (
          <div className="px-6 py-10 text-center">
            <span aria-hidden className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"><BellOff size={19} /></span>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Aucune notification')}</p>
            <p className="mx-auto mt-1 max-w-[280px] text-[13px] leading-5 text-slate-500 dark:text-slate-400">{t('Les échecs, les décisions à prendre et les rapports prêts apparaîtront ici.')}</p>
          </div>
        )}

        {data && data.todo.length > 0 && (
          <section aria-labelledby={`${id}-todo`}>
            <SectionHead id={`${id}-todo`} label={t('À traiter')} shown={data.todo.length} total={data.todoTotal} />
            <ul>{data.todo.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>
          </section>
        )}

        {data && data.recent.length > 0 && (
          <section aria-labelledby={`${id}-recent`}>
            <SectionHead id={`${id}-recent`} label={t('Dernières informations')} shown={data.recent.length} total={data.recentTotal} />
            {days.length > 1 ? (
              days.map((group) => (
                <div key={group.key} role="group" aria-label={t(DAY_GROUP_LABEL[group.key])}>
                  <p className="px-5 pb-1 pt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">{t(DAY_GROUP_LABEL[group.key])}</p>
                  <ul>{group.items.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>
                </div>
              ))
            ) : (
              <ul>{data.recent.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>
            )}
          </section>
        )}
      </div>

      <OtherOrganizations others={others} logos={logos} switchingId={switchingId} onOpenOrganization={onOpenOrganization} />

      <footer className="shrink-0 border-t border-slate-100 bg-slate-50/70 pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900">
        <Link href="/notifications" onClick={onClose} className={`flex min-h-12 items-center justify-between gap-2 px-4 text-[13px] font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${focusRing} focus-visible:ring-inset`}>
          <span>{t('Voir toutes les notifications')}{total > 0 && <span className="ml-1.5 font-medium tabular-nums text-slate-500 dark:text-slate-400">· {total}</span>}</span>
          <ArrowRight size={15} aria-hidden />
        </Link>
      </footer>
    </div>
  );
}
