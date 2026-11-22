"use client";

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { AiPanel } from './AiPanel';
import { CodePanel } from './CodePanel';
import { ModePicker, type Mode } from './ModePicker';
import { VisualPanel } from './VisualPanel';
import type { Identity } from './IdentityFields';

const MODES: Mode[] = ['ai', 'visual', 'code'];

/**
 * « Nouveau modèle d’e-mail »: three ways to start, one page. The chosen way lives in the address (`?mode=`), so a link or the back button lands on the same one; the
 * name, subject, category and language are shared, so switching way never loses what was typed.
 */
export function EmailCreator() {
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get('mode');
  const mode: Mode = MODES.includes(asked as Mode) ? (asked as Mode) : 'ai';
  const [identity, setIdentity] = useState<Identity>({ name: '', subject: '', category: 'Général', language: 'fr' });
  const [attempted, setAttempted] = useState(false);
  const patch = (next: Partial<Identity>) => setIdentity((current) => ({ ...current, ...next }));
  const choose = (next: Mode) => { setAttempted(false); router.replace(`/email-templates/new?mode=${next}`, { scroll: false }); };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header>
        <Link href="/email-templates" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={15} aria-hidden />Modèles d’e-mails</Link>
        <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Nouveau modèle d’e-mail</h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-500 dark:text-slate-400">Le message que recevront les collaborateurs pendant une simulation. Choisissez comment le créer : vous pourrez toujours le retoucher ensuite.</p>
      </header>
      <ModePicker mode={mode} onChange={choose} />
      <section aria-label="Création du modèle" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 dark:border-slate-800 dark:bg-slate-900">
        {mode === 'ai' && <AiPanel key="ai" identity={identity} onIdentity={patch} attempted={attempted} onAttempt={() => setAttempted(true)} onMode={choose} />}
        {mode === 'visual' && <VisualPanel identity={identity} onIdentity={patch} attempted={attempted} onAttempt={() => setAttempted(true)} />}
        {mode === 'code' && <CodePanel identity={identity} onIdentity={patch} attempted={attempted} onAttempt={() => setAttempted(true)} />}
      </section>
    </div>
  );
}
