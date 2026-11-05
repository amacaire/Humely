import type { EmployeeFacts } from './types';
import type { BadgeDef } from './badges';
import { evaluateBadge } from './badges';
import { levelProgress } from './levels';

export interface NextAction {
  kind: 'BADGE' | 'LEVEL' | 'START';
  title: string;
  detail: string;
  /** Approximate XP/badge reward, shown honestly as "jusqu'à". */
  reward: string | null;
  percent: number;
}

/**
 * "Next best action": the closest achievable goal, computed — never invented. Positive framing only: it never
 * mentions errors and never points at a weakness.
 */
export function nextBestAction(facts: EmployeeFacts, totalXp: number, defs: BadgeDef[]): NextAction {
  if (facts.reported + facts.trainings + facts.learnings + facts.successes === 0) {
    return { kind: 'START', title: 'Premier pas', detail: 'Votre progression démarre dès votre première simulation ou formation. Rien à préparer.', reward: null, percent: 0 };
  }
  let best: { def: BadgeDef; percent: number; target: number; value: number } | null = null;
  for (const def of defs) {
    const ev = evaluateBadge(def, facts);
    if (ev.complete) continue;
    const candidate = { def, percent: ev.percent, target: ev.target, value: ev.value };
    if (!best || candidate.percent > best.percent || (candidate.percent === best.percent && def.sortOrder < best.def.sortOrder)) best = candidate;
  }
  const level = levelProgress(totalXp);
  if (best && (!level.next || best.percent >= level.percent || level.remaining > 100)) {
    return { kind: 'BADGE', title: best.def.name, detail: best.def.hint, reward: `Badge · +${best.def.xpReward} XP`, percent: best.percent };
  }
  if (level.next) {
    return { kind: 'LEVEL', title: `Niveau ${level.next.name}`, detail: `Encore ${level.remaining} XP pour atteindre le niveau ${level.next.level}.`, reward: null, percent: level.percent };
  }
  return { kind: 'LEVEL', title: 'Niveau maximal', detail: 'Vous avez atteint le plus haut niveau. Continuez, vos collègues s’inspirent de vous.', reward: null, percent: 100 };
}
