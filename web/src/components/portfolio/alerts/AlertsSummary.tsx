"use client";

import type { AlertsResponse } from '../../../lib/portfolio-advanced';
import { alertsPosture, countBySeverity, plural, severitySummary, untoldCount } from '../../../lib/portfolio-alerts-view';
import { MetricStrip, type Metric } from '../kit';
import { dayLabel } from './alerts-ui';

/**
 * The three figures at the top, read as one sentence about the portfolio: what is raised, what is watched, whether it is told by e-mail. A zero never stands alone:
 * "nothing raised" is only reassuring when something is watched, so the detail under it says which of the two situations it is.
 */
export function AlertsSummary({ data, onCreateRule, onShowDigest }: { data: AlertsResponse; onCreateRule: () => void; onShowDigest: () => void }) {
  const { rules, open, daily } = data;
  const posture = alertsPosture(rules, open);
  const active = rules.filter((r) => r.enabled).length;
  const paused = rules.length - active;
  const counts = countBySeverity(open);
  const fresh = untoldCount(open);

  const alerts: Metric = posture === 'raised'
    ? { key: 'open', label: 'Alertes en cours', value: open.length, tone: counts.critical > 0 ? 'bad' : 'warn', detail: <>{severitySummary(counts)}{fresh > 0 && <> · {plural(fresh, 'nouvelle', 'nouvelles')}</>}</> }
    : posture === 'quiet'
      ? { key: 'open', label: 'Alertes en cours', value: 0, tone: 'neutral', detail: active === 1 ? 'votre règle active n’est déclenchée par aucun client' : `aucune de vos ${active} règles actives n’est déclenchée` }
      : { key: 'open', label: 'Alertes en cours', value: <><span aria-hidden>—</span><span className="sr-only">Aucune</span></>, tone: 'muted', detail: posture === 'no-rules' ? 'aucune règle : rien n’est surveillé' : 'toutes vos règles sont en pause : rien n’est surveillé' };

  const rulesMetric: Metric = {
    key: 'rules', label: 'Règles actives', value: <>{active} <span className="text-base font-medium text-slate-500 dark:text-slate-400">sur {rules.length}</span></>,
    tone: active > 0 ? 'neutral' : 'muted',
    detail: rules.length === 0 ? 'aucune règle créée' : paused > 0 ? `${plural(paused, 'règle en pause', 'règles en pause')} : elle${paused > 1 ? 's ne surveillent' : ' ne surveille'} rien` : rules.length === 1 ? 'elle surveille vos clients' : 'toutes surveillent vos clients',
    ...(rules.length === 0 ? { onClick: onCreateRule, action: 'Créer une règle' } : {}),
  };

  const dailyMetric: Metric = daily.enabled
    ? { key: 'daily', label: 'Résumé quotidien', value: 'Activé', tone: 'good', detail: daily.lastSentDate ? `chaque matin vers 8 h · dernier envoi le ${dayLabel(daily.lastSentDate)}` : 'chaque matin vers 8 h · pas encore d’envoi', onClick: onShowDigest }
    : { key: 'daily', label: 'Résumé quotidien', value: 'Désactivé', tone: 'muted', detail: 'aucun e-mail n’est envoyé', onClick: onShowDigest, action: 'Régler le résumé' };

  return <MetricStrip label="Les alertes en chiffres" items={[alerts, rulesMetric, dailyMetric]} />;
}
