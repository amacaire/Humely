'use client';

import { useId, useState } from 'react';
import { ChevronRight, ChevronUp, Loader2 } from 'lucide-react';
import { OrgAvatar } from '../OrgAvatar';
import { useT } from '../../lib/i18n';
import type { UnreadCount } from '../../lib/notifications';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400';
const MAX_FACES = 3;

type Props = {
  others: UnreadCount['others'];
  logos: Record<string, string | null | undefined>;
  switchingId: string | null;
  onOpenOrganization: (organizationId: string) => void;
};

function Row({ org, logo, switching, locked, onOpen }: { org: UnreadCount['others'][number]; logo: string | null | undefined; switching: boolean; locked: boolean; onOpen: () => void }) {
  const t = useT();
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        disabled={locked}
        aria-label={t('Consulter les notifications de {name} : {count} {count, plural, one {non lue} other {non lues}}', { name: org.name, count: org.count })}
        className={`group flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50 disabled:cursor-wait disabled:opacity-70 dark:hover:bg-slate-800/60 ${focusRing}`}
      >
        <OrgAvatar id={org.organizationId} name={org.name} size="sm" logoUrl={logo} />
        {/* The accessible name is on the button; the name is cut with an ellipsis when it is long, and whole in the tooltip. */}
        <span aria-hidden className="min-w-0 flex-1">
          <span title={org.name} className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{org.name}</span>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300"><span className="h-1.5 w-1.5 rounded-full bg-violet-600 dark:bg-violet-400" />{t('{count} {count, plural, one {non lue} other {non lues}}', { count: org.count })}</span>
        </span>
        {switching
          ? <Loader2 size={15} aria-hidden className="shrink-0 animate-spin text-slate-400 motion-reduce:animate-none" />
          : <ChevronRight size={15} aria-hidden className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-600 motion-reduce:transition-none dark:text-slate-500 dark:group-hover:text-violet-300" />}
      </button>
    </li>
  );
}

/**
 * What waits in the person's other organisations, pinned under the list so that it is seen without scrolling. One organisation: its row, right
 * there. Several: one line that says how many and how much, which opens onto the rows (the list above keeps the room it needs until asked).
 */
export function OtherOrganizations({ others, logos, switchingId, onOpenOrganization }: Props) {
  const t = useT();
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  if (others.length === 0) return null;
  const total = others.reduce((sum, o) => sum + o.count, 0);
  const rows = (
    <ul id={listId} className="max-h-[40dvh] overflow-y-auto overscroll-contain">
      {others.map((o) => <Row key={o.organizationId} org={o} logo={logos[o.organizationId]} switching={switchingId === o.organizationId} locked={switchingId !== null} onOpen={() => onOpenOrganization(o.organizationId)} />)}
    </ul>
  );

  if (others.length === 1) {
    return (
      <section aria-label={t('Dans vos autres organisations')} className="shrink-0 border-t border-slate-100 dark:border-slate-800">
        <h3 className="px-4 pb-0.5 pt-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">{t('Dans vos autres organisations')}</h3>
        {rows}
      </section>
    );
  }

  return (
    <section aria-label={t('Dans vos autres organisations')} className="shrink-0 border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <h3 className="m-0">
        <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} aria-controls={listId} className={`flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 ${focusRing}`}>
          <span aria-hidden className="flex shrink-0 -space-x-1.5">
            {others.slice(0, MAX_FACES).map((o) => <span key={o.organizationId} className="rounded-lg ring-2 ring-white dark:ring-slate-900"><OrgAvatar id={o.organizationId} name={o.name} size="sm" logoUrl={logos[o.organizationId]} /></span>)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">{t('Dans vos autres organisations')}</span>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-violet-600 dark:bg-violet-400" />{t('{orgs} organisations · {count} {count, plural, one {non lue} other {non lues}}', { orgs: others.length, count: total })}</span>
          </span>
          <ChevronUp size={16} aria-hidden className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none dark:text-slate-500 ${expanded ? '' : 'rotate-180'}`} />
        </button>
      </h3>
      {expanded && <div className="border-t border-slate-100 dark:border-slate-800">{rows}</div>}
    </section>
  );
}
