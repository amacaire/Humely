import Link from 'next/link';
import { useT } from '../../lib/i18n';

/** Members and roles are one subject ("qui a accès, avec quels droits") — two tabs of one page,
 * not two unrelated settings entries. */
export function AccessTabs({ current }: { current: 'members' | 'roles' }) {
  const t = useT();
  const tab = (key: 'members' | 'roles', href: string, label: string) => (
    <Link href={href} aria-current={current === key ? 'page' : undefined} className={`border-b-2 px-1 pb-2.5 text-sm font-semibold ${current === key ? 'border-violet-600 text-slate-900 dark:text-slate-100' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>{label}</Link>
  );
  return (
    <nav className="flex gap-6 border-b border-slate-200 dark:border-slate-800" aria-label={t('Accès')}>
      {tab('members', '/settings/organization/users', t('Membres'))}
      {tab('roles', '/settings/organization/custom-roles', t('Rôles'))}
    </nav>
  );
}
