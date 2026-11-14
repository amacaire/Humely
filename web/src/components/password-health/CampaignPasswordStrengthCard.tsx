"use client";

import { KeyRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useEntitlements } from '../../lib/entitlements';
import { PasswordStrengthBadge, STRENGTH_RANK } from './PasswordStrengthBadge';

type Person = { recipientId: string; name: string; passwordStrength?: string | null };
type Result =
  | { enabled: boolean; identified: boolean; available: false; minimum: number; measured: number }
  | { enabled: boolean; identified: boolean; available: true; measured: number; distribution: { level: string; percent: number }[]; weakPercent: number; strongPercent: number };

const LEVEL_LABEL: Record<string, string> = { VERY_WEAK: 'Très faible', WEAK: 'Faible', FAIR: 'Moyenne', STRONG: 'Forte', VERY_STRONG: 'Très forte' };
const LEVEL_BAR: Record<string, string> = { VERY_WEAK: 'bg-rose-500', WEAK: 'bg-orange-500', FAIR: 'bg-amber-400', STRONG: 'bg-emerald-500', VERY_STRONG: 'bg-emerald-600' };

/**
 * Anonymous, campaign-level distribution of the strength of the values typed into the simulated login page. It is measured
 * in the person's browser; only one of five levels is ever sent, never the value, and it is never tied to a person.
 * Renders nothing when the organisation did not opt in.
 */
export function CampaignPasswordStrengthCard({ campaignId }: { campaignId: string }) {
  const { hasFeature } = useEntitlements();
  const { data } = useQuery<Result>({ queryKey: ['campaign-password-strength', campaignId], queryFn: () => apiFetch(`/campaigns/${campaignId}/report/password-strength`), retry: false, enabled: hasFeature('password.health') });
  // Identified mode: who typed what level. Needs the individual-data permission; without it the request is refused and the list stays hidden.
  const people = useQuery<{ items: Person[] }>({
    queryKey: ['campaign-password-strength-people', campaignId],
    queryFn: () => apiFetch(`/campaigns/${campaignId}/report/recipients?pageSize=100`),
    enabled: Boolean(data?.enabled && data.identified),
    retry: false,
  });
  if (!data || !data.enabled) return null;
  const measured = (people.data?.items ?? []).filter((p) => p.passwordStrength).sort((a, b) => (STRENGTH_RANK[a.passwordStrength!] ?? 9) - (STRENGTH_RANK[b.passwordStrength!] ?? 9) || a.name.localeCompare(b.name));
  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6" aria-labelledby="cps-title">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><KeyRound size={16} aria-hidden /></span>
        <h3 id="cps-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Robustesse des mots de passe saisis</h3>
      </div>
      {data.identified && measured.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Par personne <span className="font-normal text-slate-400 dark:text-slate-500">· les plus faibles d’abord, pour les accompagner</span></p>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800">
            {measured.map((p) => <li key={p.recipientId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm"><span className="min-w-0 truncate text-slate-800 dark:text-slate-200">{p.name}</span><PasswordStrengthBadge level={p.passwordStrength} /></li>)}
          </ul>
        </div>
      )}
      {data.identified && !people.isLoading && measured.length === 0 && !people.isError && (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{data.measured > 0 ? 'Les mesures existantes ont été faites avant l’activation du mode « identifié » : elles restent anonymes et ne peuvent pas être rattachées à une personne. Les prochaines saisies s’afficheront ici avec le nom.' : 'Aucune valeur mesurée pour l’instant : elles apparaissent ici dès qu’une personne saisit quelque chose dans la page de simulation.'}</p>
      )}
      {data.identified && people.isError && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">La liste par personne nécessite la permission « Voir les données individuelles ».</p>}
      {!data.available ? (
        data.identified ? null : <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Pas assez de mesures pour un résultat anonyme ({data.measured} sur {data.minimum} minimum). Les résultats s’affichent à partir de {data.minimum} personnes, pour qu’aucune ne puisse être reconnue.</p>
      ) : (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300"><span className="text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{data.weakPercent} %</span> des valeurs saisies étaient faibles ou très faibles, {data.strongPercent} % fortes ou très fortes <span className="text-slate-400 dark:text-slate-500">({data.measured} mesures)</span>.</p>
          <ul className="space-y-1.5">
            {data.distribution.map((d) => <li key={d.level} className="flex items-center gap-2 text-xs"><span className="w-20 text-slate-600 dark:text-slate-400">{LEVEL_LABEL[d.level]}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-full ${LEVEL_BAR[d.level]}`} style={{ width: `${d.percent}%` }} /></span><span className="w-9 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-300">{d.percent} %</span></li>)}
          </ul>
        </div>
      )}
      <p className="mt-4 text-[11px] leading-4 text-slate-400 dark:text-slate-500">Mesuré dans le navigateur de la personne : la valeur saisie n’est jamais envoyée ni conservée, seul un niveau parmi cinq l’est.{data.identified ? ' Ce niveau est rattaché à la personne pour permettre de l’accompagner ; il ne sert pas à la sanctionner.' : ' Aucun résultat n’est rattaché à une personne.'}</p>
    </section>
  );
}
