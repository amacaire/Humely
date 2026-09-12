export default function SecurityPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-20 text-slate-900">
      <h1 className="text-4xl font-semibold">Sécurité et conformité</h1>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Simulation autorisée</h2>
          <p className="mt-2 text-sm text-slate-600">Tous les scénarios sont pédagogiques et sont destinés à des tests contrôlés.</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Multi-tenant</h2>
          <p className="mt-2 text-sm text-slate-600">Les données sont isolées par organisation et chaque accès est contrôlé côté backend.</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Audit</h2>
          <p className="mt-2 text-sm text-slate-600">Les actions importantes sont journalisées pour la traçabilité et la conformité.</p>
        </div>
      </div>
    </main>
  );
}
