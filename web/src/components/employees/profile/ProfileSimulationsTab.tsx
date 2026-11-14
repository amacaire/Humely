"use client";

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { ToneChip } from '../LearningCell';

type Campaign = { campaignId: string; campaignName: string; status: string; sentAt: string | null };

const STATUS: Record<string, { label: string; tone: 'muted' | 'info' | 'warning' | 'success' | 'danger' }> = {
  PENDING: { label: 'En attente', tone: 'muted' }, SENT: { label: 'Envoyé', tone: 'muted' }, DELIVERED: { label: 'Délivré', tone: 'muted' }, OPENED: { label: 'Ouvert', tone: 'info' },
  CLICKED: { label: 'A cliqué', tone: 'warning' }, REPORTED: { label: 'A signalé', tone: 'success' }, FAILED: { label: 'Échec d’envoi', tone: 'danger' },
};
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** The simulations this person received. Shown only to a member who may read campaign results (employees.view alone gives no outcomes). */
export function ProfileSimulationsTab({ campaigns, canSeeRisk, employeeId }: { campaigns: Campaign[]; canSeeRisk: boolean; employeeId: string }) {
  const reported = campaigns.filter((c) => c.status === 'REPORTED').length;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900" aria-label="Simulations reçues">
        {campaigns.length === 0 ? <p className="p-6 text-sm text-slate-500 dark:text-slate-400">Cette personne n’a reçu aucune simulation pour le moment.</p> : (
          <>
            <p className="border-b border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">{campaigns.length} simulation{campaigns.length > 1 ? 's' : ''} reçue{campaigns.length > 1 ? 's' : ''}{reported > 0 ? ` · ${reported} signalée${reported > 1 ? 's' : ''}` : ''}</p>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {campaigns.map((c) => {
                const s = STATUS[c.status] ?? { label: c.status, tone: 'muted' as const };
                return (
                  <li key={c.campaignId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <Link href={`/campaigns/${c.campaignId}`} className="min-w-0 truncate text-sm font-medium text-slate-800 hover:text-violet-700 dark:text-slate-200 dark:hover:text-violet-300">{c.campaignName}</Link>
                    <span className="flex shrink-0 items-center gap-3 text-xs text-slate-500 dark:text-slate-400"><span>{day(c.sentAt)}</span><ToneChip tone={s.tone}>{s.label}</ToneChip></span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      {canSeeRisk && (
        <Link href={`/risk/employees/${employeeId}`} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 text-sm font-semibold text-slate-800 hover:border-violet-300 hover:text-violet-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-violet-300"><span className="flex items-center gap-2"><Sparkles size={15} className="text-violet-600" aria-hidden />Voir le profil de risque humain</span><span aria-hidden>→</span></Link>
      )}
    </div>
  );
}
