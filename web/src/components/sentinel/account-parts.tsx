"use client";

import { ArrowRight, ChevronRight, Copy, CornerDownRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CONFIDENCE_META, CORRELATION_META, CORRELATION_METHOD, KIND_LABEL, MFA_META, SEVERITY_META, shortDate, dateTime, type Finding, type IdentityDetail } from '../../lib/sentinel';
import { accountAttributes, accountDates, anchorOf, evidenceRefs, findingsOn, openTally, privilegeGroups, refLabel, scopeLabel, splitFindings, TIER_WORDS, type AccountAttribute, type EvidenceRef, type PrivilegeGroup } from '../../lib/sentinel-account';
import { accountName, accountState, activity, findingsHref, SOURCE_LABEL } from '../../lib/sentinel-identities';
import { useToast } from '../../lib/toast-context';
import { SourceIcon } from './identity-table';
import { cardClass, Chip, FindingStateChip, MfaChip, SeverityChip } from './ui';

const sectionTitle = 'text-[15px] font-semibold text-slate-900 dark:text-slate-100';
const muted = 'text-slate-500 dark:text-slate-400';
const mono = 'font-mono text-[12.5px]';

export function TierBadge({ tier }: { tier: number }) {
  const words = TIER_WORDS[tier];
  if (!words) return null;
  return <span title={words.help} className={`whitespace-nowrap rounded px-1.5 py-px text-[10.5px] font-bold ring-1 ring-inset ${tier === 0 ? 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30' : 'bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'}`}>{words.label}</span>;
}

function CopyValue({ value, label }: { value: string; label: string }) {
  const toast = useToast();
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); toast.success(`${label} copié.`); } catch { toast.error('La copie n’a pas abouti : sélectionnez la valeur à la main.'); }
  };
  return <button type="button" onClick={() => void copy()} className="ml-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label={`Copier ${label.toLowerCase()}`}><Copy size={13} aria-hidden /></button>;
}

/** Who this account is, where it was read, and what the directory says of its state. Then a one-line reading of what the sections below hold. */
export function AccountHeader({ account }: { account: IdentityDetail }) {
  const state = accountState(account);
  const tally = openTally(account.findings);
  const groups = privilegeGroups(account.privileges, account.lastSeenAt);
  const tier0 = groups.filter((g) => g.tier === 0).length;
  const last = activity(account);
  const ids: Array<{ label: string; value: string }> = [];
  if (account.accountName && account.source === 'AD') ids.push({ label: 'sAMAccountName', value: account.accountName });
  if (account.principalName) ids.push({ label: account.source === 'AD' ? 'userPrincipalName' : 'UPN', value: account.principalName });
  const stateTone = state.label === 'Actif' ? 'bg-emerald-500' : state.tone === 'warning' ? 'bg-amber-500' : 'bg-slate-400';

  return (
    <header className={`${cardClass} overflow-hidden`}>
      <div className="px-5 pb-4 pt-5 sm:px-6">
        <p className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] ${muted}`}>
          <SourceIcon source={account.source} size={14} /><span className="font-semibold text-slate-700 dark:text-slate-300">{SOURCE_LABEL[account.source]}</span>
          {account.environment && <><span aria-hidden>·</span><span>{account.environment}</span></>}
          <span aria-hidden>·</span><span>{KIND_LABEL[account.kind] ?? account.kind}</span>
        </p>
        <h2 className="mt-1.5 break-words text-[28px] font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-50">{accountName(account)}</h2>
        {ids.length > 0 && (
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            {ids.map((id) => <div key={id.label} className="flex min-w-0 items-baseline gap-1.5"><dt className={`text-[11px] ${muted}`}>{id.label}</dt><dd className={`${mono} min-w-0 break-all text-slate-800 dark:text-slate-200`}>{id.value}</dd></div>)}
          </dl>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span title={state.label === 'Actif' ? 'Activé dans l’annuaire : il peut se connecter. Cela ne dit pas qu’il est utilisé (voir la dernière activité).' : undefined} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            <span aria-hidden className={`size-1.5 rounded-full ${stateTone}`} />{state.label === 'Actif' ? 'Compte actif' : state.label === 'Désactivé' ? 'Compte désactivé' : state.label}
          </span>
          {account.serviceAccount !== 'NONE' && <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 dark:bg-sky-500/15 dark:text-sky-300" title={account.serviceAccount === 'CONFIRMED' ? 'Compte de service géré (gMSA) : certain.' : 'Un SPN est déclaré : probablement un compte de service, sans certitude.'}>{account.serviceAccount === 'CONFIRMED' ? 'Compte de service géré' : 'Compte de service suspecté'}</span>}
          {account.syncedFromOnPrem && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">Synchronisé depuis Active Directory</span>}
        </div>
      </div>
      <dl className="grid grid-cols-2 border-t border-slate-100 lg:grid-cols-4 dark:border-slate-800 [&>div]:border-slate-100 dark:[&>div]:border-slate-800">
        <Summary href="#constats" label="Constats ouverts">
          {tally.length === 0 ? <span className={muted}>Aucun</span> : <span className="flex flex-wrap gap-1">{tally.map((t) => <span key={t.severity} className={`rounded-full px-1.5 py-px text-[11px] font-bold ring-1 ring-inset ${SEVERITY_META[t.severity].chip}`}>{t.count} {SEVERITY_META[t.severity].label.toLowerCase()}</span>)}</span>}
        </Summary>
        <Summary href="#privileges" label="Privilèges observés">
          {groups.length === 0 ? <span className={muted}>Aucun suivi</span> : <span>{groups.length} {account.source === 'AD' ? `groupe${groups.length > 1 ? 's' : ''}` : `rôle${groups.length > 1 ? 's' : ''}`}{tier0 > 0 && <span className="text-violet-700 dark:text-violet-300"> · {tier0} de niveau 0</span>}</span>}
        </Summary>
        <Summary href="#mfa" label="MFA"><span title={MFA_META[account.mfaStatus].help}>{MFA_META[account.mfaStatus].label}</span></Summary>
        <Summary href="#activite" label="Dernière activité"><span title={last.title} className={last.known ? '' : `italic ${muted}`}>{last.text}</span></Summary>
      </dl>
    </header>
  );
}

function Summary({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <div className="border-b border-r px-5 py-3 even:border-r-0 sm:px-6 lg:border-b-0 lg:even:border-r lg:last:border-r-0">
      <dt className={`text-[11px] font-semibold uppercase tracking-wide ${muted}`}><a href={href} className="hover:text-violet-700 hover:underline dark:hover:text-violet-300">{label}</a></dt>
      <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">{children}</dd>
    </div>
  );
}

/** What a finding rests on, as links to that evidence on the page. */
function EvidenceLinks({ refs, attributes }: { refs: EvidenceRef[]; attributes: AccountAttribute[] }) {
  if (refs.length === 0) return null;
  return (
    <p className={`mt-1.5 flex flex-wrap items-center gap-1.5 text-xs ${muted}`}>
      <span>Repose sur</span>
      {refs.map((ref) => (
        <a key={anchorOf(ref)} href={`#${anchorOf(ref)}`} className={`rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-700 hover:bg-violet-50 hover:text-violet-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-violet-500/10 dark:hover:text-violet-200 ${ref.kind === 'attribute' ? mono : 'font-medium'}`}>{refLabel(ref, attributes)}</a>
      ))}
    </p>
  );
}

function FindingRow({ f, attributes, onOpen }: { f: Finding; attributes: AccountAttribute[]; onOpen: (id: string) => void }) {
  return (
    <li id={`constat-${f.id}`} className="scroll-mt-24 py-3.5 first:pt-0 last:pb-0">
      <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:gap-3">
        <span className="shrink-0 pt-0.5 sm:w-[88px]">{f.state === 'OPEN' ? <SeverityChip severity={f.severity} /> : <FindingStateChip state={f.state} />}</span>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpen(f.id)} className="group inline-flex max-w-full items-start gap-1 text-left text-sm font-semibold text-slate-900 hover:text-violet-800 dark:text-slate-100 dark:hover:text-violet-200">
            <span>{f.ruleName}</span><ChevronRight size={15} aria-hidden className="mt-0.5 shrink-0 text-slate-300 group-hover:text-violet-600" />
          </button>
          <p className={`mt-0.5 text-xs ${muted}`}>
            {f.state !== 'OPEN' && <>{SEVERITY_META[f.severity].label} · </>}
            {f.confidence && f.confidence !== 'CONFIRMED' && <span title={CONFIDENCE_META[f.confidence].help}>{CONFIDENCE_META[f.confidence].label} · </span>}
            Détecté le {shortDate(f.firstDetectedAt)}{f.state !== 'RESOLVED' ? ` · revu le ${shortDate(f.lastObservedAt)}` : ''}
            {f.exception?.active && <span className="text-amber-700 dark:text-amber-300"> · exception jusqu’au {shortDate(f.exception.until)}</span>}
            {f.isDuplicate && <span title="Le même risque est visible sur l’autre source de cette identité confirmée : il n’est compté qu’une fois."> · aussi vu sur l’autre annuaire</span>}
          </p>
          <EvidenceLinks refs={evidenceRefs(f)} attributes={attributes} />
        </div>
      </div>
    </li>
  );
}

/** The findings of this account first: what the controls observed, each pointing at the attribute, privilege or date it rests on. */
export function FindingsSection({ account, onOpen }: { account: IdentityDetail; onOpen: (id: string) => void }) {
  const { open, unverifiable, resolved } = splitFindings(account.findings);
  const attributes = accountAttributes(account);
  return (
    <section id="constats" aria-labelledby="titre-constats" className={`${cardClass} scroll-mt-24 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="titre-constats" className={sectionTitle}>Constats ouverts <span className={`font-normal ${muted}`}>· {open.length}</span></h3>
        {open.length > 0 && <Link href={findingsHref(account)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-violet-700 hover:underline dark:text-violet-300">Dans la liste des constats<ArrowRight size={13} aria-hidden /></Link>}
      </div>
      <p className={`mt-0.5 text-xs ${muted}`}>Ce que les contrôles de Sentinel ont observé sur ce compte, à partir des données collectées. Un constat n’est pas une compromission avérée.</p>
      {open.length === 0 ? <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">Aucun constat ouvert, d’après les contrôles exécutés sur les données collectées.</p> : <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{open.map((f) => <FindingRow key={f.id} f={f} attributes={attributes} onOpen={onOpen} />)}</ul>}
      {unverifiable.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h4 className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">Non vérifiables <span className={`font-normal ${muted}`}>· {unverifiable.length}</span></h4>
          <p className={`mt-0.5 text-xs ${muted}`}>Observés auparavant ; les données actuelles ne permettent plus de dire s’ils sont toujours présents.</p>
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">{unverifiable.map((f) => <FindingRow key={f.id} f={f} attributes={attributes} onOpen={onOpen} />)}</ul>
        </div>
      )}
      {resolved.length > 0 && (
        <details className="group mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <summary className="cursor-pointer list-none text-[13px] font-semibold text-slate-700 marker:hidden hover:text-violet-800 dark:text-slate-300 [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1"><ChevronRight size={14} aria-hidden className="transition-transform group-open:rotate-90 motion-reduce:transition-none" />{resolved.length} constat{resolved.length > 1 ? 's' : ''} résolu{resolved.length > 1 ? 's' : ''}</span>
          </summary>
          <ul className="mt-2 space-y-1.5 pl-5">
            {resolved.map((f) => <li key={f.id} className="text-[13px]"><button type="button" onClick={() => onOpen(f.id)} className="text-left font-medium text-slate-800 hover:text-violet-800 hover:underline dark:text-slate-200">{f.ruleName}</button><span className={muted}> · résolu le {shortDate(f.resolvedAt)}</span></li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

const SEVERITY_DOT: Record<string, string> = { CRITICAL: 'bg-rose-600', HIGH: 'bg-orange-500', MEDIUM: 'bg-amber-400', LOW: 'bg-sky-400', INFO: 'bg-slate-400' };

/** Links from evidence back to the findings that rest on it. */
function FindingBacklinks({ findings }: { findings: Finding[] }) {
  if (findings.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
      {findings.map((f) => <a key={f.id} href={`#constat-${f.id}`} title={`Constat de sévérité ${SEVERITY_META[f.severity].label.toLowerCase()}`} className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-violet-800 hover:underline dark:text-slate-400 dark:hover:text-violet-200"><CornerDownRight size={12} aria-hidden className="text-slate-400" /><span aria-hidden className={`size-1.5 rounded-full ${SEVERITY_DOT[f.severity]}`} />{f.ruleName}</a>)}
    </span>
  );
}

function Chain({ steps }: { steps: string[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-1 text-xs" aria-label={`Chemin d’appartenance : ${steps.join(', membre de ')}`}>
      {steps.map((step, i) => (
        <li key={`${step}-${i}`} className="inline-flex items-center gap-1">
          {i > 0 && <ArrowRight size={12} aria-hidden className="text-slate-400" />}
          <span className={i === 0 ? `italic ${muted}` : i === steps.length - 1 ? 'rounded bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-800 dark:bg-violet-500/10 dark:text-violet-200' : 'rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300'}>{step}</span>
        </li>
      ))}
    </ol>
  );
}

function PrivilegeItem({ group, findings }: { group: PrivilegeGroup; findings: Finding[] }) {
  const scope = scopeLabel(group);
  return (
    <li id={anchorOf({ kind: 'privilege', name: group.name })} className="scroll-mt-24 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{group.name}</span>
        <TierBadge tier={group.tier} />
        {scope && <span className={`text-xs ${muted}`}>{scope}</span>}
      </div>
      <ul className="mt-2 space-y-2.5">
        {group.paths.map((p) => (
          <li key={p.assignment} className="border-l-2 border-slate-200 pl-3 dark:border-slate-700">
            <p className="text-[13px]"><span title={p.help} className="font-semibold text-slate-800 dark:text-slate-200">{p.label}</span><span className={muted}> · observé depuis le {shortDate(p.firstSeenAt)}</span></p>
            {(p.assignment === 'NESTED' || p.assignment === 'PRIMARY_GROUP' || p.chain.length > 2) && group.type === 'AD_GROUP' && <div className="mt-1"><Chain steps={p.chain} /></div>}
            {!p.current && p.lastSeenAt && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Pas revu à la dernière collecte du compte (dernière observation le {shortDate(p.lastSeenAt)}) : une collecte partielle le conserve jusqu’à une collecte complète.</p>}
          </li>
        ))}
      </ul>
      <FindingBacklinks findings={findings} />
    </li>
  );
}

/** Each tracked group or role, with every way the account holds it: direct, through nested groups (the path shown from the account up), primary group, eligible. */
export function PrivilegesSection({ account }: { account: IdentityDetail }) {
  const groups = privilegeGroups(account.privileges, account.lastSeenAt);
  const ad = account.source === 'AD';
  return (
    <section id="privileges" aria-labelledby="titre-privileges" className={`${cardClass} scroll-mt-24 p-5 sm:p-6`}>
      <h3 id="titre-privileges" className={sectionTitle}>Privilèges observés <span className={`font-normal ${muted}`}>· {groups.length}</span></h3>
      <p className={`mt-0.5 text-xs ${muted}`}>{ad ? 'Groupes sensibles suivis par Sentinel dont le compte est membre, directement ou par imbrication. Les autres groupes ne sont pas collectés.' : 'Rôles d’annuaire suivis par Sentinel, avec leur mode d’attribution.'}</p>
      {groups.length === 0 ? <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">{ad ? 'Aucun groupe sensible suivi observé sur ce compte.' : 'Aucun rôle suivi observé sur ce compte.'}</p> : (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{groups.map((g) => <PrivilegeItem key={`${g.type}-${g.name}`} group={g} findings={findingsOn(account.findings, { kind: 'privilege', name: g.name })} />)}</ul>
      )}
      {ad && groups.some((g) => g.paths.some((p) => p.assignment === 'NESTED')) && <p className={`mt-4 text-xs ${muted}`}>Pour une appartenance imbriquée, un seul chemin est conservé par groupe : il peut en exister d’autres dans l’annuaire.</p>}
    </section>
  );
}

const TONE_VALUE: Record<AccountAttribute['tone'], string> = {
  flag: 'bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30',
  protected: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  neutral: 'bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  unknown: 'bg-white text-slate-500 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-700',
};

/** The directory's own configuration of the account, attribute by attribute: what is set first, each with its meaning and the findings that rest on it. */
export function AttributesSection({ account }: { account: IdentityDetail }) {
  if (account.source !== 'AD') return null;
  const attributes = accountAttributes(account);
  const dates = accountDates(account);
  const set = attributes.filter((a) => a.tone === 'flag' || a.tone === 'protected');
  const rest = attributes.filter((a) => a.tone !== 'flag' && a.tone !== 'protected');
  const row = (a: AccountAttribute) => (
    <li key={a.key} id={anchorOf({ kind: 'attribute', key: a.key })} className="scroll-mt-24 grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{a.label}</p>
        <p className={`${mono} ${muted} break-words`}>{a.technical}</p>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{a.note}</p>
        <FindingBacklinks findings={findingsOn(account.findings, { kind: 'attribute', key: a.key })} />
      </div>
      <span className={`h-fit w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset sm:justify-self-end ${TONE_VALUE[a.tone]}`}>{a.value}</span>
    </li>
  );
  return (
    <section id="configuration" aria-labelledby="titre-configuration" className={`${cardClass} scroll-mt-24 p-5 sm:p-6`}>
      <h3 id="titre-configuration" className={sectionTitle}>Configuration dans Active Directory</h3>
      <p className={`mt-0.5 text-xs ${muted}`}>Attributs lus tels quels dans l’annuaire. Un indicateur décrit une configuration : il ne prouve pas, à lui seul, une exploitation.</p>
      {set.length > 0 && <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">{set.map(row)}</ul>}
      {dates.length > 0 && (
        <dl className="mt-3 grid gap-x-6 gap-y-3 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
          {dates.map((d) => <div key={d.key} id={anchorOf({ kind: 'attribute', key: d.key })} className="scroll-mt-24 min-w-0"><dt className="text-xs text-slate-600 dark:text-slate-400">{d.label}<span className={`${mono} ${muted} block text-[11.5px]`}>{d.technical}</span></dt><dd className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">{d.value}</dd><FindingBacklinks findings={findingsOn(account.findings, { kind: 'attribute', key: d.key })} /></div>)}
        </dl>
      )}
      {rest.length > 0 && (
        <details className="group mt-4 border-t border-slate-100 pt-3 dark:border-slate-800" open={rest.some((a) => findingsOn(account.findings, { kind: 'attribute', key: a.key }).length > 0) || undefined}>
          <summary className="cursor-pointer list-none text-[13px] font-semibold text-slate-700 hover:text-violet-800 dark:text-slate-300 [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1"><ChevronRight size={14} aria-hidden className="transition-transform group-open:rotate-90 motion-reduce:transition-none" />{rest.length} autre{rest.length > 1 ? 's' : ''} attribut{rest.length > 1 ? 's' : ''} non positionné{rest.length > 1 ? 's' : ''} ou non collecté{rest.length > 1 ? 's' : ''}</span>
          </summary>
          <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">{rest.map(row)}</ul>
        </details>
      )}
    </section>
  );
}

const Row = ({ label, children, id }: { label: string; children: ReactNode; id?: string }) => (
  <div id={id} className="scroll-mt-24 py-3 first:pt-0 last:pb-0">
    <dt className={`text-[11px] font-semibold uppercase tracking-wide ${muted}`}>{label}</dt>
    <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">{children}</dd>
  </div>
);

const ACTIVITY_SOURCE: Record<string, string> = { AD_LAST_LOGON_TIMESTAMP: 'lastLogonTimestamp', ENTRA_SIGN_IN: 'signInActivity (Microsoft Entra)' };

/** Sign-in posture as the source knows it, and the last activity with its precision. Three dates never mixed: activity, collection, the account's state. */
export function AuthActivityPanel({ account }: { account: IdentityDetail }) {
  const last = activity(account);
  const mfaFindings = findingsOn(account.findings, { kind: 'mfa' });
  const activityFindings = findingsOn(account.findings, { kind: 'activity' });
  return (
    <section aria-labelledby="titre-auth" className={`${cardClass} p-5`}>
      <h3 id="titre-auth" className={sectionTitle}>Authentification et activité</h3>
      <dl className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        <Row label="MFA" id="mfa">
          <MfaChip status={account.mfaStatus} />
          <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{MFA_META[account.mfaStatus].help}{account.mfaStatus === 'NOT_VERIFIABLE' ? ' Ce n’est ni « activée » ni « désactivée ».' : ''}</p>
          {account.mfaMethods && account.mfaMethods.length > 0 && <p className={`mt-1 text-xs ${muted}`}>Méthodes : <span className={mono}>{account.mfaMethods.join(', ')}</span></p>}
          {account.mfaCapable === false && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">Microsoft ne le considère pas capable de MFA.</p>}
          {account.mfaObservedAt && <p className={`mt-1 text-xs ${muted}`}>Relevé le {dateTime(account.mfaObservedAt)}</p>}
          <FindingBacklinks findings={mfaFindings} />
        </Row>
        <Row label="Dernière activité" id="activite">
          <span className={last.known ? 'font-medium' : `italic ${muted}`}>{last.text}</span>
          {account.lastActivitySource && <p className={`mt-1 text-xs ${muted}`}>Source : <span className={mono}>{ACTIVITY_SOURCE[account.lastActivitySource] ?? account.lastActivitySource}</span>{account.lastActivityAt ? <> · valeur {dateTime(account.lastActivityAt)}</> : null}</p>}
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{account.lastActivitySource === 'AD_LAST_LOGON_TIMESTAMP' ? 'Répliqué entre contrôleurs avec jusqu’à 14 jours de retard : un ordre de grandeur, pas l’heure exacte de la dernière authentification.' : last.title}</p>
          {account.activityObservedAt && <p className={`mt-1 text-xs ${muted}`}>Lu lors de la collecte du {dateTime(account.activityObservedAt)}</p>}
          <FindingBacklinks findings={activityFindings} />
        </Row>
      </dl>
    </section>
  );
}

/** Identifiers and collection dates, for an administrator who goes back to the directory. */
export function TechnicalPanel({ account }: { account: IdentityDetail }) {
  return (
    <section aria-labelledby="titre-technique" className={`${cardClass} p-5`}>
      <h3 id="titre-technique" className={sectionTitle}>Détails techniques</h3>
      <dl className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        <Row label={account.source === 'AD' ? 'objectGUID' : 'Object ID'}>
          <span className="flex items-center"><code className="min-w-0 break-all font-mono text-[11.5px] tracking-tight">{account.sourceObjectId}</code><CopyValue value={account.sourceObjectId} label="Identifiant" /></span>
        </Row>
        {account.onPremDomain && account.onPremDomain !== account.environment && <Row label={account.source === 'AD' ? 'Domaine' : 'Domaine local d’origine'}><span className={mono}>{account.onPremDomain}</span></Row>}
        {account.source !== 'AD' && account.createdAtSource && <Row label="Créé dans l’annuaire"><span>{shortDate(account.createdAtSource)}</span> <span className={`${mono} ${muted}`}>createdDateTime</span></Row>}
        <Row label="Annuaire connecté">
          <Link href="/sentinel/connections" className="font-medium hover:text-violet-800 hover:underline dark:hover:text-violet-200">{account.environment ?? SOURCE_LABEL[account.source]}</Link>
        </Row>
        <Row label="Présence dans les collectes">
          <span>Depuis le {shortDate(account.firstSeenAt)}</span>
          <p className={`mt-1 text-xs ${muted}`}>Dernière collecte le {dateTime(account.lastSeenAt)}. Ce sont les dates de lecture par Sentinel, pas des dates d’activité du compte.</p>
        </Row>
      </dl>
    </section>
  );
}

/** The account of the same person in the other directory, when linked: a separate account, never merged into this one. */
export function CorrelationPanel({ account }: { account: IdentityDetail }) {
  if (account.correlations.length === 0) return null;
  const other = account.source === 'AD' ? 'Microsoft 365' : 'Active Directory';
  return (
    <section aria-labelledby="titre-correlation" className={`${cardClass} p-5`}>
      <h3 id="titre-correlation" className={sectionTitle}>Compte rapproché dans {other}</h3>
      <p className={`mt-0.5 text-xs ${muted}`}>Probablement la même personne. Les deux comptes restent distincts : chacun a sa fiche, ses privilèges et ses constats.</p>
      <ul className="mt-3 space-y-3">
        {account.correlations.map((c) => (
          <li key={c.id} className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {c.other ? <Link href={`/sentinel/identities/${c.other.id}`} className="font-semibold text-slate-900 hover:text-violet-800 hover:underline dark:text-slate-100 dark:hover:text-violet-200">{c.other.displayName ?? c.other.principalName ?? 'Sans nom'}</Link> : <span className={muted}>Compte retiré de la source</span>}
              <Chip meta={CORRELATION_META[c.status]} title={CORRELATION_META[c.status].help} />
            </div>
            {c.other?.principalName && <p className={`${mono} ${muted} break-all`}>{c.other.principalName}</p>}
            <p className={`mt-0.5 text-xs ${muted}`}>{CORRELATION_METHOD[c.method] ?? c.method} · confiance {c.confidence} / 100</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
