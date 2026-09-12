import Link from 'next/link';
import { FileText, LayoutDashboard, Settings, ShieldCheck, Sparkles, Target, Users } from 'lucide-react';

const navItems = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Campagnes', href: '/campaigns', icon: Target },
  { label: 'Employés', href: '/employees', icon: Users },
  { label: 'Formation', href: '/training', icon: Sparkles },
  { label: 'Rapports', href: '/reports', icon: FileText },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[250px] border-r border-slate-200/80 bg-white lg:flex lg:flex-col">
        <div className="flex h-[72px] items-center border-b border-slate-100 px-6">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-lg shadow-violet-500/20"><ShieldCheck size={19} className="text-white" /></span>
            <span><span className="block text-[15px] font-bold tracking-tight">Phish<span className="text-violet-600">Aware</span></span><span className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Security platform</span></span>
          </Link>
        </div>
        <div className="px-4 pt-5"><div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">PD</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">PhishAware Demo</span><span className="text-[10px] text-slate-400">Organisation</span></span><span className="text-xs text-slate-400">⌄</span></div></div>
        <nav className="mt-7 flex-1 px-3"><div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.13em] text-slate-400">Workspace</div>{navItems.map(({ label, href, icon: Icon }) => <Link key={href} href={href} className="mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-500 transition hover:bg-violet-50 hover:text-violet-700"><Icon size={17} />{label}</Link>)}<div className="my-5 border-t border-slate-100" /><Link href="/settings" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-500 hover:bg-slate-50"><Settings size={17} />Paramètres</Link></nav>
        <div className="p-4"><div className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-indigo-50 p-4"><div className="mb-2 flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white shadow-sm"><Sparkles size={14} className="text-violet-600" /></span><span className="text-xs font-bold">Conseil sécurité</span></div><p className="text-[11px] leading-5 text-slate-500">Les campagnes régulières mesurent la progression dans le temps.</p></div></div>
      </aside>
      <main className="min-w-0 lg:pl-[250px]"><header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl md:px-8"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-600">Human risk management</p><h1 className="mt-1 text-lg font-bold tracking-tight">Programme de sensibilisation</h1></div><div className="flex items-center gap-3"><Link href="/campaigns" className="hidden rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-800 sm:flex">Nouvelle campagne <span className="ml-1">→</span></Link><span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-[10px] font-bold text-white">CD</span></div></header><div className="mx-auto max-w-[1450px] px-5 py-7 md:px-8 md:py-9">{children}</div></main>
    </div>
  );
}
