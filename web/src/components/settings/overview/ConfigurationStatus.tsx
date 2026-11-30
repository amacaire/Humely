'use client';

import { AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import { summarize, type DiagnosticItem, type DiagnosticState } from '../../../lib/settings-diagnostic';
import { STATE_STYLE, focusRing, jumpTo, panel } from './overview-ui';

const ORDER: DiagnosticState[] = ['attention', 'advice', 'ok'];

/**
 * The state of the configuration at a glance. No score, no percentage: the bar is the list of what was CHECKED — one segment per subject, coloured by its
 * state — and the three figures count the same subjects. Each figure leads to its block below. The sentence says what to do first.
 */
export function ConfigurationStatus({ items }: { items: DiagnosticItem[] }) {
  const t = useT();
  const count = summarize(items);
  const total = items.length;
  const entries: Array<{ state: DiagnosticState; label: string; value: number; target: string; Icon: typeof AlertTriangle }> = [
    { state: 'attention', label: t('À traiter'), value: count.attention, target: 'ov-todo', Icon: AlertTriangle },
    { state: 'advice', label: t('Recommandé'), value: count.advice, target: 'ov-advice', Icon: Lightbulb },
    { state: 'ok', label: t('En place'), value: count.ok, target: 'ov-ok', Icon: CheckCircle2 },
  ];

  const headline = count.attention > 0
    ? t('{count, plural, one {# point à traiter} other {# points à traiter}}', { count: count.attention })
    : count.advice > 0 ? t('Rien d’urgent') : t('Tout est en place');
  const sentence = count.attention > 0
    ? t('{count, plural, one {Ce point limite ou empêche} other {Ces points limitent ou empêchent}} une fonction de Humely : traitez-{count, plural, one {le} other {les}} en premier.', { count: count.attention })
    : count.advice > 0 ? t('Votre configuration de base fonctionne. Quelques réglages recommandés la renforceraient.') : t('Tous les réglages vérifiés sont en place.');

  return (
    <section aria-labelledby="ov-state" className={`${panel} p-6`}>
      <h2 id="ov-state" className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('État de votre configuration')}</h2>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${count.attention > 0 ? STATE_STYLE.attention.text : STATE_STYLE.ok.text}`}>{headline}</p>
      <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">{sentence}</p>

      {/* One segment per checked subject. Decorative: the three figures below say the same in words. */}
      <div aria-hidden className="mt-5 flex gap-1">
        {ORDER.flatMap((state) => items.filter((i) => i.state === state)).map((item) => <span key={item.id} className={`h-2 min-w-3 flex-1 rounded-full ${STATE_STYLE[item.state].bar}`} />)}
      </div>

      <ul className="mt-4 grid grid-cols-3 gap-2">
        {entries.map(({ state, label, value, target, Icon }) => {
          const body = (
            <>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"><Icon size={14} aria-hidden className={value > 0 ? STATE_STYLE[state].text : ''} />{label}</span>
              <span className={`mt-0.5 block text-xl font-semibold tabular-nums ${value > 0 ? 'text-slate-950 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'}`}>{value}</span>
            </>
          );
          return (
            <li key={state}>
              {value > 0 ? (
                <button type="button" onClick={() => jumpTo(target)} className={`block w-full rounded-xl px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 ${focusRing}`}>{body}<span className="sr-only">{t('Aller à la section {label}', { label })}</span></button>
              ) : <div className="px-3 py-2">{body}</div>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">{t('{count, plural, one {# réglage vérifié} other {# réglages vérifiés}} d’après l’état réel de votre organisation.', { count: total })}</p>
    </section>
  );
}
