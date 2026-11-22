"use client";

import { ArrowUpRight, ArrowDownRight, ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { ENGINE, isLevel, LEVELS, LEVEL_LABEL, moveOf, pct, type Level } from './automation-detail-model';
import { Section } from './parts';

/**
 * The scale of difficulty, horizontally: the four levels in order, the one used by the last campaign marked as a filled point, the line behind it filled up to there,
 * and — when the engine already knows it will change — where the next campaign goes. Read-only: the level is a consequence of the results, nobody drags it.
 */
function Scale({ current, next, started }: { current: Level; next: Level | null; started: boolean }) {
  const ci = LEVELS.indexOf(current);
  const ni = next ? LEVELS.indexOf(next) : ci;
  return (
    <ol className="relative grid grid-cols-4" aria-label="Échelle de difficulté">
      {/* The track: grey from end to end, violet up to the current level. */}
      <span aria-hidden className="absolute left-[12.5%] right-[12.5%] top-[11px] h-0.5 rounded-full bg-slate-200 dark:bg-slate-700" />
      <span aria-hidden className="absolute left-[12.5%] top-[11px] h-0.5 rounded-full bg-violet-500" style={{ width: `${(ci / 3) * 75}%` }} />
      {LEVELS.map((level, i) => {
        const active = i === ci;
        const upcoming = next !== null && ni !== ci && i === ni;
        return (
          <li key={level} aria-current={active ? 'step' : undefined} className="relative flex flex-col items-center text-center">
            <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded-full ${active ? 'bg-violet-600 ring-4 ring-violet-100 dark:ring-violet-500/20' : upcoming ? 'border-2 border-dashed border-violet-400 bg-white dark:bg-slate-900' : i < ci ? 'bg-violet-500' : 'border-2 border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
              {active && <span className="h-2 w-2 rounded-full bg-white" />}
            </span>
            <span className={`mt-2.5 text-sm ${active ? 'font-semibold text-slate-950 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
              {LEVEL_LABEL[level]}
              {active && <span className="sr-only"> (niveau actuel{started ? '' : ', niveau de départ'})</span>}
              {upcoming && <span className="sr-only"> (niveau de la prochaine campagne)</span>}
            </span>
            {active && <span aria-hidden className="mt-0.5 text-xs text-violet-700 dark:text-violet-300">{started ? 'niveau actuel' : 'de départ'}</span>}
            {upcoming && <span aria-hidden className="mt-0.5 text-xs text-violet-700 dark:text-violet-300">prochaine</span>}
          </li>
        );
      })}
    </ol>
  );
}

const RULES: Array<{ when: string; then: string }> = [
  { when: 'Première campagne', then: 'Elle démarre au niveau le plus accessible, le temps d’obtenir une première mesure.' },
  { when: `Moins de ${ENGINE.minSample} destinataires à la dernière campagne`, then: 'La difficulté est maintenue : l’échantillon est trop faible pour conclure.' },
  { when: `Deux campagnes de suite au-dessus de ${pct(ENGINE.highClick)} de clics, formation pourtant suivie`, then: 'Elle est abaissée d’un niveau : répéter la même formation ne suffirait pas.' },
  { when: `Taux de clic de ${pct(ENGINE.veryHighClick)} ou plus`, then: 'Elle est abaissée d’un niveau, avec une formation renforcée et un retest.' },
  { when: `Taux de clic entre ${pct(ENGINE.highClick)} et ${pct(ENGINE.veryHighClick)}`, then: 'Elle est maintenue : formation ciblée, puis retest.' },
  { when: `Taux de clic en baisse depuis ${ENGINE.improvementWindow} campagnes (d’au moins ${Math.round(ENGINE.improvementMinDrop * 100)} points), sous ${pct(ENGINE.highClick)}`, then: 'Elle est relevée d’un niveau pour continuer à progresser.' },
  { when: `Taux de signalement sous ${pct(ENGINE.lowReport)}`, then: 'Elle est maintenue : le réflexe de signalement passe avant.' },
  { when: 'Sinon', then: 'Elle est reconduite à l’identique.' },
];

/** Where the difficulty stands, and the rules by which it moves — the second one folded: it is for the reader who wants to know, not a wall the others must cross. */
export function DifficultySection({ currentLevel, nextLevel, nextReasonCode, started, automatic }: { currentLevel: string; nextLevel: string | null; nextReasonCode: string | null; started: boolean; automatic: boolean }) {
  const rulesId = useId();
  const [open, setOpen] = useState(false);
  const current: Level = isLevel(currentLevel) ? currentLevel : 'EASY';
  const next = isLevel(nextLevel) ? nextLevel : null;
  const move = next ? moveOf(current, next, nextReasonCode ?? undefined) : 'keep';
  const label = started ? 'Niveau de la dernière campagne envoyée.' : 'Niveau de départ : aucune campagne n’a encore été envoyée.';

  return (
    <Section id="difficulty" title="Difficulté" lead="Elle s’ajuste toute seule après chaque campagne, d’après les résultats observés.">
      <div className="grid gap-8 lg:grid-cols-[1fr_minmax(0,22rem)] lg:items-start">
        <div>
          <Scale current={current} next={next} started={started} />
          <p className="mt-5 text-sm leading-5 text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{LEVEL_LABEL[current]}.</span> {label}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-4 py-3.5 text-sm leading-5 dark:bg-slate-800/60">
          {next && move !== 'keep' && move !== 'start' ? (
            <p className="flex items-start gap-2 text-slate-800 dark:text-slate-200">
              {move === 'raise' ? <ArrowUpRight size={16} aria-hidden className="mt-0.5 shrink-0 text-violet-600" /> : <ArrowDownRight size={16} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />}
              <span><span className="font-semibold">La prochaine campagne sera {move === 'raise' ? 'plus difficile' : 'plus accessible'}</span> (« {LEVEL_LABEL[next]} ») : le détail est dans « Prochaine campagne ».</span>
            </p>
          ) : (
            <p className="text-slate-700 dark:text-slate-300">{next ? 'Pour l’instant, la prochaine campagne reste à ce niveau.' : 'Le niveau de la prochaine campagne sera décidé au moment de l’envoi.'}</p>
          )}
          <p className="mt-2 text-slate-500 dark:text-slate-400">{automatic ? 'L’ajustement est automatique : aucune validation n’est nécessaire.' : 'Le niveau est décidé par Humely ; vous gardez la main sur chaque envoi.'}</p>
        </div>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
        <button type="button" aria-expanded={open} aria-controls={rulesId} onClick={() => setOpen((v) => !v)} className="flex min-h-9 items-center gap-2 rounded-lg text-sm font-semibold text-violet-700 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">
          Comment la difficulté s’ajuste
          <ChevronDown size={16} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <div id={rulesId} className="mt-3">
            <p className="text-sm leading-5 text-slate-500 dark:text-slate-400">À chaque campagne, Humely regarde la dernière campagne terminée et applique, dans cet ordre de priorité, la première règle qui correspond.</p>
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {RULES.map((rule) => (
                <li key={rule.when} className="grid gap-x-6 gap-y-0.5 py-2.5 text-sm leading-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{rule.when}</span>
                  <span className="text-slate-600 dark:text-slate-400">{rule.then}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}
