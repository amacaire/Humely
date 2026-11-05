"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, CircleDashed, Copy, Download, Info } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { NoticeView, noticeText, noticeWordBlob } from '../../../../components/league/NoticeView';
import { SubscriptionRequiredNotice, isSubscriptionRequired } from '../../../../components/billing/SubscriptionRequiredNotice';
import { useAuth } from '../../../../lib/auth-context';
import { leagueToolsApi } from '../../../../lib/gamification-api';
import type { ComplianceItem, ComplianceRecord, Notice } from '../../../../lib/gamification-types';
import { useToast } from '../../../../lib/toast-context';

const STATUS_ICON = { OK: CheckCircle2, TODO: CircleDashed, INFO: Info } as const;
const STATUS_TONE = { OK: 'text-emerald-600', TODO: 'text-amber-600', INFO: 'text-slate-400' } as const;
const STATUS_LABEL = { OK: 'En place', TODO: 'À faire', INFO: 'À rappeler' } as const;

function download(notice: Notice, file: string) {
  const url = URL.createObjectURL(noticeWordBlob(notice));
  const a = document.createElement('a');
  a.href = url;
  a.download = file;
  a.click();
  URL.revokeObjectURL(url);
}

function Item({ item }: { item: ComplianceItem }) {
  const Icon = STATUS_ICON[item.status];
  return (
    <li className="flex gap-3 py-3">
      <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${STATUS_TONE[item.status]}`} />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.label} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">{STATUS_LABEL[item.status]} · {item.owner === 'PRODUCT' ? 'garanti par Humely' : 'à la charge de votre organisation'}</span></p>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{item.detail}</p>
        {item.reference && <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">{item.reference}</p>}
      </div>
    </li>
  );
}

/** Cyber League "conforme France": what the product guarantees, what the organisation must do, and the notices to adapt. */
export default function LeagueCompliancePage() {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const kit = useQuery({ queryKey: ['gamification', 'compliance'], queryFn: leagueToolsApi.compliance, retry: (n, e) => !isSubscriptionRequired(e) && n < 2 });
  const [draft, setDraft] = useState<ComplianceRecord | null>(null);
  const [tab, setTab] = useState<'employees' | 'cse'>('employees');
  const save = useMutation({
    mutationFn: (record: ComplianceRecord) => leagueToolsApi.saveCompliance(record),
    onSuccess: (data) => { queryClient.setQueryData(['gamification', 'compliance'], data); setDraft(null); toast.success('Dates enregistrées.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Enregistrement impossible'),
  });

  if (kit.isError && isSubscriptionRequired(kit.error)) return <div className="mx-auto max-w-3xl"><SubscriptionRequiredNotice feature="la Cyber League" canManage={canEdit} /></div>;
  if (kit.isError) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">Impossible de charger le kit de conformité.</p>;
  const data = kit.data;
  if (!data) return <div role="status" className="mx-auto h-64 max-w-4xl animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>;
  const record = draft ?? data.record;
  const notice = tab === 'employees' ? data.notices.employees : data.notices.cse;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/gamification" className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700 hover:underline"><ArrowLeft size={15} aria-hidden />Cyber League</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Conformité France</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">Une gamification compatible avec le droit du travail : volontariat réel, visibilité des managers déclarée, données minimisées. Ce qui reste à votre charge : informer vos salariés et, le cas échéant, votre CSE — avec les notes ci-dessous, générées à partir de vos réglages actuels.</p>
      </div>

      {!data.applicable && (
        <p role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Votre organisation n’est pas déclarée en France (Paramètres → Général → Pays) : les références au Code du travail et au CSE ci-dessous ne s’appliquent pas telles quelles. Les principes (volontariat, information préalable, minimisation) restent utiles ; adaptez les notes au droit applicable avec votre DPO.</p>
      )}

      <section aria-labelledby="compliance-checklist" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 id="compliance-checklist" className="text-base font-bold text-slate-900 dark:text-slate-100">Points de contrôle</h3>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">{data.checklist.map((item) => <Item key={item.key} item={item} />)}</ul>
      </section>

      <section aria-labelledby="compliance-dates" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 id="compliance-dates" className="text-base font-bold text-slate-900 dark:text-slate-100">Information réalisée</h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Déclaratif : ces dates sont celles que votre organisation indique, conservées au journal d’audit.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="c-emp" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Salariés informés le</label>
            <input id="c-emp" type="date" disabled={!canEdit} value={record.employeesInformedAt ?? ''} onChange={(e) => setDraft({ ...record, employeesInformedAt: e.target.value || undefined })} className="mt-1 min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label htmlFor="c-cse" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">CSE informé et consulté le</label>
            <input id="c-cse" type="date" disabled={!canEdit || record.cseNotApplicable === true} value={record.cseInformedAt ?? ''} onChange={(e) => setDraft({ ...record, cseInformedAt: e.target.value || undefined })} className="mt-1 min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950" />
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400"><input type="checkbox" disabled={!canEdit} checked={record.cseNotApplicable === true} onChange={(e) => setDraft({ ...record, cseNotApplicable: e.target.checked || undefined, ...(e.target.checked ? { cseInformedAt: undefined } : {}) })} />Pas de CSE à consulter (moins de 50 salariés ou pas de CSE élu)</label>
          </div>
        </div>
        {canEdit && draft && (
          <div className="mt-4 flex gap-2">
            <button type="button" disabled={save.isPending} onClick={() => save.mutate(record)} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600">Enregistrer</button>
            <button type="button" onClick={() => setDraft(null)} className="min-h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">Annuler</button>
          </div>
        )}
      </section>

      <section aria-labelledby="compliance-notices" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="compliance-notices" className="text-base font-bold text-slate-900 dark:text-slate-100">Modèles de notes d’information</h3>
          <div role="tablist" aria-label="Destinataire" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(['employees', 'cse'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${tab === t ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>{t === 'employees' ? 'Salariés' : 'CSE'}</button>)}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => download(notice, tab === 'employees' ? 'note-information-salaries-cyber-league.doc' : 'note-cse-cyber-league.doc')} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600"><Download size={15} aria-hidden />Télécharger (Word)</button>
          <button type="button" onClick={() => { void navigator.clipboard.writeText(noticeText(notice)).then(() => toast.success('Texte copié.'), () => toast.error('Copie impossible')); }} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Copy size={15} aria-hidden />Copier le texte</button>
        </div>
        <div className="mt-5" role="tabpanel"><NoticeView notice={notice} headingLevel={3} /></div>
        {tab === 'employees' && <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Cette note est aussi consultable par chaque collaborateur depuis sa page Cyber League (« Vos données et vos droits »).</p>}
      </section>
    </div>
  );
}
