import type { Connection } from '../../lib/sentinel';
import { ago } from '../../lib/sentinel-agents';
import { connectionsSummary } from '../../lib/sentinel-connections';
import { surface } from '../training-report/report-parts';

// The colour of each cover, lighter for a second directory of the same kind.
const SHADES: Record<Connection['kind'], string[]> = { ENTRA: ['bg-blue-600', 'bg-blue-400', 'bg-blue-300'], AD: ['bg-violet-600', 'bg-violet-400', 'bg-violet-300'] };
const label = 'text-[13px] font-medium text-slate-600 dark:text-slate-400';
const figure = 'mt-1 font-semibold tabular-nums tracking-tight text-slate-950 dark:text-slate-50';
const caption = 'mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400';

/** Several directories read together, in three figures like the training report: how many accounts, how old the oldest data is, and which directory waits for someone. */
export function ConnectionsOverview({ connections, requiredPermissions, now }: { connections: Connection[]; requiredPermissions: number; now: number }) {
  const { parts, accounts, oldest, attention } = connectionsSummary(connections, now, requiredPermissions);
  const seen: Record<Connection['kind'], number> = { ENTRA: 0, AD: 0 };
  const shown = parts.map((p) => { const shades = SHADES[p.kind]; const color = shades[Math.min(seen[p.kind], shades.length - 1)]; seen[p.kind] += 1; return { ...p, color }; });
  const counted = shown.filter((p) => p.count !== null);
  const age = oldest ? ago(oldest.at, now).replace(/^il y a /, '') : null;
  const stale = connections.some((c) => c.stale);
  const never = connections.filter((c) => !c.lastSuccessAt).length;
  return (
    <section aria-label="Vue d’ensemble" className={`${surface} grid divide-y divide-slate-200 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0 dark:divide-slate-800`}>
      <div className="min-w-0 p-5 sm:p-6">
        <p className={label}>Comptes lus</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span className={`${figure} mt-0 text-4xl`}>{counted.length > 0 ? accounts.toLocaleString('fr-FR') : '—'}</span>
          <span className="text-sm text-slate-600 dark:text-slate-400">dans {counted.length} annuaire{counted.length > 1 ? 's' : ''}{counted.length < parts.length ? ` sur ${parts.length}` : ''}</span>
        </p>
        <div aria-hidden className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">{counted.map((p) => <span key={p.id} className={`h-full ${p.color}`} style={{ width: `${(100 * (p.count ?? 0)) / Math.max(accounts, 1)}%` }} />)}</div>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
          {shown.map((p) => <li key={p.id} className="flex min-w-0 items-center gap-2"><span aria-hidden className={`size-2.5 shrink-0 rounded-full ${p.count === null ? 'bg-slate-300 dark:bg-slate-600' : p.color}`} /><span className="max-w-52 truncate" title={p.label}>{p.label}</span><strong className="font-semibold tabular-nums text-slate-950 dark:text-slate-50">{p.count === null ? 'non dénombrés' : p.count.toLocaleString('fr-FR')}</strong></li>)}
        </ul>
        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">Une personne présente dans deux annuaires compte deux fois.</p>
      </div>
      <div className="min-w-0 p-5 sm:p-6">
        <p className={label}>Données les plus anciennes</p>
        <p className={`${figure} ${age && age.length > 8 ? 'text-xl leading-10' : 'text-4xl'} ${stale ? '!text-amber-700 dark:!text-amber-400' : ''}`}>{age ?? '—'}</p>
        <p className={`${caption} [overflow-wrap:anywhere]`}>{[oldest?.label, never > 0 ? `${never} annuaire${never > 1 ? 's n’ont' : ' n’a'} encore rien envoyé` : stale ? 'les contrôles n’y concluent plus' : null].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="min-w-0 p-5 sm:p-6">
        <p className={label}>Annuaires à traiter</p>
        <p className={`${figure} text-4xl ${attention.length > 0 ? '!text-amber-700 dark:!text-amber-400' : ''}`}>{attention.length}</p>
        {attention.length === 0 ? <p className={caption}>Aucun n’attend d’action de votre part.</p> : (
          <ul className="mt-2 space-y-2 text-[13px] leading-5">{attention.slice(0, 3).map((a) => <li key={a.id}><a href={`#annuaire-${a.id}`} title={a.label} className="block truncate rounded-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">{a.label}</a><span className="block text-xs leading-4 text-slate-600 dark:text-slate-400">{a.status}</span></li>)}{attention.length > 3 && <li className="text-slate-600 dark:text-slate-400">et {attention.length - 3} de plus</li>}</ul>
        )}
      </div>
    </section>
  );
}
