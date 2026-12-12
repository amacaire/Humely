'use client';

import Link from 'next/link';
import { Bell, ChevronDown, CircleHelp, LayoutDashboard, Menu, Moon, Rocket, Search, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import { HumelyLogo } from '../../brand/HumelyLogo';
import { NAV_GROUPS } from '../../nav/nav-groups';
import { TOOL_BUTTON, TOOL_ICON } from '../../nav/topbar-styles';

// The application's frame, as app/(app)/layout.tsx and nav/SidebarNav.tsx draw it for a light theme: same widths, classes, icons and labels
// (read from nav-groups.ts, so a renamed page is renamed here too). It is a picture of the frame with live links: a link goes through the
// demonstration's navigation (DemoNavigation), and the tools of the top bar say what they do instead of pretending to open.

const ROW = 'group relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none';
const REST_TEXT = 'font-medium text-slate-700 hover:bg-slate-100/70 hover:text-slate-900';
const LEAF = 'relative flex min-h-[34px] items-center gap-2 rounded-lg px-3 py-1 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none';

/** The menus shown open, as a new organisation sees them (Simulateur open on « Campagnes »); the others folded. */
function Sidebar({ current }: { current: string }) {
  const modules = NAV_GROUPS.filter((g) => g.zone === 'modules');
  const workspace = NAV_GROUPS.filter((g) => g.zone === 'workspace');
  const group = (g: (typeof NAV_GROUPS)[number]) => {
    const Icon = g.icon;
    const open = g.id === 'simulator';
    return (
      <div key={g.id}>
        <Link href={g.leaves[0].href} className={`${ROW} ${REST_TEXT}`}>
          <Icon size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-slate-400" />
          <span className="truncate">{g.label}</span>
          {g.id === 'sentinel' && <span className="shrink-0 rounded-md px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-cyan-700 ring-1 ring-inset ring-cyan-600/30">Bêta</span>}
          <ChevronDown size={14} strokeWidth={2} aria-hidden className={`ml-auto shrink-0 text-slate-400 ${open ? 'rotate-180' : ''}`} />
        </Link>
        {open && (
          <ul className="ml-[21px] mt-0.5 space-y-px border-l border-slate-200 pb-1.5 pl-2">
            {g.leaves.map((leaf) => {
              const active = leaf.href === current;
              return (
                <li key={leaf.href}>
                  <Link href={leaf.href} aria-current={active ? 'page' : undefined} className={`${LEAF} ${active ? 'bg-violet-50 font-semibold text-violet-700' : 'font-normal text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'}`}>
                    {active && <span aria-hidden className="absolute -left-[10px] bottom-1.5 top-1.5 w-[3px] rounded-full bg-violet-600" />}
                    <span className="truncate">{leaf.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };
  return (
    <>
      <div className="flex h-16 shrink-0 items-center justify-center border-b border-slate-100 px-6">
        <HumelyLogo height={38} priority />
      </div>
      <nav aria-label="Navigation principale (démonstration)" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-5 pt-4 [scrollbar-width:thin]">
        <div className="mb-7">
          <Link href="/dashboard" className={`${ROW} ${REST_TEXT}`}><LayoutDashboard size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-slate-400" /><span className="truncate">Tableau de bord</span></Link>
        </div>
        <div role="group" aria-label="Modules">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Modules</p>
          <div className="space-y-0.5">{modules.map(group)}</div>
        </div>
        <div role="group" aria-label="Équipes et suivi" className="mt-7">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Équipes et suivi</p>
          <div className="space-y-0.5">{workspace.map(group)}</div>
        </div>
      </nav>
      <nav aria-label="Configuration et aide (démonstration)" className="shrink-0 space-y-0.5 border-t border-slate-100 px-3 py-3">
        <Link href="/settings/organization" className={`${ROW} font-medium text-slate-600 hover:bg-slate-100/70 hover:text-slate-900`}><SlidersHorizontal size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-slate-400" /><span>Configuration</span></Link>
        <Link href="/help" className={`${ROW} font-medium text-slate-600 hover:bg-slate-100/70 hover:text-slate-900`}><CircleHelp size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-slate-400" /><span>Aide</span></Link>
      </nav>
      <div className="shrink-0 border-t border-slate-100 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-xs font-bold text-white">ES</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold leading-5 text-slate-900">Exemple SAS</span><span className="block text-xs leading-4 text-slate-500">Organisation</span></span>
        </div>
      </div>
    </>
  );
}

/**
 * The frame around a page of the application. `onTool` receives the name of a tool of the top bar the visitor pressed: the demonstration
 * then says what it does in the product (they are not part of the simulation module this tour shows).
 */
export function DemoShell({ current, onTool, children }: { current: string; onTool: (what: string) => void; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden h-screen w-64 flex-col border-r border-slate-200/80 bg-white lg:flex"><Sidebar current={current} /></aside>
      <div className="min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 h-16 border-b border-slate-200/70 bg-white">
          <div className="mx-auto flex h-full max-w-[1450px] items-center gap-3 px-4 md:px-8">
            <button type="button" onClick={() => onTool('le menu de navigation')} aria-label="Ouvrir le menu" className={`${TOOL_BUTTON} lg:hidden`}><Menu {...TOOL_ICON} aria-hidden /></button>
            <button type="button" onClick={() => onTool('la recherche globale')} className="hidden h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-sm text-slate-400 outline-none hover:border-slate-300 focus-visible:ring-2 focus-visible:ring-violet-400 md:flex md:max-w-xl">
              <Search size={16} aria-hidden className="shrink-0" /><span className="truncate">Rechercher une page, une fonctionnalité, un client…</span><kbd className="ml-auto rounded-md border border-slate-200 px-1.5 py-0.5 font-sans text-[11px] text-slate-500">Ctrl K</kbd>
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-1.5">
              <button type="button" onClick={() => onTool('le démarrage rapide')} className="hidden h-10 items-center gap-2 rounded-lg bg-violet-50 px-3 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-400 md:inline-flex"><Rocket size={16} aria-hidden />Démarrage rapide</button>
              <button type="button" onClick={() => onTool('le thème sombre')} aria-label="Thème" className={TOOL_BUTTON}><Moon {...TOOL_ICON} aria-hidden /></button>
              <button type="button" onClick={() => onTool('les notifications')} aria-label="Notifications" className={TOOL_BUTTON}><Bell {...TOOL_ICON} aria-hidden /></button>
              <span aria-hidden className="mx-1 hidden h-6 w-px bg-slate-200 md:block" />
              <button type="button" onClick={() => onTool('votre compte')} className="flex h-10 items-center gap-2 rounded-lg px-1.5 text-sm font-medium text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400">
                <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">CL</span>
                <span className="hidden sm:inline">Claire Lemaire</span>
                <ChevronDown size={14} aria-hidden className="hidden text-slate-400 sm:block" />
              </button>
            </div>
          </div>
        </header>
        <div className="mx-auto max-w-[1450px] px-4 py-6 md:px-8 md:py-9">{children}</div>
      </div>
    </div>
  );
}
