import { Fit } from './Fit';
import { LearnScene, MailScene, ObserveScene, SCENE_W, TrackScene } from './journey-scenes';

/**
 * Alex's journey, in four moments. Desktop: the text runs on the left while a sticky stage on the right holds a single
 * "desk" on which the four screens are laid out; HomeMotion moves a camera across it as the visitor scrolls (pulling
 * back during each transition so the thread between two screens is seen, then closing in), and a chip carries the
 * event from one screen to the next. Mobile: each moment is followed by its own screen, scaled to the width.
 *
 * The story illustrates an approach, not a mandatory automatic path: the caption says how training is assigned.
 */

const STEPS = [
  { side: 'Côté collaborateur', title: 'Une simulation de phishing', text: 'Alex reçoit ce qui ressemble à une notification de son outil commercial. Rien ne lui indique qu’il s’agit d’un exercice, alors il réagit comme un jour ordinaire.', Scene: MailScene, width: SCENE_W, focusX: 1 },
  { side: 'Côté entreprise', title: 'Un comportement observé', text: 'Humely enregistre ce qui s’est passé : le message ouvert, le lien cliqué, aucun identifiant saisi, aucun signalement. Additionnées, ces réactions montrent où l’équipe est vigilante et où elle l’est moins.', Scene: ObserveScene, width: SCENE_W, focusX: 0 },
  { side: 'Côté collaborateur', title: 'Une sensibilisation adaptée', text: 'Juste après le clic, Alex découvre ce qu’il fallait repérer, indice par indice, sur le message même qu’il a reçu. Une formation courte peut ensuite lui être proposée sur ce point.', Scene: LearnScene, width: 640, focusX: 0.6 },
  { side: 'Côté entreprise', title: 'Une progression suivie', text: 'Les comportements se lisent par thème et dans le temps. Vous voyez ce qui progresse, ce qui doit être renforcé en priorité, et vous décidez de la suite.', Scene: TrackScene, width: 820, focusX: 0 },
];

/** Where each screen sits on the desk (px), and the thread between them. Kept here so markup and motion agree. */
const DESK = { w: 1800, h: 2060 };
const PLACES = [
  { left: 0, top: 0 },
  { left: 1000, top: 360 },
  { left: 80, top: 1080 },
  { left: 980, top: 1500 },
];
const THREADS = [
  'M 486 372 C 720 372 820 420 1000 420',
  'M 1160 946 C 1160 1060 560 980 420 1080',
  'M 720 1420 C 860 1420 860 1740 980 1740',
];
const CHIPS = [
  { text: 'Lien cliqué · 10:42', from: [430, 380], to: [1012, 404], tone: 'bg-rose-600' },
  { text: 'Indice à revoir · le domaine', from: [1150, 940], to: [440, 1062], tone: 'bg-signal' },
  { text: 'Résultat pris en compte', from: [700, 1400], to: [1000, 1720], tone: 'bg-amber-600' },
];

export function Journey() {
  return (
    <div data-journey className="relative mt-16 lg:mt-24 lg:grid lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.6fr)] lg:gap-14 motion-reduce:lg:block">
      {/* The story, told on the left (and, on a phone, followed by each screen). */}
      <ol className="space-y-20 lg:space-y-0">
        {STEPS.map((s, i) => (
          <li key={s.title} data-j-step={i} className="hm-jstep lg:flex lg:min-h-[92vh] lg:items-center motion-reduce:lg:block motion-reduce:lg:min-h-0 motion-reduce:lg:py-10">
            <div className="max-w-[26rem]">
              <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.14em] text-slate-500">
                <span className="text-signal">0{i + 1}</span>
                <span aria-hidden className="h-px w-6 bg-ink/20" />
                {s.side}
              </p>
              <h3 className="mt-4 text-[clamp(1.6rem,2.6vw,2.2rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-ink">{s.title}</h3>
              <p className="mt-4 text-[1.05rem] leading-7 text-slate-600">{s.text}</p>
            </div>
            <div data-media="rise" className="mt-8 lg:hidden motion-reduce:lg:block">
              <Fit width={s.width} minScale={0.62} focusX={s.focusX} className="rounded-[14px]"><s.Scene /></Fit>
            </div>
          </li>
        ))}
      </ol>

      {/* The stage (desktop only, and only when motion is allowed): one desk, one camera. */}
      <div className="hidden lg:block motion-reduce:lg:hidden">
        <div data-j-stage data-active="0" className="hm-jstage sticky top-[11vh] h-[78vh] overflow-hidden rounded-[26px] bg-[#f1eff9] ring-1 ring-hairline">
          <div aria-hidden className="hm-jdots pointer-events-none absolute inset-0" />
          <div data-j-desk className="absolute left-0 top-0 origin-top-left" style={{ width: DESK.w, height: DESK.h }}>
            <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={DESK.w} height={DESK.h}>
              {THREADS.map((d, i) => (
                <g key={d}>
                  <path d={d} fill="none" stroke="rgba(16,14,43,0.12)" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
                  <path data-j-thread={i} d={d} fill="none" stroke="#7c3aed" strokeWidth="2.5" strokeLinecap="round" pathLength={1} className="hm-draw" />
                </g>
              ))}
            </svg>
            {STEPS.map((s, i) => (
              <div key={s.title} data-scene={i} className="absolute" style={PLACES[i]}>
                <s.Scene />
              </div>
            ))}
            {CHIPS.map((c, i) => (
              <span key={c.text} aria-hidden data-j-chip={i} className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-white opacity-0 shadow-[0_14px_30px_-12px_rgba(16,14,43,0.6)] ${c.tone}`} data-from={c.from.join(',')} data-to={c.to.join(',')}>
                {c.text}
              </span>
            ))}
          </div>

          {/* Where we are in the story. */}
          <div className="pointer-events-none absolute left-5 top-5 flex items-center gap-3 rounded-full bg-white/90 py-2 pl-3 pr-4 ring-1 ring-hairline">
            <span className="flex gap-1">
              {STEPS.map((s, i) => <span key={s.title} data-j-ind={i} className="hm-jind h-1.5 w-5 rounded-full" />)}
            </span>
            <span className="relative h-4 min-w-[13rem] text-[12.5px] font-semibold text-ink">
              {STEPS.map((s, i) => <span key={s.title} data-j-label={i} className="hm-jlabel absolute inset-0 whitespace-nowrap">{s.title}</span>)}
            </span>
          </div>
        </div>
      </div>

      <p className="mt-16 max-w-[62ch] text-[13px] leading-5 text-slate-500 lg:col-span-2 lg:mt-10">
        La messagerie est une illustration. Les autres écrans sont des captures de l’application, prises sur une organisation de démonstration aux données fictives. Selon vos réglages, la formation est assignée par vous ou par un programme automatique (offre Pro).
      </p>
    </div>
  );
}
