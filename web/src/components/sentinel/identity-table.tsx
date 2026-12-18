"use client";

import { ChevronRight, Link2, Server } from 'lucide-react';
import Link from 'next/link';
import { ASSIGNMENT_LABEL, CORRELATION_META, KIND_LABEL, MFA_META, SEVERITY_META, type IdentityRow } from '../../lib/sentinel';
import { accountIdentifiers, accountName, accountState, activity, findingsHref, privilegeSummary, SOURCE_LABEL, type SourceState } from '../../lib/sentinel-identities';
import { MicrosoftLogo } from '../integrations/provider-logos';
import { Chip } from './ui';

export const SourceIcon = ({ source, size = 14 }: { source: string; size?: number }) => (source === 'ENTRA' ? <MicrosoftLogo size={size} /> : <Server size={size} aria-hidden className="text-slate-500 dark:text-slate-400" />);

/** A correlation names what it links to: a cloud account to a local one, or the reverse. The two rows stay two rows. */
function Correlation({ row }: { row: IdentityRow }) {
  if (!row.correlation) return null;
  const meta = CORRELATION_META[row.correlation];
  const other = row.source === 'ENTRA' ? 'un compte local' : 'un compte Microsoft 365';
  return <span title={`${meta.help} Les deux comptes restent deux lignes.`} className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400"><Link2 size={11} aria-hidden />Rapproché d’{other} · {meta.label.toLowerCase()}</span>;
}

/** Kind, state and service account: said only when they differ from the ordinary active user, so the exceptions stand out. */
function Tags({ row }: { row: IdentityRow }) {
  const state = accountState(row);
  const tags: Array<{ label: string; className: string; title?: string }> = [];
  if (state.label !== 'Actif') tags.push({ label: state.label, className: state.tone === 'warning' ? 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30' : 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', title: state.label === 'Désactivé' ? 'Désactivé dans l’annuaire (ou expiré pour Active Directory) : le compte ne peut pas se connecter.' : undefined });
  if (row.kind !== 'USER') tags.push({ label: KIND_LABEL[row.kind] ?? row.kind, className: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30' });
  if (row.serviceAccount === 'SUSPECTED') tags.push({ label: 'Compte de service suspecté', className: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', title: 'Un SPN est présent : probablement un compte de service, à confirmer.' });
  if (tags.length === 0) return null;
  return <span className="mt-1 flex flex-wrap gap-1">{tags.map((t) => <span key={t.label} title={t.title} className={`rounded-full px-1.5 py-px text-[10.5px] font-semibold ring-1 ring-inset ${t.className}`}>{t.label}</span>)}</span>;
}

/** MFA as collected. Active Directory never says: shown as a plain note, not a badge repeated on every local account. */
function Mfa({ row }: { row: IdentityRow }) {
  const meta = MFA_META[row.mfaStatus];
  if (row.mfaStatus === 'NOT_VERIFIABLE') return <span title={meta.help} className="text-xs text-slate-500 dark:text-slate-400">Non vérifiable</span>;
  return <Chip meta={meta} title={meta.help} />;
}

function Privileges({ row, compact = false }: { row: IdentityRow; compact?: boolean }) {
  const p = privilegeSummary(row);
  if (row.privileges.length === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">Aucun privilège suivi</span>;
  return (
    <span className="block space-y-0.5">
      {p.shown.map((x) => (
        <span key={`${x.name}-${x.assignment}`} className="block text-xs leading-5">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{x.name}</span>
          {x.tier === 0 && <span title="Niveau 0 : contrôle de tout l’annuaire (rôle ou groupe classé ainsi par Sentinel)." className="ml-1.5 whitespace-nowrap rounded bg-violet-50 px-1 py-px text-[10px] font-bold text-violet-700 ring-1 ring-inset ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30">Niveau 0</span>}
          {!compact && <span className="block text-[11px] text-slate-500 dark:text-slate-400">{ASSIGNMENT_LABEL[x.assignment] ?? x.assignment}{x.via.length ? ` · via ${x.via.join(' → ')}` : ''}</span>}
        </span>
      ))}
      {p.more > 0 && <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">+ {p.more} autre{p.more > 1 ? 's' : ''}</span>}
    </span>
  );
}

/** Open findings of the account: a link to exactly those, with the most severe one's level. "Aucun" when the count is a real zero. */
function Findings({ row }: { row: IdentityRow }) {
  if (row.openFindings === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">Aucun</span>;
  const top = row.openFindingsTop ? SEVERITY_META[row.openFindingsTop] : null;
  return (
    <Link href={findingsHref(row)} onClick={(e) => e.stopPropagation()} className="-mx-1.5 -my-1 inline-flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm font-semibold tabular-nums text-slate-900 hover:bg-violet-50 hover:text-violet-800 dark:text-slate-100 dark:hover:bg-violet-500/10" title={`Voir les ${row.openFindings} constat${row.openFindings > 1 ? 's' : ''} ouvert${row.openFindings > 1 ? 's' : ''} de ce compte`}>
      {row.openFindings}
      {top && <span className={`rounded-full px-1.5 py-px text-[10.5px] font-semibold ring-1 ring-inset ${top.chip}`}>{top.label}</span>}
    </Link>
  );
}

function Activity({ row }: { row: IdentityRow }) {
  const a = activity(row);
  return <span title={a.title} className={`text-xs ${a.known ? 'text-slate-700 dark:text-slate-300' : 'italic text-slate-500 dark:text-slate-400'}`}>{a.text}</span>;
}

function Identity({ row, href }: { row: IdentityRow; href: string }) {
  const ids = accountIdentifiers(row);
  return (
    <>
      <Link href={href} className="block truncate font-semibold text-slate-900 outline-none hover:text-violet-800 focus-visible:underline dark:text-slate-100 dark:hover:text-violet-200">{accountName(row)}</Link>
      {ids.length > 0 ? ids.map((id) => <span key={id} title={id} className="block truncate font-mono text-[11.5px] text-slate-500 dark:text-slate-400">{id}</span>) : <span className="block text-[11.5px] text-slate-400">Aucun identifiant de connexion</span>}
    </>
  );
}

/** Desktop: one account per row, read as who, where from, MFA, privileges, last activity, open findings. */
export function IdentityTable({ rows, hrefOf, onOpen }: { rows: IdentityRow[]; hrefOf: (row: IdentityRow) => string; onOpen: (row: IdentityRow) => void }) {
  return (
    <table className="hidden w-full table-fixed text-left text-sm md:table">
      <caption className="sr-only">Comptes collectés, un compte par ligne, triés par nom</caption>
      <thead>
        <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold">Compte</th>
          <th scope="col" className="hidden w-44 px-3 py-2.5 font-semibold xl:table-cell">Source</th>
          <th scope="col" className="w-44 px-3 py-2.5 font-semibold">MFA</th>
          <th scope="col" className="hidden w-52 px-3 py-2.5 font-semibold min-[1400px]:table-cell">Privilèges</th>
          <th scope="col" className="w-36 px-3 py-2.5 font-semibold">Dernière activité</th>
          <th scope="col" className="w-28 px-3 py-2.5 font-semibold"><abbr title="Constats ouverts" className="no-underline">Constats</abbr></th>
          <th scope="col" className="w-8 pr-3"><span className="sr-only">Ouvrir</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((row) => (
          <tr key={row.id} onClick={() => onOpen(row)} className={`group cursor-pointer align-top hover:bg-slate-50 dark:hover:bg-slate-800/40 ${row.enabled === false || row.missingSince ? 'text-slate-500' : ''}`}>
            <td className="min-w-0 py-3 pl-5 pr-3">
              <Identity row={row} href={hrefOf(row)} /><Tags row={row} />
              <span className="mt-1.5 block xl:hidden"><span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400"><SourceIcon source={row.source} size={12} /><span className="truncate">{SOURCE_LABEL[row.source]}{row.environment ? ` · ${row.environment}` : ''}</span></span><Correlation row={row} /></span>
              {row.privileges.length > 0 && <span className="mt-1.5 block min-[1400px]:hidden"><Privileges row={row} compact /></span>}
            </td>
            <td className="hidden min-w-0 px-3 py-3 xl:table-cell">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-slate-800 dark:text-slate-200"><SourceIcon source={row.source} />{SOURCE_LABEL[row.source]}</span>
              {row.environment && <span title={row.environment} className="block truncate text-xs text-slate-500 dark:text-slate-400">{row.environment}</span>}
              <Correlation row={row} />
            </td>
            <td className="px-3 py-3"><Mfa row={row} /></td>
            <td className="hidden min-w-0 px-3 py-3 min-[1400px]:table-cell"><Privileges row={row} /></td>
            <td className="px-3 py-3"><Activity row={row} /></td>
            <td className="px-3 py-3"><Findings row={row} /></td>
            <td className="py-3 pr-3 text-slate-300 group-hover:text-violet-600 dark:text-slate-600"><ChevronRight size={16} aria-hidden /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Mobile: the same fields, stacked; the identifier is never dropped. */
export function IdentityCards({ rows, hrefOf }: { rows: IdentityRow[]; hrefOf: (row: IdentityRow) => string }) {
  return (
    <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
      {rows.map((row) => (
        <li key={row.id} className="px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><Identity row={row} href={hrefOf(row)} /></div>
            <Findings row={row} />
          </div>
          <Tags row={row} />
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400"><SourceIcon source={row.source} size={12} />{SOURCE_LABEL[row.source]}{row.environment ? ` · ${row.environment}` : ''}</p>
          <Correlation row={row} />
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
            <div><dt className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">MFA</dt><dd className="mt-0.5"><Mfa row={row} /></dd></div>
            <div><dt className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">Dernière activité</dt><dd className="mt-0.5"><Activity row={row} /></dd></div>
            {row.privileges.length > 0 && <div className="col-span-2"><dt className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">Privilèges</dt><dd className="mt-0.5"><Privileges row={row} compact /></dd></div>}
          </dl>
        </li>
      ))}
    </ul>
  );
}

/** Where the inventory comes from, and when each directory was last read: the list is as fresh as its sources, no more. */
export function SourceStrip({ states }: { states: SourceState[] }) {
  if (states.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400" aria-label="Sources de l’inventaire" role="group">
      {states.map((s) => (
        <span key={s.id} className="inline-flex min-w-0 items-center gap-1.5">
          <SourceIcon source={s.kind} size={13} />
          <span className="font-semibold text-slate-800 dark:text-slate-200">{s.label}</span>
          <span className={s.tone === 'warning' ? 'text-amber-700 dark:text-amber-300' : ''}>{s.text}</span>
        </span>
      ))}
      <Link href="/sentinel/connections" className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Connexions</Link>
    </div>
  );
}
