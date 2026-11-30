// What each page of Configuration › Simulations says about itself in the tabs: one short, real line per page, read from the same data the page shows.
// A fact that cannot be read (no permission, not loaded) gives no line at all — never a guess.

import { tr } from './i18n';
import type { Tone } from './integrations-status';

export type SimulationStepId = 'smtp' | 'domain' | 'report' | 'learning';
export type SimulationStatus = { text: string; tone: Tone } | null;

export type SimulationFacts = {
  /** undefined: unknown. null: none saved. */
  smtp?: { lastTestStatus: 'UNTESTED' | 'SUCCESS' | 'FAILED'; lastTestedAt: string | null } | null;
  domain?: { status: string } | null;
  /** The dates of the real reports received through the button (undefined: not readable). */
  reports?: string[];
  /** The saved settings of the page after a simulation (undefined: unknown). */
  learning?: { reportingMethod?: string; reportInstructions?: string; primaryColor?: string; transparencyNote?: string } | null;
};

export function simulationStatus(step: SimulationStepId, facts: SimulationFacts, shortDate: (iso: string) => string): SimulationStatus {
  if (step === 'smtp') {
    if (facts.smtp === undefined) return null;
    if (facts.smtp === null) return { text: tr('Non configuré'), tone: 'attention' };
    if (facts.smtp.lastTestStatus === 'FAILED') return { text: tr('Dernier test échoué'), tone: 'error' };
    if (facts.smtp.lastTestStatus === 'UNTESTED') return { text: tr('À tester'), tone: 'attention' };
    return { text: facts.smtp.lastTestedAt ? tr('Prêt · testé le {date}', { date: shortDate(facts.smtp.lastTestedAt) }) : tr('Prêt'), tone: 'ok' };
  }
  if (step === 'domain') {
    if (facts.domain === undefined) return null;
    if (!facts.domain || facts.domain.status === 'NOT_CONFIGURED') return { text: tr('Non déclaré'), tone: 'attention' };
    if (facts.domain.status === 'VERIFIED') return { text: tr('Vérifié'), tone: 'ok' };
    if (facts.domain.status === 'FAILED') return { text: tr('Vérification échouée'), tone: 'error' };
    return { text: tr('En attente de vérification'), tone: 'attention' };
  }
  if (step === 'report') {
    if (facts.reports === undefined) return null;
    const last = [...facts.reports].sort().pop();
    return last ? { text: tr('Dernier signalement le {date}', { date: shortDate(last) }), tone: 'ok' } : { text: tr('Aucun signalement reçu'), tone: 'neutral' };
  }
  if (facts.learning === undefined) return null;
  const customised = Boolean(facts.learning && (facts.learning.reportingMethod || facts.learning.reportInstructions || facts.learning.primaryColor || facts.learning.transparencyNote));
  return customised ? { text: tr('Personnalisé'), tone: 'ok' } : { text: tr('Message générique'), tone: 'neutral' };
}
