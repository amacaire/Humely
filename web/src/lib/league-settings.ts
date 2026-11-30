// Pure module (Vitest-testable): what the Cyber League settings mean for the people who live with them. It reads the settings as they are being edited — saved
// or not — and says what a collaborator sees, what a manager sees, and what is never shown. Every rule is one the settings page already states (their
// hints, the plan restriction, the server's masking): nothing here is a new behaviour, only a plain reading of the existing ones.
import { tr, tx } from './i18n';
import type { DisplayMode, GamificationSettings } from './gamification-types';

export type LeagueVisibility = { active: boolean; employees: string[]; managers: string[]; never: string[] };

const MODE_SENTENCE: Record<DisplayMode, string> = {
  ANONYMOUS: tx('en mode anonyme (niveau et rang uniquement)'),
  INITIALS: tx('avec leurs initiales'),
  NAMES: tx('avec leur prénom et l’initiale de leur nom'),
};

/** `leagueIncluded` false: the plan does not include the rankings (Pro) — they are never shown, whatever the switches say. */
export function leagueVisibility(form: GamificationSettings, leagueIncluded = true): LeagueVisibility {
  const never = [tr('Aucun classement n’affiche de clics, d’erreurs ni de score de risque : les badges ne sont jamais disciplinaires.')];
  const employees: string[] = [];
  if (form.cyberHealth) employees.push(tr('« Mon Cyber Health » dans Mon espace, sans note ni classement.'));
  if (!form.enabled) return { active: false, employees, managers: [], never: [] };

  if (form.xp) employees.push(tr('Leurs points d’expérience (XP) et leur niveau.'));
  if (form.badges) employees.push(tr('Leurs badges, de Bronze à Platine.'));
  if (form.xp && form.challenges) employees.push(tr('Le défi hebdomadaire et leurs défis personnels.'));
  if (form.streaks) employees.push(tr('Leurs séries de bons réflexes.'));

  const rankings = leagueIncluded && form.xp && form.leaderboard;
  const mode = tr(MODE_SENTENCE[form.displayMode]);
  if (rankings && form.leaderboardTeams) employees.push(tr('Le classement par équipes (les groupes sous le seuil de confidentialité sont masqués).'));
  if (rankings && form.recognition) employees.push(tr('Le podium du mois et l’« Employé Cyber du Mois » (les 3 premiers), {mode}.', { mode }));
  if (rankings && form.leaderboardIndividual) employees.push(tr('Le classement individuel, {mode}.', { mode }));
  if (rankings && (form.recognition || form.leaderboardIndividual || form.leaderboardTeams)) employees.push(tr('Seuls les collaborateurs qui ont choisi de participer apparaissent : les autres gardent leurs points pour eux.'));

  const managers = form.managerNames
    ? [tr('Tout ce que voient les collaborateurs.'), tr('En plus : le nom des participants, avec le niveau, les points et les badges de chacun (liste et fiche employé). Chaque collaborateur en est informé.')]
    : [tr('Exactement ce que voient les collaborateurs, pas de noms en plus.')];
  return { active: true, employees, managers, never };
}

/** What deserves a second look before saving: a change that shows more about people, or switches the whole league off. Empty when nothing sensitive changed. */
export function sensitiveLeagueChanges(before: GamificationSettings, after: GamificationSettings): string[] {
  const lines: string[] = [];
  if (!before.managerNames && after.managerNames) lines.push(tr('Les managers voient le nom des participants, avec le niveau, les points et les badges de chacun. Chaque collaborateur en est informé sur sa page Cyber League et dans « Mon espace ».'));
  if (!before.leaderboardIndividual && after.leaderboardIndividual) lines.push(tr('Un classement individuel devient visible, protégé par le mode d’affichage choisi.'));
  const order: DisplayMode[] = ['ANONYMOUS', 'INITIALS', 'NAMES'];
  if (order.indexOf(after.displayMode) > order.indexOf(before.displayMode)) lines.push(tr('Les participants apparaissent désormais {mode}.', { mode: tr(MODE_SENTENCE[after.displayMode]) }));
  if (before.enabled && !after.enabled) lines.push(tr('Plus rien n’est attribué ni affiché ; l’historique reste conservé.'));
  return lines;
}
