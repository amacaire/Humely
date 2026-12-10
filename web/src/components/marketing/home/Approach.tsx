import { Journey } from './Journey';

/**
 * "L'approche": why a continuous, measurable practice brings more than a one-off session. It does not run the annual
 * training down: training lays the foundations, practice builds the reflex, and only a continuous approach tells the
 * company what it actually knows about its people. The "how" (the four modules in turn) is the next section, the loop.
 *
 * Then Alex's journey (Journey.tsx): the approach told through one collaborator, scene by scene.
 */

export function Approach() {
  return (
    <section id="approche" aria-labelledby="approche-titre" className="bg-paper">
      <span id="constat" className="block" aria-hidden />
      <div className="mx-auto max-w-[78rem] px-5 pb-24 pt-20 sm:px-8 lg:pb-28 lg:pt-24">
        <p className="hm-eyebrow text-slate-500"><span className="text-rose-600">—</span> L’approche</p>
        <h2 id="approche-titre" data-split className="hm-h2 mt-5">
          <span className="text-slate-400">La formation pose les bases.</span><br />La pratique installe les réflexes.
        </h2>
        <p data-up className="hm-lead mt-8 max-w-[58ch] text-slate-600">
          Une formation transmet les bons principes. Face à un message bien imité, au milieu d’une journée chargée, c’est pourtant l’habitude qui décide. Humely l’entretient par des mises en situation régulières et des formations ciblées, et vous montre ce qui progresse.
        </p>

        <Journey />
      </div>
    </section>
  );
}
