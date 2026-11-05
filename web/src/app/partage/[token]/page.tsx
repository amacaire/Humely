"use client";

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PublicApiError } from '../../../lib/api';
import { SCORE_EXPLANATION, trendWords, type PublicShare } from '../../../lib/portfolio-advanced';

const API = process.env.NEXT_PUBLIC_API_URL ?? (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:3001/api/v1` : '');
const longDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const pct = (v: number | null) => (v === null ? '—' : `${v} %`);

/** The evolution as an inline chart: one line, the points labelled in the table below (a picture is never the only way to read it). */
function Evolution({ series }: { series: PublicShare['series'] }) {
  if (series.length < 2) return null;
  const pts = [...series].reverse();
  const w = 560; const h = 120; const pad = 8;
  const xs = (i: number) => pad + (i * (w - 2 * pad)) / (pts.length - 1);
  const ys = (v: number) => h - pad - (v / 100) * (h - 2 * pad);
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Évolution du score de risque : de ${pts[0].score} à ${pts[pts.length - 1].score} sur ${pts.length} mesures`} className="h-32 w-full">
        <polyline fill="none" stroke="#6d28d9" strokeWidth="2.5" points={pts.map((p, i) => `${xs(i)},${ys(p.score)}`).join(' ')} />
        {pts.map((p, i) => <circle key={p.date} cx={xs(i)} cy={ys(p.score)} r="3.5" fill="#6d28d9" />)}
      </svg>
      <figcaption className="sr-only">Mesures : {pts.map((p) => `${longDate(p.date)} ${p.score}`).join(' ; ')}</figcaption>
    </figure>
  );
}

/** /partage/:token — the client's read-only space for its executive. No account: the link is the secret. Aggregates only. */
export default function SharedClientPage() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<{ status: 'loading' } | { status: 'ready'; view: PublicShare } | { status: 'unavailable'; message: string }>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    fetch(`${API}/public/client-share/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!alive) return;
        if (r.ok) setState({ status: 'ready', view: body as PublicShare });
        else setState({ status: 'unavailable', message: body?.message ?? 'Ce lien n’est plus valable.' });
      })
      .catch(() => alive && setState({ status: 'unavailable', message: 'Le service est momentanément indisponible. Réessayez dans un instant.' }));
    return () => { alive = false; };
  }, [token]);
  void PublicApiError;

  if (state.status === 'loading') return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><p role="status" className="text-sm text-slate-600">Chargement…</p></main>;
  if (state.status === 'unavailable') return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><div role="alert" className="max-w-md rounded-3xl border border-slate-200 bg-white p-10 text-center"><h1 className="text-lg font-bold text-slate-900">Lien indisponible</h1><p className="mt-2 text-sm leading-6 text-slate-600">{state.message}</p></div></main>;

  const v = state.view;
  const risk = v.risk && !v.risk.masked ? v.risk : null;
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:py-12">
      <meta name="robots" content="noindex, nofollow" />
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex items-center gap-4">
          {v.organization.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`${API.replace(/\/api\/v1$/, '')}/api/v1${v.organization.logoUrl}`} alt="" className="h-12 w-12 rounded-xl bg-white object-contain p-1 ring-1 ring-slate-200" />
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{v.organization.name}</h1>
            <p className="text-sm text-slate-600">Sensibilisation au phishing — vue d’ensemble{v.cabinet ? ` · fournie par ${v.cabinet.name}` : ''}</p>
          </div>
        </header>
        {v.label && <p className="text-sm font-medium text-slate-700">{v.label}</p>}

        <section aria-labelledby="risk-h" className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 id="risk-h" className="text-sm font-bold uppercase tracking-wider text-slate-600">Risque humain</h2>
          {!v.risk ? <p className="mt-3 text-sm text-slate-700">Pas encore de mesure : lancez une première simulation pour obtenir un niveau de risque.</p>
            : v.risk.masked ? <p className="mt-3 text-sm text-slate-700">Les chiffres sont masqués : l’équipe est trop petite pour en montrer sans désigner quelqu’un.</p>
            : risk && (
              <>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-3"><span className="text-5xl font-bold tabular-nums">{risk.score ?? '—'}</span><span className="text-lg font-semibold text-slate-800">{risk.levelLabel ?? ''}</span><span className="text-sm text-slate-600">{trendWords(risk.trend)}</span></p>
                <p className="mt-1 text-xs text-slate-600">{SCORE_EXPLANATION} Mesuré le {longDate(risk.calculatedOn)}, sur {risk.coverage} % de l’effectif.</p>
                {(risk.change30d !== null || risk.change90d !== null) && <p className="mt-2 text-sm text-slate-700">{risk.change30d !== null && <>Sur 30 jours : <strong>{risk.change30d > 0 ? `+${risk.change30d}` : risk.change30d} point{Math.abs(risk.change30d) > 1 ? 's' : ''}</strong> {risk.change30d < 0 ? '(amélioration)' : risk.change30d > 0 ? '(dégradation)' : ''}. </>}{risk.change90d !== null && <>Sur 90 jours : <strong>{risk.change90d > 0 ? `+${risk.change90d}` : risk.change90d} point{Math.abs(risk.change90d) > 1 ? 's' : ''}</strong>.</>}</p>}
                <Evolution series={v.series} />
              </>
            )}
          {v.benchmark && <p className="mt-3 rounded-xl bg-violet-50 px-4 py-3 text-sm font-medium text-violet-900">{v.benchmark.label}.</p>}
        </section>

        <section aria-labelledby="rates-h" className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 id="rates-h" className="text-sm font-bold uppercase tracking-wider text-slate-600">Comportements (90 jours)</h2>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
            {[['Clic sur un faux message', v.rates.click, 'plus bas = mieux'], ['Signalement', v.rates.report, 'plus haut = mieux'], ['Formations terminées', v.rates.training, 'plus haut = mieux']].map(([label, value, hint]) => (
              <div key={label as string} className="rounded-2xl bg-slate-50 px-2 py-4"><dt className="text-xs font-semibold text-slate-700">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{pct(value as number | null)}</dd><dd className="text-[11px] text-slate-600">{hint}</dd></div>
            ))}
          </dl>
        </section>

        {v.campaigns.length > 0 && (
          <section aria-labelledby="camp-h" className="rounded-3xl border border-slate-200 bg-white p-6">
            <h2 id="camp-h" className="text-sm font-bold uppercase tracking-wider text-slate-600">Dernières simulations terminées</h2>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">{v.campaigns.map((c, i) => <li key={`${c.name}-${i}`} className="flex flex-wrap justify-between gap-2 py-2"><span className="font-medium">{c.name}</span><span className="text-slate-600">{c.completedAt ? longDate(c.completedAt) : ''}</span></li>)}</ul>
          </section>
        )}
        <footer className="pb-6 text-center text-xs text-slate-600">Vue en lecture seule, sans donnée individuelle. Ce lien expire le {longDate(v.expiresAt)}.</footer>
      </div>
    </main>
  );
}
