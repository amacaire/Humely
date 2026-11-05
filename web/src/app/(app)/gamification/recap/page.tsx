"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Eye, Mail, Send } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { SubscriptionRequiredNotice, isSubscriptionRequired } from '../../../../components/billing/SubscriptionRequiredNotice';
import { useAuth } from '../../../../lib/auth-context';
import { leagueToolsApi } from '../../../../lib/gamification-api';
import type { RecapStats } from '../../../../lib/gamification-types';
import { useToast } from '../../../../lib/toast-context';

const rate = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)} %` : '—');

function Stats({ stats }: { stats: RecapStats }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><dt className="text-[11px] text-slate-500 dark:text-slate-400">Envoyés</dt><dd className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{stats.sent}{stats.pending > 0 && <span className="block text-[11px] font-medium text-violet-700">{stats.pending} en cours</span>}{stats.failed > 0 && <span className="block text-[11px] font-medium text-rose-700">{stats.failed} en échec</span>}</dd></div>
      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><dt className="text-[11px] text-slate-500 dark:text-slate-400">Ouverts</dt><dd className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{stats.tracked > 0 ? rate(stats.opened, stats.tracked) : '—'}<span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">{stats.tracked > 0 ? `${stats.opened} / ${stats.tracked} mesurés` : 'non mesuré'}</span></dd></div>
      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><dt className="text-[11px] text-slate-500 dark:text-slate-400">Clics « Voir mon espace »</dt><dd className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{rate(stats.clicked, stats.sent)}<span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">{stats.clicked} / {stats.sent}</span></dd></div>
      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><dt className="text-[11px] text-slate-500 dark:text-slate-400">Premier envoi</dt><dd className="text-sm font-semibold text-slate-900 dark:text-slate-100">{stats.firstSentAt ? new Date(stats.firstSentAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</dd></div>
    </dl>
  );
}

/** The end-of-season recap e-mail to every employee: sent by hand (pilot), once per person and month, with its figures. */
export default function LeagueRecapPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('gamification.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: ['gamification', 'recap'], queryFn: leagueToolsApi.recap, enabled: canManage, retry: (n, e) => !isSubscriptionRequired(e) && n < 2, refetchInterval: (q) => (q.state.data?.months.some((m) => (m.stats?.pending ?? 0) > 0) ? 3000 : false) });
  const [season, setSeason] = useState<string | null>(null);
  const [audience, setAudience] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [trackOpens, setTrackOpens] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const months = overview.data?.months ?? [];
  const key = season ?? months[0]?.key ?? null;
  const month = months.find((m) => m.key === key) ?? null;
  const preview = useQuery({ queryKey: ['gamification', 'recap', 'preview', key], queryFn: () => leagueToolsApi.recapPreview(key!), enabled: canManage && Boolean(key) });

  const test = useMutation({
    mutationFn: () => leagueToolsApi.recapTest(key!),
    onSuccess: (r) => (r.delivered ? toast.success(`E-mail de test envoyé à ${r.to}${r.sample ? ' (chiffres d’exemple)' : ' (vos propres chiffres)'}.`) : toast.error('Aucun transport SMTP : rien n’a été envoyé.')),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Envoi impossible'),
  });
  const send = useMutation({
    mutationFn: () => leagueToolsApi.recapSend(key!, audience, trackOpens),
    onSuccess: (r) => { setConfirming(false); toast.success(r.queued > 0 ? `${r.queued} récapitulatif${r.queued > 1 ? 's' : ''} en cours d’envoi${r.alreadySent ? ` (${r.alreadySent} déjà reçu${r.alreadySent > 1 ? 's' : ''})` : ''}.` : 'Tout le monde a déjà reçu ce récapitulatif.'); void queryClient.invalidateQueries({ queryKey: ['gamification', 'recap'] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Envoi impossible'),
  });

  if (!canManage) return <p className="mx-auto max-w-3xl text-sm text-slate-500 dark:text-slate-400">Vous n’avez pas la permission d’envoyer les récapitulatifs de la Cyber League.</p>;
  if (overview.isError && isSubscriptionRequired(overview.error)) return <div className="mx-auto max-w-3xl"><SubscriptionRequiredNotice feature="la Cyber League" canManage={hasPermission('organization.settings.manage')} /></div>;
  if (overview.isError) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">Impossible de charger les récapitulatifs.</p>;
  const data = overview.data;
  if (!data) return <div role="status" className="mx-auto h-64 max-w-4xl animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>;
  const recipients = month ? month.audience[audience] : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/gamification" className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700 hover:underline"><ArrowLeft size={15} aria-hidden />Cyber League</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Récap mensuel aux collaborateurs</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">Un e-mail de fin de saison à chaque collaborateur : ses points, ce qui a compté, l’objectif collectif et les défis de son équipe. C’est la boucle de retour des personnes sans compte. Chaque personne le reçoit au plus une fois par mois, et peut se désabonner.</p>
      </div>

      {!data.smtpConfigured && <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Aucun serveur SMTP n’est configuré : configurez-le dans <Link href="/settings/smtp" className="font-semibold underline">Paramètres &gt; SMTP</Link> avant d’envoyer.</p>}

      <section aria-labelledby="recap-send" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 id="recap-send" className="text-base font-bold text-slate-900 dark:text-slate-100">Envoyer</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="recap-month" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Mois terminé</label>
            <select id="recap-month" value={key ?? ''} onChange={(e) => { setSeason(e.target.value); setConfirming(false); }} className="mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm capitalize dark:border-slate-700 dark:bg-slate-950">
              {months.map((m) => <option key={m.key} value={m.key}>{m.label}{m.stats?.sent ? ` — déjà envoyé à ${m.stats.sent}` : ''}</option>)}
            </select>
          </div>
          <fieldset>
            <legend className="text-xs font-semibold text-slate-600 dark:text-slate-400">Destinataires</legend>
            <label className="mt-1 flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300"><input type="radio" name="aud" checked={audience === 'ACTIVE'} onChange={() => { setAudience('ACTIVE'); setConfirming(false); }} />Personnes qui ont gagné des points ({month?.audience.ACTIVE ?? 0})</label>
            <label className="mt-1 flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300"><input type="radio" name="aud" checked={audience === 'ALL'} onChange={() => { setAudience('ALL'); setConfirming(false); }} />Tous les collaborateurs actifs ({month?.audience.ALL ?? 0})</label>
          </fieldset>
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={trackOpens} onChange={(e) => { setTrackOpens(e.target.checked); setConfirming(false); }} className="mt-1" />
          <span>Mesurer les ouvertures<span className="block text-xs text-slate-500 dark:text-slate-400">Ajoute une image de mesure à l’e-mail, signalée dans son pied de page ; seuls des chiffres globaux sont affichés. Mesure approximative : certaines messageries bloquent les images, d’autres les chargent automatiquement. Vérifiez avec votre DPO que ce suivi est couvert par votre information des salariés. Les clics sur « Voir mon espace » sont toujours comptés.</span></span>
        </label>
        <p className="text-xs text-slate-500 dark:text-slate-400">{data.unsubscribed} collaborateur{data.unsubscribed > 1 ? 's' : ''} désabonné{data.unsubscribed > 1 ? 's' : ''} (jamais destinataire{data.unsubscribed > 1 ? 's' : ''}).{data.senderEmail ? ` Expéditeur : ${data.senderEmail}.` : ''}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!key || test.isPending || !data.smtpConfigured} onClick={() => test.mutate()} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Mail size={15} aria-hidden />M’envoyer un test</button>
          {!confirming ? (
            <button type="button" disabled={!key || recipients === 0 || !data.smtpConfigured} onClick={() => setConfirming(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600"><Send size={15} aria-hidden />Envoyer à {recipients} personne{recipients > 1 ? 's' : ''}</button>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-1.5 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Envoyer le récapitulatif de {month?.label} à {recipients} personne{recipients > 1 ? 's' : ''} ?
              <button type="button" disabled={send.isPending} onClick={() => send.mutate()} className="min-h-9 rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white disabled:opacity-40 dark:bg-violet-600">Confirmer l’envoi</button>
              <button type="button" onClick={() => setConfirming(false)} className="min-h-9 rounded-lg px-3 text-xs font-semibold">Annuler</button>
            </span>
          )}
        </div>
        {month?.stats && <Stats stats={month.stats} />}
      </section>

      <section aria-labelledby="recap-preview" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 id="recap-preview" className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100"><Eye size={16} aria-hidden />Aperçu (chiffres d’exemple)</h3>
        {preview.data ? (
          <>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400"><span className="font-semibold">Objet :</span> {preview.data.subject}</p>
            <iframe title="Aperçu du récapitulatif" sandbox="" srcDoc={preview.data.html} className="mt-3 h-[640px] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-700" />
          </>
        ) : <div className="mt-3 h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      </section>
    </div>
  );
}
