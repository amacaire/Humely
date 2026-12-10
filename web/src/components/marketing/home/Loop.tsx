import { LOOP_STEPS } from './content';

/**
 * "Comment ça marche": the Humely loop as a circuit.
 *
 * - The circuit (a rounded square, not a circle with arrows) carries the four steps on its sides. A pulse travels it
 *   as the visitor scrolls; the last quarter, back to Repérer, is a distinct amber arc ("la mesure prépare la suite").
 * - At its centre, a small preview shows what concretely happens at the step being read: what the measure shows, the
 *   simulated message, the assigned course, what keeps the reflex alive, and what the next simulation will target.
 *   The previews reuse what the application shows (the "PipeCRM" scenario, a library course, the risk themes); they
 *   are illustrations, and the caption says the diagram is a principle.
 *
 * The markup is the resting state and reads on its own (no script, reduced motion: the first preview). HomeMotion
 * drives it: scrubbed by the scroll on a sticky stage on desktop, played once as a short sequence on a phone.
 */

/* The circuit: a rounded square, drawn clockwise from the top centre so each step sits at a quarter. */
const TRACK = 'M 320 70 H 420 A 150 150 0 0 1 570 220 V 420 A 150 150 0 0 1 420 570 H 220 A 150 150 0 0 1 70 420 V 220 A 150 150 0 0 1 220 70 Z';
/* The return quarter, Sensibilisation → Repérer, and the inner path its sentence runs along. */
const RETURN = 'M 70 320 V 220 A 150 150 0 0 1 220 70 H 320';
const RETURN_TEXT = 'M 96 332 V 220 A 124 124 0 0 1 220 96 H 340';

const STATIONS = [
  { x: 320, y: 70, lx: 320, ly: 34, anchor: 'middle' as const },
  { x: 570, y: 320, lx: 600, ly: 327, anchor: 'start' as const },
  { x: 320, y: 570, lx: 320, ly: 620, anchor: 'middle' as const },
  { x: 70, y: 320, lx: 40, ly: 327, anchor: 'end' as const },
];

export function Loop() {
  return (
    <section id="boucle" data-loop aria-labelledby="boucle-titre" className="relative scroll-mt-20 bg-ink text-white">
      <span id="plateforme" className="absolute -top-20" aria-hidden />
      <div data-lp-sticky className="hm-lp-sticky">
        <div className="mx-auto grid h-full max-w-[78rem] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:grid-rows-[auto_auto] lg:content-center lg:gap-x-10 lg:gap-y-0 lg:py-0">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:self-end">
            <p className="hm-eyebrow text-mist"><span className="text-white/40">—</span> Comment ça marche</p>
            <h2 id="boucle-titre" data-split className="hm-h2 hm-h2--md mt-5 text-white"><span className="block max-w-[15ch]">La vigilance ne s’apprend pas une fois.</span><span className="block text-[#c4b5fd]">Elle s’entretient.</span></h2>
            <p data-up className="mt-6 max-w-[44ch] text-lg leading-8 text-mist">Chaque simulation montre où en sont vos équipes et décide de la formation à suivre. La suivante mesure ce qui a changé.</p>
          </div>

          <figure className="m-0 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
            <div className="relative mx-auto max-w-[640px]">
            <svg data-lp-svg viewBox="-150 0 940 660" className="block h-auto w-full overflow-visible" role="img" aria-labelledby="boucle-schema">
              <title id="boucle-schema">La boucle Humely : Repérer, Simuler, Renforcer, Ancrer, puis retour à Repérer. Au centre, un aperçu de ce qui se passe à chaque étape. Schéma de principe.</title>

              {/* The circuit at rest, its progress, and the return quarter. */}
              <path d={TRACK} fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth="2" />
              <path data-lp-track d={TRACK} fill="none" stroke="#a78bfa" strokeWidth="2.5" strokeLinecap="round" pathLength={1} className="hm-draw" />
              <path data-lp-return d={RETURN} fill="none" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" pathLength={1} className="hm-draw" />
              <path id="hm-lp-return-text" d={RETURN_TEXT} fill="none" stroke="none" />
              <text data-lp-return-label className="hm-lp-retext fill-[#fcd34d] font-mono text-[12.5px] uppercase tracking-[0.18em] max-lg:text-[18px] max-lg:tracking-[0.06em]">
                <textPath href="#hm-lp-return-text" startOffset="3%">La mesure prépare la suite</textPath>
              </text>

              {/* The four steps on the circuit. */}
              {LOOP_STEPS.slice(0, 4).map((s, i) => {
                const st = STATIONS[i];
                return (
                  <g key={s.key} data-lp-station={i} className="hm-lp-station">
                    <circle cx={st.x} cy={st.y} r="13" fill="#100e2b" />
                    <circle cx={st.x} cy={st.y} r="6" className="hm-lp-node" />
                    <text x={st.lx} y={st.ly - 22} textAnchor={st.anchor} className={`hm-knock hm-lp-idx fill-[#aeaad0] font-mono text-[13px] tracking-[0.16em] ${i % 2 ? 'hm-lp-side' : ''}`}>{s.index}</text>
                    <text x={st.lx} y={st.ly + 4} textAnchor={st.anchor} className={`hm-knock hm-lp-name fill-white text-[22px] font-semibold tracking-tight max-lg:text-[30px] ${i % 2 ? 'hm-lp-side' : ''}`}>{s.title}</text>
                    {i % 2 === 1 && (
                      <text aria-hidden x={i === 1 ? 604 : 36} y={320} textAnchor="middle" transform={`rotate(${i === 1 ? 90 : -90} ${i === 1 ? 604 : 36} 320)`} className="hm-knock hm-lp-v fill-white font-semibold tracking-tight">{s.title}</text>
                    )}
                  </g>
                );
              })}

              {/* The pulse that runs the circuit (placed by HomeMotion; rests on Repérer). */}
              <g data-lp-pulse transform="translate(320 70)" opacity="0">
                <circle r="11" fill="#7c3aed" opacity="0.35" />
                <circle r="5.5" fill="#fff" />
              </g>
            </svg>
            <LoopPreviews />
            </div>
            <figcaption className="mt-6 text-center text-[13px] leading-5 text-mist/90 lg:mt-3">
              Avec l’offre Pro, la boucle tourne seule : formations, relances et simulations suivantes s’enchaînent selon vos réglages.
            </figcaption>
          </figure>

          <div className="min-w-0 lg:col-start-1 lg:row-start-2 lg:self-start">
            <ol data-lp-steps className="hm-lp-steps space-y-8 lg:mt-12">
              {LOOP_STEPS.map((s, i) => (
                <li key={s.key} data-lp-step={i} className="hm-lp-step grid grid-cols-[2.75rem_1fr] gap-x-3">
                  <span className="pt-1.5 font-mono text-sm text-white/40">{s.index}</span>
                  <div>
                    <h3 className="text-2xl font-semibold tracking-tight text-white">{s.title}</h3>
                    <p className="mt-2 max-w-[42ch] leading-7 text-mist">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

        </div>
      </div>
    </section>
  );
}

/* ---------------- The preview at the centre of the circuit, one per moment ---------------- */

function Card({ i, tone, eyebrow, children }: { i: number; tone: string; eyebrow: string; children: React.ReactNode }) {
  return (
    <div data-lp-card={i} className={`absolute inset-0 flex flex-col justify-center ${i === 0 ? '' : 'opacity-0'}`}>
      <div className="rounded-2xl bg-white p-4 text-left text-ink shadow-[0_24px_50px_-20px_rgba(0,0,0,0.6)] sm:p-5">
        <p className={`font-mono text-[10px] uppercase tracking-[0.14em] ${tone}`}>{eyebrow}</p>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

function Bar({ label, value, tone, tag, tagTone }: { label: string; value: number; tone: string; tag: string; tagTone: string }) {
  return (
    <div>
      <p className="flex items-baseline justify-between gap-2 text-[12.5px] font-semibold leading-tight">{label}<span className={`shrink-0 text-[11px] font-semibold ${tagTone}`}>{tag}</span></p>
      <span className="mt-1.5 block h-1.5 rounded-full bg-slate-100"><span className={`block h-1.5 rounded-full ${tone}`} style={{ width: `${value}%` }} /></span>
    </div>
  );
}

function Line({ children }: { children: React.ReactNode }) {
  return <p className="flex items-start gap-2 text-[12.5px] leading-snug text-slate-700"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-violet-500" />{children}</p>;
}

function LoopPreviews() {
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-[48.5%] h-[44%] w-[56%] -translate-x-1/2 -translate-y-1/2 lg:w-[40%]">
      <Card i={0} tone="text-amber-700" eyebrow="Ce que la mesure montre">
        <div className="space-y-3">
          <Bar label="Signaler les menaces" value={22} tone="bg-amber-400" tag="À renforcer" tagTone="text-amber-700" />
          <Bar label="Protéger ses identifiants" value={75} tone="bg-emerald-500" tag="Solide" tagTone="text-emerald-700" />
        </div>
      </Card>
      <Card i={1} tone="text-rose-600" eyebrow="Le faux message envoyé">
        <p className="flex items-center gap-2 text-[12px] font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#a0522d] text-[11px] text-white">P</span>PipeCRM — Notifications</p>
        <p className="mt-2 text-[13px] font-semibold leading-snug">Opportunité mise à jour</p>
        <span className="mt-3 inline-flex rounded-md bg-[#4f46e5] px-3 py-1.5 text-[11px] font-semibold text-white">Voir les modifications</span>
      </Card>
      <Card i={2} tone="text-sky-700" eyebrow="La formation assignée">
        <p className="text-[13px] font-semibold leading-snug">Bien réagir face à un email suspect</p>
        <p className="mt-1 text-[11.5px] text-slate-500">4 min · à ceux qui ont cliqué</p>
        <span className="mt-3 block h-1.5 rounded-full bg-slate-100"><span data-lp-progress className="block h-1.5 w-3/5 rounded-full bg-sky-500" /></span>
      </Card>
      <Card i={3} tone="text-violet-700" eyebrow="Dans la durée">
        <div className="space-y-2">
          <Line>Rappel à ceux qui n’ont pas terminé</Line>
          <Line>Défi de la semaine relevé</Line>
          <Line>Prochain exercice planifié</Line>
        </div>
      </Card>
      <Card i={4} tone="text-amber-700" eyebrow="La mesure prépare la suite">
        <p className="text-[12px] text-slate-500">Prochaine simulation centrée sur</p>
        <p className="mt-1 text-[14px] font-semibold leading-snug">Signaler les menaces</p>
        <p className="mt-2 text-[11.5px] text-slate-500">Le comportement le moins solide au dernier tour.</p>
      </Card>
    </div>
  );
}
