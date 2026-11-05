import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import { HumelyLogo } from '../components/brand/HumelyLogo';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] dark:bg-slate-950 px-5 py-12 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-[440px]">
        <Link href="/" aria-label="Humely, accueil" className="mb-8 flex justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <HumelyLogo height={34} priority />
        </Link>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 text-center shadow-[0_2px_24px_rgba(15,23,42,0.05)] sm:p-8">
          <div className="mx-auto -mt-2 mb-2 h-36 w-36">
            <Image src="/brand/mascot/mascot-expr-thinking.png" alt="" width={300} height={300} priority className="h-full w-full object-contain" />
          </div>
          <p className="text-sm font-bold tracking-wide text-violet-600">Erreur 404</p>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Cette page s&apos;est égarée</h1>
          <p className="mt-1.5 text-sm leading-6 text-slate-500 dark:text-slate-400">Elle a peut-être été déplacée ou n&apos;a jamais existé. Vérifiez l&apos;adresse, ou repartez de l&apos;accueil.</p>

          <Link href="/" className="group mt-7 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800">
            <ArrowLeft className="h-4 w-4 transition group-hover:-translate-x-0.5" />
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>
    </main>
  );
}
