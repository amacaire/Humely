"use client";

import { Users } from 'lucide-react';
import { RadioList, Switch } from '../campaign-wizard/ui';
import { StepRecipients } from '../campaign-wizard/StepRecipients';
import type { RecipientsView, WizardEmployee, WizardGroup } from '../campaign-wizard/wizard-model';
import { LockedNotice } from './StepCadence';

/**
 * Step 3 — who is concerned. Everyone, or a choice of groups and people (the campaign form's own picker: same list, same live total, same "via groupe" reading). The risk filter lives
 * here, with the audience it narrows. And one sentence keeps two notions apart for good: targeted people are the ones chosen here; those who actually receive a course each cycle
 * are decided by the programme's rules.
 */
export function StepWho({
  audienceType, onAudienceType, locked, employees, groups, loading, failed, onRetry, groupIds, employeeIds, view, showMissing, onToggleGroup, onToggleEmployee, onSelectEmployees, onClearEmployees, riskFocus, onRiskFocus,
}: {
  audienceType: 'ALL_EMPLOYEES' | 'SELECTION';
  onAudienceType: (value: 'ALL_EMPLOYEES' | 'SELECTION') => void;
  locked: boolean;
  employees: WizardEmployee[];
  groups: WizardGroup[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  groupIds: string[];
  employeeIds: string[];
  view: RecipientsView;
  showMissing: boolean;
  onToggleGroup: (id: string) => void;
  onToggleEmployee: (id: string) => void;
  onSelectEmployees: (ids: string[]) => void;
  onClearEmployees: () => void;
  riskFocus: boolean;
  onRiskFocus: (value: boolean) => void;
}) {
  return (
    <div className="space-y-6">
      {locked && <LockedNotice />}
      <fieldset disabled={locked} className={`min-w-0 space-y-6 border-0 p-0 ${locked ? 'opacity-60' : ''}`}>
        <RadioList
          label="Qui est concerné par le programme"
          value={audienceType}
          onChange={onAudienceType}
          options={[
            { value: 'ALL_EMPLOYEES', title: 'Tout le personnel', text: 'Chaque cycle concerne toutes les personnes actives.', icon: <Users size={16} aria-hidden className="text-slate-400" /> },
            { value: 'SELECTION', title: 'Groupes et personnes', text: 'Vous choisissez précisément qui est concerné.' },
          ]}
        />
        {audienceType === 'ALL_EMPLOYEES' && !loading && !failed && employees.length > 0 && (
          <p aria-live="polite" className="text-sm leading-5 text-slate-500 dark:text-slate-400">Aujourd’hui, cela représente <span className="font-semibold text-slate-800 dark:text-slate-200">{employees.length} {employees.length > 1 ? 'personnes actives' : 'personne active'}</span>. Les nouvelles arrivées sont concernées dès leur arrivée.</p>
        )}
        {audienceType === 'SELECTION' && (
          <StepRecipients
            employees={employees}
            groups={groups}
            loading={loading}
            failed={failed}
            onRetry={onRetry}
            groupIds={groupIds}
            employeeIds={employeeIds}
            view={view}
            limit={null}
            issue={showMissing ? 'recipients-missing' : null}
            onToggleGroup={onToggleGroup}
            onToggleEmployee={onToggleEmployee}
            onSelectEmployees={onSelectEmployees}
            onClearEmployees={onClearEmployees}
          />
        )}

        <div className="border-t border-slate-100 pt-6 dark:border-slate-800">
          <Switch
            checked={riskFocus}
            onChange={onRiskFocus}
            label="Se limiter aux personnes à risque"
            hint="Chaque cycle ne vise que les personnes dont le niveau de risque humain est élevé, et celles qui ne sont pas encore mesurées. Les autres ne reçoivent rien. Le niveau de chacun n’est pas affiché ici : le nombre de personnes réellement visées peut donc être inférieur à la sélection."
          />
        </div>
      </fieldset>
      <p role="note" className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">Cette sélection dit qui est <span className="font-semibold text-slate-800 dark:text-slate-100">ciblé</span>. Qui reçoit réellement une formation à chaque cycle dépend des règles du programme (plafond, formations déjà réussies…) : une personne ciblée peut ne rien recevoir.</p>
    </div>
  );
}
