// Sentences the report words from its figures, shared by the summary band and the takeaways so the two never say the same thing differently.
import { withPercent } from '../../lib/format-locale';
import type { TFunction } from '../../lib/i18n';
import { wholePercent, type PositiveFact } from './report-model';

/** A plain fact that encourages, in one sentence, plus the caveat that keeps it honest when it needs one. */
export function factText(t: TFunction, f: PositiveFact): { main: string; note?: string } {
  if (f.id === 'reported-first') return { main: t('{count, plural, one {# personne sur {total} a signalé le message avant de cliquer} other {# personnes sur {total} ont signalé le message avant de cliquer}} : le bon réflexe est là.', { count: f.count, total: f.total }) };
  if (f.id === 'no-error') return { main: t('{count} personnes sur {total} ({percent}) n’ont ni cliqué ni saisi d’identifiants.', { count: f.count, total: f.total, percent: withPercent(wholePercent(f.count / f.total)) }), note: t('Ne pas avoir cliqué ne prouve pas que le message a été reconnu comme suspect.') };
  return { main: t('Aucune saisie d’identifiants enregistrée sur les {total} envois de cette campagne.', { total: f.total }) };
}

/**
 * The engine words an action as one long sentence: the gesture, a colon, the how, sometimes the scenario's warning signs in brackets. The page leads with the
 * gesture and keeps the rest for the details. A sentence that does not have that shape is returned whole: nothing is ever dropped.
 */
export function splitAction(action: string): { headline: string; how?: string; flags?: string } {
  let text = action.trim();
  let flags: string | undefined;
  const bracket = text.match(/\s*\((signes d’alerte du scénario\s*:[^)]*)\)/);
  if (bracket) {
    flags = bracket[1].replace(/^signes d’alerte du scénario\s*:\s*/, '').trim();
    text = text.replace(bracket[0], '').trim();
  }
  const colon = text.indexOf(' : ');
  if (colon > 0) return { headline: text.slice(0, colon).trim(), how: text.slice(colon + 3).trim(), flags };
  return { headline: text.replace(/\.$/, ''), flags };
}
