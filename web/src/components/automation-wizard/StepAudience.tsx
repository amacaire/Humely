"use client";

import { Users } from 'lucide-react';
import { RadioList } from '../campaign-wizard/ui';
import { StepRecipients } from '../campaign-wizard/StepRecipients';
import type { RecipientsView, WizardEmployee, WizardGroup } from '../campaign-wizard/wizard-model';
import { LockedNotice } from './StepRhythm';

/**
 * Step 2 — who receives the campaigns. Everyone, or a choice of groups and people: the second reuses the campaign form's own recipient picker (same list, same live count, same
 * "via groupe" reading), so the two forms ask the same question the same way.
 */
export function StepAudience({
  audienceType, onAudienceType, locked, employees, groups, loading, failed, onRetry, groupIds, employeeIds, view, showMissing, onToggleGroup, onToggleEmployee, onSelectEmployees, onClearEmployees,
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
}) {
  return (
    <div className="space-y-6">
      {locked && <LockedNotice />}
      <fieldset disabled={locked} className={`min-w-0 space-y-6 border-0 p-0 ${locked ? 'opacity-60' : ''}`}>
        <RadioList
          label="Qui reçoit les campagnes"
          value={audienceType}
          onChange={onAudienceType}
          options={[
            { value: 'ALL_EMPLOYEES', title: 'Tout le personnel', text: 'Chaque cycle concerne toutes les personnes actives.', icon: <Users size={16} aria-hidden className="text-slate-400" /> },
            { value: 'SELECTION', title: 'Groupes et personnes', text: 'Vous choisissez précisément qui est concerné.' },
          ]}
        />
        {audienceType === 'ALL_EMPLOYEES' && !loading && !failed && employees.length > 0 && (
          <p aria-live="polite" className="text-sm leading-5 text-slate-500 dark:text-slate-400">Aujourd’hui, cela représente <span className="font-semibold text-slate-800 dark:text-slate-200">{employees.length} {employees.length > 1 ? 'personnes actives' : 'personne active'}</span>.</p>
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
      </fieldset>
    </div>
  );
}
