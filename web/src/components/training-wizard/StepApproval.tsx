"use client";

import { Problem, Switch } from '../campaign-wizard/ui';

type Mode = 'MANUAL_APPROVAL' | 'AUTOMATIC';

function ModeCard({ checked, disabled, onSelect, title, tag, rows, note, name }: { checked: boolean; disabled?: boolean; onSelect: () => void; title: string; tag?: string; rows: Array<[string, string]>; note?: string; name: string }) {
  return (
    <label className={`flex h-full flex-col rounded-2xl border p-5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 motion-reduce:transition-none ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${checked ? 'border-violet-400 bg-violet-50/70 dark:border-violet-500/60 dark:bg-violet-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'}`}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onSelect} className="peer sr-only" />
      <span className="flex items-start gap-3">
        <span aria-hidden className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? 'border-violet-600' : 'border-slate-300 dark:border-slate-600'}`}>{checked && <span className="size-2.5 rounded-full bg-violet-600" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-slate-950 dark:text-slate-100">{title}</span>
          {tag && <span className="mt-0.5 block text-xs font-medium text-slate-500 dark:text-slate-400">{tag}</span>}
        </span>
      </span>
      <dl className="mt-4 space-y-3 text-sm">
        {rows.map(([label, value]) => (
          <div key={label}><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 leading-5 text-slate-800 dark:text-slate-200">{value}</dd></div>
        ))}
      </dl>
      {note && <p className="mt-4 text-sm font-medium leading-5 text-slate-500 dark:text-slate-400">{note}</p>}
    </label>
  );
}

/**
 * Step 6 — who decides. The two ways a cycle can start are set side by side, row against row, so the difference is read rather than interpreted: what Humely does at each cycle, what the
 * administrator does, what happens when nobody answers. The automatic one asks for an explicit acknowledgement (and is the owner's to give). The new-hires option belongs to it alone.
 */
export function StepApproval({ mode, onMode, canAutomate, approvalLocked, ackRequired, acknowledged, onAcknowledged, welcomeNewHires, onWelcomeNewHires, showMissing }: {
  mode: Mode;
  onMode: (value: Mode) => void;
  canAutomate: boolean;
  approvalLocked: boolean;
  /** The acknowledgement is asked only when the programme becomes automatic. */
  ackRequired: boolean;
  acknowledged: boolean;
  onAcknowledged: (value: boolean) => void;
  welcomeNewHires: boolean;
  onWelcomeNewHires: (value: boolean) => void;
  showMissing: boolean;
}) {
  if (approvalLocked) {
    return <p className="text-[15px] leading-6 text-slate-600 dark:text-slate-300">Validation actuelle : <span className="font-semibold text-slate-950 dark:text-slate-100">{mode === 'AUTOMATIC' ? 'attribution automatique' : 'validation avant chaque cycle'}</span>. Seul le propriétaire de l’organisation peut changer ce réglage.</p>;
  }
  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="Qui décide d’assigner les formations à chaque cycle" className="grid gap-3 lg:grid-cols-2">
        <ModeCard
          name="approval-mode"
          checked={mode === 'MANUAL_APPROVAL'}
          onSelect={() => onMode('MANUAL_APPROVAL')}
          title="Validation avant chaque cycle"
          tag="Choix par défaut"
          rows={[
            ['À chaque cycle', 'Humely prépare la liste : qui recevrait quelle formation.'],
            ['Votre action', 'Vous la validez, ou vous l’écartez.'],
            ['Sans réponse', 'Rappel après 3 jours, proposition retirée après 14 : rien n’est assigné.'],
          ]}
        />
        <ModeCard
          name="approval-mode"
          checked={mode === 'AUTOMATIC'}
          disabled={!canAutomate}
          onSelect={() => onMode('AUTOMATIC')}
          title="Attribution automatique"
          tag={canAutomate ? undefined : 'Réservé au propriétaire de l’organisation'}
          rows={[
            ['À chaque cycle', 'Humely assigne les formations et envoie les invitations.'],
            ['Votre action', 'Aucune : vous pouvez mettre le programme en pause à tout moment.'],
            ['Sans réponse', 'Sans objet : rien à valider.'],
          ]}
        />
      </div>

      {mode === 'AUTOMATIC' && (
        <>
          {ackRequired && <div className="space-y-2">
            <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 text-sm leading-5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500 ${showMissing && !acknowledged ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-200' : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200'}`}>
              <input type="checkbox" checked={acknowledged} onChange={(e) => onAcknowledged(e.target.checked)} aria-required className="mt-0.5 size-4 shrink-0 accent-violet-600" />
              <span>Je comprends que ce programme assignera des formations sans validation de ma part, à chaque cycle. Je peux le mettre en pause à tout moment.</span>
            </label>
            {showMissing && !acknowledged && <Problem>Cochez la case pour confirmer l’attribution automatique.</Problem>}
          </div>}
          <Switch checked={welcomeNewHires} onChange={onWelcomeNewHires} label="Accueillir les nouvelles recrues" hint="Quelqu’un qui rejoint l’audience après la création du programme reçoit sa première formation sans attendre le prochain cycle." />
        </>
      )}
    </div>
  );
}
