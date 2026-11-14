import Link from 'next/link';
import { HumelyLogo } from '../brand/HumelyLogo';
import { MarketingFooter } from './MarketingFooter';

/** Layout of the legal pages: same header as the marketing site, a readable column, the shared footer. */
export function LegalPage({ title, intro, draft, children }: { title: string; intro: string; draft?: boolean; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[76rem] items-center justify-between gap-4 px-6 py-4">
          <Link href="/" aria-label="Humely, accueil"><HumelyLogo height={34} priority /></Link>
          <Link href="/" className="text-sm font-medium text-slate-600 hover:text-indigo-600">Retour au site</Link>
        </div>
      </header>
      <article className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-4 text-lg leading-8 text-slate-600">{intro}</p>
        {draft && (
          <p className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            <strong>Version provisoire.</strong> Les éléments entre crochets sont à compléter et ce texte doit être relu par un juriste ou le délégué à la protection des données avant publication.
          </p>
        )}
        <div className="mt-12 space-y-10 text-[15px] leading-7 text-slate-700 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:mb-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_a]:text-indigo-600 [&_a]:underline">
          {children}
        </div>
      </article>
      <MarketingFooter />
    </main>
  );
}

/** A placeholder to fill before publication: visible in the text, so it cannot be forgotten. */
export function Todo({ children }: { children: React.ReactNode }) {
  return <mark className="rounded bg-amber-200 px-1 text-amber-950">[{children}]</mark>;
}
