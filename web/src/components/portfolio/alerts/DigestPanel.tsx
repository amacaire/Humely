"use client";

import { forwardRef } from 'react';
import { CalendarClock, MailCheck, MailX, Send } from 'lucide-react';
import type { UseMutationResult } from '@tanstack/react-query';
import type { AlertsResponse } from '../../../lib/portfolio-advanced';
import { plural, untoldCount } from '../../../lib/portfolio-alerts-view';
import { StateLabel, panel } from '../kit';
import { Spinner, Switch, dayLabel, quietButton, sectionTitle, timeLabel } from './alerts-ui';
import type { SendResult } from './use-alerts';

/**
 * "Résumé quotidien par e-mail": the way to be told without opening the page. Two things, kept apart on purpose — the standing choice (a switch: every morning, only what is
 * new, nothing when there is nothing) and a one-off send (the alerts not yet told, now, to your own address; the switch is left as it is). The answer to the one-off send
 * is the server's: sent, nothing new, not delivered, or an error — never a confirmation made up in the browser.
 */
export const DigestPanel = forwardRef<HTMLButtonElement, {
  data: AlertsResponse; setDaily: UseMutationResult<unknown, Error, boolean>; sendNow: UseMutationResult<unknown, Error, void>; result: SendResult | null;
}>(function DigestPanel({ data, setDaily, sendNow, result }, switchRef) {
  const { daily, open, rules } = data;
  const fresh = untoldCount(open);
  const watching = rules.some((r) => r.enabled);

  return (
    <section id="digest" aria-labelledby="daily-title" className={`${panel} scroll-mt-24 overflow-hidden`}>
      <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <h2 id="daily-title" className={sectionTitle}>Résumé quotidien par e-mail</h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">Être prévenu sans ouvrir la page.</p>
      </div>

      <div className="space-y-4 px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <Switch ref={switchRef} checked={daily.enabled} pending={setDaily.isPending} onChange={(next) => setDaily.mutate(next)} label="Recevoir le résumé chaque matin">
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">Recevoir le résumé chaque matin</span>
          </Switch>
        </div>
        <p aria-live="polite" className="-mt-2">
          <StateLabel tone={daily.enabled ? 'good' : 'muted'} className="!text-xs">{daily.enabled ? 'Activé' : 'Désactivé : rien n’est envoyé tant que vous ne l’activez pas'}</StateLabel>
        </p>

        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
          <dt className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400"><CalendarClock size={14} aria-hidden />Quand</dt>
          <dd className="text-slate-900 dark:text-slate-100">Chaque matin, vers 8 h (heure de Paris)</dd>
          <dt className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400"><MailCheck size={14} aria-hidden />Contenu</dt>
          <dd className="text-slate-900 dark:text-slate-100">Les alertes nouvelles depuis la veille</dd>
          <dt className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400"><MailX size={14} aria-hidden />Sinon</dt>
          <dd className="text-slate-900 dark:text-slate-100">Aucun e-mail les jours sans nouveauté</dd>
        </dl>
        <p className="text-xs text-slate-600 dark:text-slate-400">À votre adresse de connexion. {daily.lastSentDate ? `Dernier envoi : le ${dayLabel(daily.lastSentDate)}.` : 'Aucun résumé envoyé pour l’instant.'}</p>
      </div>

      <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/30">
        <div>
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">Envoi ponctuel</h3>
          <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">
            Envoie maintenant, à votre adresse, les alertes dont vous n’avez pas encore été prévenu. Le résumé quotidien reste comme il est.
            {' '}<span className="font-medium text-slate-800 dark:text-slate-200">{!watching && open.length === 0 ? 'Aucune règle active : rien à envoyer.' : fresh > 0 ? `${plural(fresh, 'alerte attend', 'alertes attendent')} d’être envoyée${fresh > 1 ? 's' : ''}.` : 'Aucune alerte nouvelle à envoyer pour l’instant.'}</span>
          </p>
        </div>
        <button type="button" onClick={() => sendNow.mutate()} disabled={sendNow.isPending} className={quietButton}>
          {sendNow.isPending ? <Spinner /> : <Send size={14} aria-hidden />}M’envoyer les nouvelles alertes maintenant
        </button>
        <SendFeedback result={result} />
      </div>
    </section>
  );
});

function SendFeedback({ result }: { result: SendResult | null }) {
  if (!result) return <p aria-live="polite" className="sr-only" />;
  const at = timeLabel(result.at);
  if (result.outcome === 'sent') return <p role="status" className="lx-panel-in text-xs font-medium text-emerald-800 dark:text-emerald-300">À {at} : {plural(result.count, 'alerte envoyée', 'alertes envoyées')} à votre adresse.</p>;
  if (result.outcome === 'nothing') return <p role="status" className="lx-panel-in text-xs font-medium text-slate-700 dark:text-slate-300">À {at} : rien de nouveau à vous dire, aucun e-mail n’a été envoyé.</p>;
  if (result.outcome === 'not-delivered') return <p role="alert" className="lx-panel-in text-xs font-medium text-rose-700 dark:text-rose-300">À {at} : le message n’a pas pu être remis (serveur d’envoi absent ou refusé). {result.count > 1 ? `Les ${result.count} alertes restent` : 'L’alerte reste'} à envoyer.</p>;
  return <p role="alert" className="lx-panel-in text-xs font-medium text-rose-700 dark:text-rose-300">À {at} : {result.message}</p>;
}
