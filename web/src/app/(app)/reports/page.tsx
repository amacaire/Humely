export default function ReportsPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-slate-900">Rapports</h2>
      <p className="mt-2 text-sm text-slate-500">Suivez la progression des équipes et les performances globales.</p>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-sm text-slate-500">Progression</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">+18%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-sm text-slate-500">Satisfaction</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">87%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-sm text-slate-500">Signalements</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">42%</p>
        </div>
      </div>
    </div>
  );
}
