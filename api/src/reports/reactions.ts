// The exclusive partition of a report's sends by what the recipient did — the single definition behind the bar of the PDF and
// the web page. Pure and framework-free.
//
// Every send falls in EXACTLY ONE of the six categories below, so the counts always add up to the sends of the scope. The
// reports (the "taux de signalement") are accounted for exactly:
//     reports = reportedFirst + clickedThenReported + submittedThenReported
// and the categories say, in their own definition, whether the report came before or after the mistake. Nothing is ambiguous:
// "Signalé" never hides a click, "Clic" never hides a report.
//
// Source: `computeBehaviorBreakdown` (campaigns/campaign-funnel.ts: exclusive, a mistake outranks a late report) refined by
// `computeReactionDetail` (the reports, split by timing). Archived reports made before the detail existed carry only the
// breakdown: they are rendered with `legacy: true` — honestly, with the categories they can support — never recomputed.

export type ReactionKey = 'REPORTED_FIRST' | 'NO_ACTION' | 'CLICKED_THEN_REPORTED' | 'CLICKED' | 'SUBMITTED_THEN_REPORTED' | 'SUBMITTED';

export type Reaction = { key: ReactionKey; label: string; definition: string; count: number };
export type ReactionPartition = { total: number; legacy: boolean; categories: Reaction[]; reportsFromDetail: number | null };

type Breakdown = Record<string, number | undefined>;
type Detail = { reportedFirst: number; reportedAfterClick: number; reportedAfterSubmit: number };

/** Order of the bar: from the best outcome to the worst. */
export const REACTION_ORDER: ReactionKey[] = ['REPORTED_FIRST', 'NO_ACTION', 'CLICKED_THEN_REPORTED', 'CLICKED', 'SUBMITTED_THEN_REPORTED', 'SUBMITTED'];

const TEXT: Record<ReactionKey, { label: string; definition: string }> = {
  REPORTED_FIRST: { label: 'Signalé avant tout clic', definition: 'Le premier signalement précède toute visite de la page, tout clic et toute saisie.' },
  NO_ACTION: { label: 'Aucune action constatée', definition: 'Ni clic, ni visite, ni saisie, ni signalement enregistrés. L’e-mail a pu être ouvert ou non : l’ouverture est un indicateur peu fiable, elle ne départage pas cette catégorie.' },
  CLICKED_THEN_REPORTED: { label: 'Clic ou visite, puis signalement', definition: 'Clic sur le lien ou visite de la page, sans saisie, suivi d’un signalement.' },
  CLICKED: { label: 'Clic ou visite, sans signalement', definition: 'Clic sur le lien ou visite de la page, sans saisie et sans signalement enregistré.' },
  SUBMITTED_THEN_REPORTED: { label: 'Saisie, puis signalement', definition: 'Formulaire de la page de simulation validé, suivi d’un signalement.' },
  SUBMITTED: { label: 'Saisie, sans signalement', definition: 'Formulaire de la page de simulation validé, sans signalement enregistré.' },
};

const n = (value: number | undefined) => (Number.isFinite(value) && (value as number) > 0 ? Math.round(value as number) : 0);

/** `detail` absent (archive from before it existed): the categories the old breakdown supports, flagged `legacy`. */
export function reactionPartitionOf(breakdown: Breakdown | null | undefined, detail: Detail | null | undefined): ReactionPartition | null {
  if (!breakdown) return null;
  const reportedFirst = n(breakdown.REPORTED);
  const noAction = n(breakdown.IGNORED) + n(breakdown.OPENED_ONLY);
  const clicked = n(breakdown.CLICKED_OR_VISITED);
  const submitted = n(breakdown.SUBMITTED);
  const total = reportedFirst + noAction + clicked + submitted;
  if (total === 0) return null;

  const make = (key: ReactionKey, count: number, legacyLabel?: { label: string; definition: string }): Reaction => ({ key, ...(legacyLabel ?? TEXT[key]), count });

  if (!detail) {
    return {
      total, legacy: true, reportsFromDetail: null,
      categories: [
        make('REPORTED_FIRST', reportedFirst),
        make('NO_ACTION', noAction),
        make('CLICKED', clicked, { label: 'Clic ou visite', definition: 'Clic sur le lien ou visite de la page, sans saisie. Rapport archivé avant la distinction : un signalement ultérieur n’y est pas séparé.' }),
        make('SUBMITTED', submitted, { label: 'Saisie d’identifiants', definition: 'Formulaire de la page de simulation validé. Rapport archivé avant la distinction : un signalement ultérieur n’y est pas séparé.' }),
      ],
    };
  }

  // The detail splits reports INSIDE the click and submission buckets; it can never be larger than the bucket it comes from.
  const afterClick = Math.min(n(detail.reportedAfterClick), clicked);
  const afterSubmit = Math.min(n(detail.reportedAfterSubmit), submitted);
  return {
    total, legacy: false, reportsFromDetail: n(detail.reportedFirst) + n(detail.reportedAfterClick) + n(detail.reportedAfterSubmit),
    categories: [
      make('REPORTED_FIRST', reportedFirst),
      make('NO_ACTION', noAction),
      make('CLICKED_THEN_REPORTED', afterClick),
      make('CLICKED', clicked - afterClick),
      make('SUBMITTED_THEN_REPORTED', afterSubmit),
      make('SUBMITTED', submitted - afterSubmit),
    ],
  };
}

/** True when the categories add up to the sends — the property the reports' tests lock in. */
export const partitionIsExclusive = (p: ReactionPartition) => p.categories.reduce((sum, c) => sum + c.count, 0) === p.total;
