const trainings = [
  { title: 'M365 — Vérification d’identité', duration: '12 min', status: 'À faire' },
  { title: 'Finance — Facture sans validation', duration: '8 min', status: 'Complété' },
  { title: 'Général — Signaux d’alerte', duration: '15 min', status: 'À faire' },
];

export default function TrainingPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-slate-900">Formation</h2>
      <div className="mt-6 space-y-4">
        {trainings.map((training) => (
          <div key={training.title} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4">
            <div>
              <p className="text-lg font-semibold text-slate-900">{training.title}</p>
              <p className="text-sm text-slate-500">{training.duration}</p>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">{training.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
