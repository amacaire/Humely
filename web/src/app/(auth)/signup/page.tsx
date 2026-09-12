"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { apiFetch, AuthUser, storeSession } from '../../../lib/api';

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name, organizationName, email, password }),
      });
      storeSession(result);
      router.push('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Création impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f8fafc] text-slate-900">
      <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden overflow-hidden bg-[#0b1220] lg:flex">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(99,102,241,.2),transparent_30%),radial-gradient(circle_at_90%_90%,rgba(37,99,235,.18),transparent_35%)]" />
          <div className="relative z-10 flex w-full flex-col justify-between p-10 xl:p-14">
            <Link href="/" className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500"><ShieldCheck className="h-5 w-5 text-white" /></span><span className="text-[17px] font-semibold text-white">PhishAware</span></Link>
            <div className="max-w-xl">
              <span className="mb-6 inline-flex rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">Protection humaine continue</span>
              <h1 className="text-4xl font-semibold leading-tight text-white xl:text-5xl">Mesurez. Formez. Faites progresser vos équipes.</h1>
              <p className="mt-6 text-[15px] leading-7 text-slate-400">Créez votre espace et commencez à mesurer la résistance de votre organisation.</p>
              <div className="mt-9 space-y-4">{['Configuration simple', 'Simulations pédagogiques', 'Suivi de la progression'].map((item) => <div key={item} className="flex items-center gap-3 text-sm text-slate-300"><Check className="h-4 w-4 text-indigo-400" />{item}</div>)}</div>
            </div>
            <div className="text-xs text-slate-500">© 2026 PhishAware</div>
          </div>
        </section>
        <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[450px]">
            <div className="mb-10 flex justify-center lg:hidden"><Link href="/" className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600"><ShieldCheck className="h-5 w-5 text-white" /></span><span className="text-lg font-semibold">PhishAware</span></Link></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-[0_12px_40px_rgba(15,23,42,0.06)] sm:p-9">
              <h2 className="text-2xl font-semibold tracking-tight">Créez votre espace</h2>
              <p className="mt-2 text-sm text-slate-500">Commencez à améliorer la sensibilisation de votre équipe.</p>
              <form onSubmit={submit} className="mt-7 space-y-4">
                <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Votre nom" className="h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm focus:border-indigo-500 focus:outline-none" />
                <input value={email} onChange={(e) => setEmail(e.target.value)} required type="email" placeholder="Email professionnel" className="h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm focus:border-indigo-500 focus:outline-none" />
                <input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} required placeholder="Nom de l'entreprise" className="h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm focus:border-indigo-500 focus:outline-none" />
                <input value={password} onChange={(e) => setPassword(e.target.value)} required type="password" minLength={8} placeholder="Mot de passe (8 caractères min.)" className="h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm focus:border-indigo-500 focus:outline-none" />
                {error && <p className="text-sm text-rose-600">{error}</p>}
                <button disabled={loading} className="group flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#172554] text-sm font-medium text-white hover:bg-[#1e2f68] disabled:opacity-60">
                  {loading ? 'Création…' : 'Créer mon espace'}<ArrowRight className="h-4 w-4" />
                </button>
              </form>
              <div className="mt-7 border-t border-slate-100 pt-6 text-center text-sm text-slate-500">Vous avez déjà un compte ? <Link href="/login" className="font-medium text-indigo-600">Se connecter</Link></div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
