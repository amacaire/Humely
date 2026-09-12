export default function MarketingPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-8">
        <div className="text-xl font-semibold">PhishAware</div>
        <nav className="flex gap-6 text-sm text-slate-300">
          <a href="#features">Fonctionnalités</a>
          <a href="#security">Sécurité</a>
          <a href="#pricing">Tarifs</a>
        </nav>
        <a href="/login" className="rounded-full border border-slate-700 px-4 py-2 text-sm font-medium text-white">Connexion</a>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-20 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="mb-4 inline-flex rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.2em] text-sky-300">Human Risk Management</p>
          <h1 className="text-5xl font-semibold leading-tight tracking-tight">Tester, mesurer, former et réduire le risque humain.</h1>
          <p className="mt-6 max-w-xl text-lg text-slate-300">Une plateforme de sensibilisation au phishing pensée pour les TPE/PME et les cabinets de cybersécurité, avec des campagnes réalistes et des KPI clairs.</p>
          <div className="mt-8 flex gap-4">
            <a href="/signup" className="rounded-full bg-sky-600 px-6 py-3 font-medium text-white hover:bg-sky-500">Démarrer</a>
            <a href="#features" className="rounded-full border border-slate-700 px-6 py-3 font-medium text-slate-200">Voir les fonctionnalités</a>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <div className="rounded-2xl bg-slate-800 p-5">
            <div className="flex items-center justify-between text-sm text-slate-300">
              <span>Résistance au phishing</span>
              <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-emerald-300">+12 pts</span>
            </div>
            <div className="mt-8 space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-sm"><span>Taux de clic</span><span>11.4%</span></div>
                <div className="h-2 rounded-full bg-slate-700"><div className="h-2 w-[44%] rounded-full bg-sky-500" /></div>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-sm"><span>Taux de signalement</span><span>42.0%</span></div>
                <div className="h-2 rounded-full bg-slate-700"><div className="h-2 w-[72%] rounded-full bg-emerald-500" /></div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
