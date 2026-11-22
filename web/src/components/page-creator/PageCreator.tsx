"use client";

import { ArrowLeft, Code2, LayoutGrid, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { CodePanel } from '../email-creator/CodePanel';
import type { Identity } from '../email-creator/IdentityFields';
import { ModePicker, type Mode, type ModeOption } from '../email-creator/ModePicker';
import { PageAiPanel } from './PageAiPanel';
import { PageStartPanel } from './PageStartPanel';

const MODES: Mode[] = ['ai', 'visual', 'code'];
const OPTIONS: ModeOption[] = [
  { mode: 'ai', title: 'Avec l’IA', text: 'Décrivez la page : l’IA en compose une première version à ajuster.', icon: <Sparkles size={18} aria-hidden /> },
  { mode: 'visual', title: 'Partir d’un modèle', text: 'Choisissez une mise en page prête à l’emploi, puis personnalisez-la.', icon: <LayoutGrid size={18} aria-hidden /> },
  { mode: 'code', title: 'Code HTML', text: 'Écrivez ou collez votre propre page (avancé).', icon: <Code2 size={18} aria-hidden /> },
];

/**
 * « Nouvelle page de simulation »: three ways to start, one page. The chosen way lives in the address (`?mode=`), so a link or the back button lands on the same one; the name,
 * description, category and language are shared, so switching way never loses what was typed.
 */
export function PageCreator() {
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get('mode');
  const mode: Mode = MODES.includes(asked as Mode) ? (asked as Mode) : 'ai';
  const [identity, setIdentity] = useState<Identity>({ name: '', subject: '', description: '', category: 'Général', language: 'fr' });
  const [attempted, setAttempted] = useState(false);
  const patch = (next: Partial<Identity>) => setIdentity((current) => ({ ...current, ...next }));
  const choose = (next: Mode) => { setAttempted(false); router.replace(`/page-templates/new?mode=${next}`, { scroll: false }); };
  const attempt = () => setAttempted(true);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <Link href="/page-templates" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={15} aria-hidden />Pages de simulation</Link>
        <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Nouvelle page de simulation</h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-500 dark:text-slate-400">La page qui s’affiche après un clic dans une simulation, avant la révélation pédagogique. Les formulaires y sont neutralisés : rien de ce qui y est saisi n’est lu ni enregistré.</p>
      </header>
      <ModePicker mode={mode} onChange={choose} options={OPTIONS} label="Comment voulez-vous créer cette page ?" />
      <section aria-label="Création de la page" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 dark:border-slate-800 dark:bg-slate-900">
        {mode === 'ai' && <PageAiPanel key="ai" identity={identity} onIdentity={patch} attempted={attempted} onAttempt={attempt} onMode={choose} />}
        {mode === 'visual' && <PageStartPanel identity={identity} onIdentity={patch} />}
        {mode === 'code' && <CodePanel kind="page" identity={identity} onIdentity={patch} attempted={attempted} onAttempt={attempt} />}
      </section>
    </div>
  );
}
