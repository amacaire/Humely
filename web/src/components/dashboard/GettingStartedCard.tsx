import Link from 'next/link';
import { ArrowRight, BookOpen, Send } from 'lucide-react';
import { useCanOpen } from '../../lib/use-can-open';
import { useT } from '../../lib/i18n';

/** Shown instead of "À faire maintenant" while nothing has been created yet: one clear next step, plus the course option. */
export function GettingStartedCard({ canCreate }: { canCreate: boolean }) {
  const t = useT();
  const canOpen = useCanOpen();
  const canCreateCourse = canOpen('/formations/create');
  return (
    <section data-tour="dash-todo" aria-labelledby="getting-started-title" className="rounded-2xl border border-violet-200 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-violet-500/30 dark:bg-slate-900 dark:shadow-none">
      <h3 id="getting-started-title" className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('Lancez votre première campagne')}</h3>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Aucune campagne ni cours n’a encore été créé. Une simulation suffit pour voir comment vos équipes réagissent : le score de vigilance apparaît ici à la fin de la période d’observation qui suit le dernier envoi (7 jours par défaut).')}</p>
      {(canCreate || canCreateCourse) && (
        <div className="mt-5 flex flex-wrap gap-2">
          {canCreate && <Link href="/campaigns?create=1" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white shadow-md shadow-violet-600/20 hover:bg-violet-500">
            <Send size={15} aria-hidden />{t('Lancer une campagne')}<ArrowRight size={14} aria-hidden />
          </Link>}
          {canCreateCourse && <Link href="/formations/create" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:border-violet-200 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <BookOpen size={15} aria-hidden />{t('Créer un cours')}
          </Link>}
        </div>
      )}
    </section>
  );
}
