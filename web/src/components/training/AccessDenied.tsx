"use client";

import Link from 'next/link';
import { LockKeyhole } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { homePath } from '../../lib/home-path';
import { useT } from '../../lib/i18n';

export function AccessDenied({ message }: { message?: string }) {
  const t = useT();
  // Back to the member's own home page — the dashboard only for those who may open it (lib/home-path.ts).
  const { user } = useAuth();
  const home = homePath(user?.permissions);
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"><LockKeyhole size={20} aria-hidden /></span>
      <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">{t('Accès réservé')}</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(message ?? 'Vous n’avez pas les droits nécessaires pour voir cette page. Contactez un administrateur de votre organisation si vous en avez besoin.')}</p>
      <Link href={home} className="mt-5 inline-flex text-xs font-semibold text-violet-700 hover:underline">{home === '/dashboard' ? t('Retour au tableau de bord') : t('Retour à l’accueil')}</Link>
    </div>
  );
}
