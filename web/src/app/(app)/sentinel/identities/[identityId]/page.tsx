"use client";

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { FindingDrawer } from '../../../../../components/sentinel/FindingDrawer';
import { cardClass, Chip, FindingStateChip, LoadError, Loading, MfaChip, SeverityChip } from '../../../../../components/sentinel/ui';
import { apiFetch } from '../../../../../lib/api';
import { ASSIGNMENT_LABEL, CORRELATION_META, CORRELATION_METHOD, dateTime, evidenceLines, KIND_LABEL, MFA_META, shortDate, type IdentityDetail } from '../../../../../lib/sentinel';

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="min-w-0"><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 break-words text-sm text-slate-900 dark:text-slate-100">{children}</dd></div>;

const SIGNAL_LABEL: Record<string, string> = { passwordNeverExpires: 'Mot de passe sans expiration', passwordNotRequired: 'Mot de passe non requis (PASSWD_NOTREQD)', unconstrainedDelegation: 'Délégation non contrainte', constrainedDelegation: 'Délégation contrainte', preAuthNotRequired: 'Sans pré-authentification Kerberos', hasSpn: 'SPN présent', adminCount: 'adminCount positionné' };

export default function SentinelIdentityPage() {
  const { identityId } = useParams<{ identityId: string }>();
  const query = useQuery<IdentityDetail>({ queryKey: ['sentinel', 'identity', identityId], queryFn: () => apiFetch(`/sentinel/identities/${identityId}`) });
  const [openFinding, setOpenFinding] = useState<string | null>(null);
  const i = query.data;
  const back = <Link href="/sentinel/identities" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:underline dark:text-slate-300"><ArrowLeft size={14} aria-hidden />Comptes</Link>;
  if (query.isLoading) return <div className="space-y-4">{back}<Loading /></div>;
  if (query.isError || !i) return <div className="space-y-4">{back}<LoadError error={query.error} onRetry={() => void query.refetch()} /></div>;
  const signals = Object.entries(i.signals ?? {}).filter(([key, value]) => value === true && SIGNAL_LABEL[key]);
  const activeFindings = i.findings.filter((f) => f.state !== 'RESOLVED');
  const pastFindings = i.findings.filter((f) => f.state === 'RESOLVED');

  return (
    <div className="space-y-5">
      {back}
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{i.displayName ?? i.accountName ?? i.principalName ?? 'Sans nom'}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{KIND_LABEL[i.kind]} · {i.environment} · {i.source === 'ENTRA' ? 'Microsoft 365' : 'Active Directory'}</p>
      </div>
      {i.missingSince && <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">Ce compte n’apparaît plus dans la source depuis le {shortDate(i.missingSince)}. Il est conservé pour l’historique et n’est plus compté.</p>}

      <section className={`${cardClass} p-5`} aria-label="Fiche du compte">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label="Identifiant">{i.principalName ?? i.accountName ?? '—'}</Fact>
          <Fact label="État">{i.enabled === null ? 'Non renseigné par la source' : i.enabled ? 'Actif' : 'Désactivé'}</Fact>
          <Fact label="Identifiant de la source"><code className="text-xs">{i.sourceObjectId}</code></Fact>
          <Fact label="Dernière activité connue">{i.lastActivityAt ? `${i.lastActivitySource === 'AD_LAST_LOGON_TIMESTAMP' ? '≈ ' : ''}${shortDate(i.lastActivityAt)}` : 'Non connue'}</Fact>
          <Fact label="Vu dans la source">du {shortDate(i.firstSeenAt)} au {shortDate(i.lastSeenAt)}</Fact>
          {i.syncedFromOnPrem !== null && <Fact label="Synchronisé depuis AD">{i.syncedFromOnPrem ? `Oui${i.onPremDomain ? ` (${i.onPremDomain})` : ''}` : 'Non'}</Fact>}
          {i.serviceAccount !== 'NONE' && <Fact label="Compte de service">{i.serviceAccount === 'CONFIRMED' ? 'Certain (compte géré)' : 'Suspecté (SPN présent), à confirmer'}</Fact>}
        </dl>
        {i.lastActivitySource === 'AD_LAST_LOGON_TIMESTAMP' && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">lastLogonTimestamp est répliqué avec un retard pouvant atteindre 14 jours : c’est un indice, pas la preuve de la dernière authentification.</p>}
      </section>

      <section className={`${cardClass} p-5`} aria-labelledby="sentinel-mfa">
        <h3 id="sentinel-mfa" className="text-base font-semibold text-slate-900 dark:text-slate-100">MFA</h3>
        <div className="mt-2 flex flex-wrap items-center gap-2"><MfaChip status={i.mfaStatus} />{i.mfaCapable === false && <span className="text-xs text-amber-800 dark:text-amber-300">Microsoft ne le considère pas capable de MFA.</span>}</div>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{MFA_META[i.mfaStatus].help}</p>
        {i.mfaMethods && i.mfaMethods.length > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Méthodes enregistrées : {i.mfaMethods.join(', ')}. Relevé le {shortDate(i.mfaObservedAt)}.</p>}
      </section>

      <section className={`${cardClass} p-5`} aria-labelledby="sentinel-privileges">
        <h3 id="sentinel-privileges" className="text-base font-semibold text-slate-900 dark:text-slate-100">Privilèges observés</h3>
        {i.privileges.length === 0 ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Aucun rôle suivi ni groupe sensible observé sur ce compte.</p> : (
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {i.privileges.map((p) => <li key={`${p.name}-${p.assignment}`} className="py-2 text-sm"><span className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</span><span className="text-slate-500 dark:text-slate-400"> · {ASSIGNMENT_LABEL[p.assignment] ?? p.assignment}{p.tier === 0 ? ' · niveau 0' : ''}{p.via.length ? ` · via ${p.via.join(' → ')}` : ''} · vu depuis le {shortDate(p.firstSeenAt)}</span></li>)}
          </ul>
        )}
        {signals.length > 0 && <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">Indicateurs du compte : {signals.map(([key]) => SIGNAL_LABEL[key]).join(', ')}.</p>}
      </section>

      <section className={`${cardClass} p-5`} aria-labelledby="sentinel-account-findings">
        <h3 id="sentinel-account-findings" className="text-base font-semibold text-slate-900 dark:text-slate-100">Constats</h3>
        {activeFindings.length === 0 ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Aucun constat ouvert sur ce compte, d’après les contrôles exécutés.</p> : (
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {activeFindings.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => setOpenFinding(f.id)} className="flex w-full flex-wrap items-center gap-2 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"><SeverityChip severity={f.severity} /><FindingStateChip state={f.state} /><span className="min-w-0 text-sm font-medium text-slate-900 dark:text-slate-100">{f.ruleName}</span></button>
                <p className="pb-2 text-xs text-slate-500 dark:text-slate-400">{evidenceLines(f.evidence).filter((l) => l.label !== 'Compte').slice(0, 2).map((l) => `${l.label} : ${l.value}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
        )}
        {pastFindings.length > 0 && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{pastFindings.length} constat{pastFindings.length > 1 ? 's' : ''} résolu{pastFindings.length > 1 ? 's' : ''} : {pastFindings.map((f) => f.ruleName).join(', ')}.</p>}
      </section>

      {i.correlations.length > 0 && (
        <section className={`${cardClass} p-5`} aria-labelledby="sentinel-correlation">
          <h3 id="sentinel-correlation" className="text-base font-semibold text-slate-900 dark:text-slate-100">Corrélation avec l’autre source</h3>
          <ul className="mt-2 space-y-2">
            {i.correlations.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm"><Chip meta={CORRELATION_META[c.status]} title={CORRELATION_META[c.status].help} />{c.other ? <Link href={`/sentinel/identities/${c.other.id}`} className="font-medium text-slate-900 hover:underline dark:text-slate-100">{c.other.displayName ?? c.other.principalName}</Link> : 'Compte retiré'}<span className="text-xs text-slate-500 dark:text-slate-400">{CORRELATION_METHOD[c.method] ?? c.method} · confiance {c.confidence} / 100 · vu le {dateTime(i.lastSeenAt)}</span></li>)}
          </ul>
        </section>
      )}
      <FindingDrawer findingId={openFinding} onClose={() => setOpenFinding(null)} />
    </div>
  );
}
