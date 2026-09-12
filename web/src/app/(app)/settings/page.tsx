export default function SettingsPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-slate-900">Paramètres</h2>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-sm font-medium text-slate-500">Organisation</p>
          <p className="mt-2 text-lg font-semibold">Acme Consulting</p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-sm font-medium text-slate-500">Domaine email</p>
          <p className="mt-2 text-lg font-semibold">example.com</p>
        </div>
      </div>
    </div>
  );
}
