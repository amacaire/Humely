'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { auditActionLabel, auditChangeLines, isSensitiveAction } from '../../../lib/audit-labels';
import { actorName, isAutomatic, metadataRows, targetKind } from '../../../lib/audit-view';
import { currentLocale, useT } from '../../../lib/i18n';
import { Drawer } from '../../ui/Drawer';
import { Fact, SensitiveMark } from './AuditParts';
import type { AuditEntry } from './audit-types';

/** A technical value (an identifier) with the one gesture people want from it: copy. The full value is selectable. */
function CopyValue({ value }: { value: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); } catch {
      const area = document.createElement('textarea'); area.value = value; document.body.appendChild(area); area.select(); try { document.execCommand('copy'); } finally { area.remove(); }
    }
    setDone(true); window.setTimeout(() => setDone(false), 1800);
  };
  return (
    <span className="flex items-start gap-2">
      <span className="min-w-0 flex-1 select-all break-all font-mono text-xs leading-5">{value}</span>
      <button type="button" onClick={() => void copy()} aria-label={t('Copier l’identifiant')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800">{done ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}</button>
      <span role="status" className="sr-only">{done ? t('Copié') : ''}</span>
    </span>
  );
}

/**
 * One event of the log, in full: when (to the second, local and UTC), who, what, on what, and everything the log recorded around it. Only what the entry really
 * holds is shown — a missing piece is simply absent, never replaced by a guess.
 */
export function AuditDetail({ entry, onClose }: { entry: AuditEntry | null; onClose: () => void }) {
  const t = useT();
  const locale = currentLocale();
  const when = entry ? new Date(entry.createdAt) : null;
  const lines = entry ? auditChangeLines(entry.action, entry.metadata) : [];
  const rows = entry ? metadataRows(entry.metadata) : [];
  const hasMetadata = entry ? Object.keys(entry.metadata ?? {}).length > 0 : false;

  return (
    <Drawer open={entry !== null} onClose={onClose} title={entry ? auditActionLabel(entry.action) : ''} subtitle={when ? when.toLocaleString(locale, { dateStyle: 'full', timeStyle: 'medium' }) : undefined}>
      {entry && (
        <div className="space-y-6">
          {isSensitiveAction(entry.action) && <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><SensitiveMark /><span>{t('Cette action touche aux accès, aux données ou à la sécurité de l’organisation.')}</span></p>}
          {lines.length > 0 && <ul className="space-y-1 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-900 dark:bg-slate-800/50 dark:text-slate-100">{lines.map((line) => <li key={line}>{line}</li>)}</ul>}
          <dl className="space-y-4">
            <Fact label={t('Date et heure')}>
              <span className="block">{when!.toLocaleString(locale, { dateStyle: 'long', timeStyle: 'medium' })}</span>
              <span className="block text-xs text-slate-600 dark:text-slate-400">{t('UTC : {date}', { date: entry.createdAt })}</span>
            </Fact>
            <Fact label={t('Acteur')}>
              <span className="block">{actorName(entry.actorEmail)}</span>
              {!isAutomatic(entry.actorEmail) ? null : <span className="block text-xs text-slate-600 dark:text-slate-400">{entry.actorEmail}</span>}
              <span className="block text-xs text-slate-600 dark:text-slate-400">{isAutomatic(entry.actorEmail) ? t('Événement déclenché automatiquement par la plateforme') : t('Action réalisée par un utilisateur')}</span>
            </Fact>
            <Fact label={t('Action')}>
              <span className="block">{auditActionLabel(entry.action)}</span>
              <span className="block font-mono text-xs text-slate-600 dark:text-slate-400">{entry.action}</span>
            </Fact>
            {(entry.resourceType || entry.resourceId) && (
              <Fact label={t('Cible')}>
                {entry.resourceType && <span className="block">{targetKind(entry.resourceType)}{entry.targetLabel ? ` · ${entry.targetLabel}` : ''}</span>}
                {entry.resourceId && <span className="mt-1 block"><span className="mb-0.5 block text-xs text-slate-600 dark:text-slate-400">{t('Identifiant de la ressource')}</span><CopyValue value={entry.resourceId} /></span>}
              </Fact>
            )}
            {rows.length > 0 && (
              <Fact label={t('Informations enregistrées')}>
                <span className="mt-1 block divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                  {rows.map((row) => <span key={row.key} className="flex justify-between gap-4 px-3 py-2"><span className="text-xs text-slate-600 dark:text-slate-400">{row.key}</span><span className="break-all text-right font-mono text-xs">{row.value}</span></span>)}
                </span>
              </Fact>
            )}
          </dl>
          {hasMetadata && (
            <details className="rounded-xl border border-slate-200 dark:border-slate-700">
              <summary className="min-h-10 cursor-pointer list-none px-4 py-2.5 text-sm font-semibold text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 [&::-webkit-details-marker]:hidden">{t('Voir les données brutes (JSON)')}</summary>
              <pre className="max-h-72 overflow-auto border-t border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-5 text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">{JSON.stringify(entry.metadata, null, 2)}</pre>
            </details>
          )}
        </div>
      )}
    </Drawer>
  );
}
