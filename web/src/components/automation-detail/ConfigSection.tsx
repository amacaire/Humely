"use client";

import { ChevronDown, Pencil } from 'lucide-react';
import { useId, useState } from 'react';
import { audienceText, cadenceText } from '../programs/program-schedule';
import { Fact, Section, secondaryButton } from './parts';

export type ConfigProgram = {
  frequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';
  timezone: string;
  runHour?: number | null;
  audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION';
  groupName: string | null;
  audienceCount: number;
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  trainingStrategy: 'AFTER_INTERACTION' | 'ALWAYS' | 'NONE';
  sendReportEmail: boolean;
  reportRecipients: string[];
};

/** The settings, last and folded: a reader who came to follow the automation does not need them, one who wants to check how it is set up finds them in a click, and the way to change them beside. */
export function ConfigSection({ program, canEdit, onEdit }: { program: ConfigProgram; canEdit: boolean; onEdit: () => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const summary = `${cadenceText(program)} · ${audienceText(program)}`;
  return (
    <Section id="config" title="Configuration" lead={open ? 'Ce que l’automatisation fait, et pour qui.' : summary} action={canEdit ? <button type="button" onClick={onEdit} className={secondaryButton}><Pencil size={15} aria-hidden />Modifier</button> : undefined}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="flex min-h-9 items-center gap-2 rounded-lg text-sm font-semibold text-violet-700 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">
        {open ? 'Masquer les détails' : 'Afficher les détails'}
        <ChevronDown size={16} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <dl id={id} className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <Fact label="Fréquence">{cadenceText(program)}</Fact>
          <Fact label="Fuseau horaire">{program.timezone}</Fact>
          <Fact label="Audience">{audienceText(program)}</Fact>
          <Fact label="Validation des envois">{program.mode === 'AUTOMATIC' ? 'Automatique : chaque campagne part sans validation.' : 'Manuelle : vous approuvez chaque campagne avant l’envoi.'}</Fact>
          <Fact label="Formation après simulation">{program.trainingStrategy === 'NONE' ? 'Aucune formation' : 'Proposée aux personnes qui cliquent ou saisissent des informations'}</Fact>
          <Fact label="Rapport par e-mail">{program.sendReportEmail ? (program.reportRecipients.length > 0 ? program.reportRecipients.join(', ') : 'Activé, sans adresse') : 'Pas de rapport par e-mail'}</Fact>
        </dl>
      )}
    </Section>
  );
}
