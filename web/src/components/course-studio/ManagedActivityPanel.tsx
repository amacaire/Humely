"use client";

import { ShieldCheck } from 'lucide-react';
import type { CourseItem } from '../../lib/course-content';
import { ACTIVITY_KIND_LABEL } from '../../lib/activity-library';
import { CourseItemView } from './CourseItemView';

/**
 * An interactive activity in an organisation's course. Humely designs these: the organisation moves, duplicates, previews or removes one, but does not edit its
 * inside (the server refuses it too). What the learner will live is shown here, so nothing is hidden behind the missing editor.
 */
export function ManagedActivityPanel({ item }: { item: CourseItem }) {
  return (
    <div className="p-5 sm:p-6">
      <div className="flex items-start gap-3 rounded-xl bg-violet-50 dark:bg-violet-500/10 px-4 py-3 text-sm text-violet-900 dark:text-violet-200">
        <ShieldCheck size={18} className="mt-0.5 shrink-0" aria-hidden />
        <p>
          <span className="font-semibold">{ACTIVITY_KIND_LABEL[item.type] ?? 'Activité interactive'} conçue par Humely.</span> Vous pouvez la déplacer, la dupliquer, la prévisualiser ou la supprimer. Pour en changer les valeurs, ajoutez-la de nouveau depuis « Activité interactive ».
        </p>
      </div>
      <div className="mt-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
        <CourseItemView item={item} />
      </div>
    </div>
  );
}
