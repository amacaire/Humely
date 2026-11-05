"use client";

import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import {
  MATCH_ICONS, MATCH_ICON_LABEL, MATCH_TONES, MATCH_TONE_LABEL, MAX_MATCH_CARDS, MAX_MATCH_MECHANISMS, createMatchCard, createMatchMechanism, matchingGamePublishIssues,
  type MatchCard, type MatchIcon, type MatchMechanism, type MatchTone, type MatchingGameItem,
} from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';
import { MATCH_ICON, TONE } from './matching-game/game-theme';

const addButtonClass = 'inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25';
const removeClass = 'shrink-0 rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600 disabled:opacity-30';

function MechanismRow({ mechanism, number, onChange, onRemove, canRemove }: { mechanism: MatchMechanism; number: number; onChange: (patch: Partial<MatchMechanism>) => void; onRemove: () => void; canRemove: boolean }) {
  const Icon = MATCH_ICON[mechanism.icon];
  return (
    <li className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white ${TONE[mechanism.tone].grad}`}><Icon size={17} /></span>
        <input value={mechanism.label} onChange={(e) => onChange({ label: e.target.value })} maxLength={200} placeholder="Nom du mécanisme, ex. Urgence artificielle" aria-label={`Nom du mécanisme ${number}`} className={`${fieldClass} font-semibold`} />
        <button type="button" onClick={onRemove} disabled={!canRemove} aria-label={`Supprimer le mécanisme ${number}`} className={removeClass}><Trash2 size={14} aria-hidden /></button>
      </div>
      <div className="flex flex-wrap gap-2">
        <select value={mechanism.icon} onChange={(e) => onChange({ icon: e.target.value as MatchIcon })} aria-label={`Icône du mécanisme ${number}`} className={`${fieldClass} w-auto text-[13px]`}>
          {MATCH_ICONS.map((i) => <option key={i} value={i}>{MATCH_ICON_LABEL[i]}</option>)}
        </select>
        <select value={mechanism.tone} onChange={(e) => onChange({ tone: e.target.value as MatchTone })} aria-label={`Couleur du mécanisme ${number}`} className={`${fieldClass} w-auto text-[13px]`}>
          {MATCH_TONES.map((t) => <option key={t} value={t}>{MATCH_TONE_LABEL[t]}</option>)}
        </select>
      </div>
      <textarea value={mechanism.definition} onChange={(e) => onChange({ definition: e.target.value })} maxLength={2000} rows={2} placeholder="Définition courte, lisible sans jargon : en quoi consiste cette technique ?" aria-label={`Définition du mécanisme ${number}`} className={fieldClass} />
      <textarea value={mechanism.reflex} onChange={(e) => onChange({ reflex: e.target.value })} maxLength={2000} rows={2} placeholder="Le bon réflexe face à cette technique (affiché dans la correction)." aria-label={`Bon réflexe du mécanisme ${number}`} className={fieldClass} />
    </li>
  );
}

function CardRow({ card, number, mechanisms, onChange, onRemove, canRemove }: { card: MatchCard; number: number; mechanisms: MatchMechanism[]; onChange: (patch: Partial<MatchCard>) => void; onRemove: () => void; canRemove: boolean }) {
  return (
    <li className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
      <div className="flex items-start gap-2">
        <span className="mt-2 w-5 shrink-0 text-xs font-bold text-slate-400 dark:text-slate-500">{number}</span>
        <textarea value={card.text} onChange={(e) => onChange({ text: e.target.value })} maxLength={2000} rows={2} placeholder="L’extrait que lit l’apprenant, tel que le fraudeur l’écrirait." aria-label={`Extrait ${number}`} className={fieldClass} />
        <button type="button" onClick={onRemove} disabled={!canRemove} aria-label={`Supprimer l’extrait ${number}`} className={removeClass}><Trash2 size={14} aria-hidden /></button>
      </div>
      <div className="grid gap-2 pl-7 sm:grid-cols-2">
        <input value={card.source} onChange={(e) => onChange({ source: e.target.value })} maxLength={200} placeholder="D’où vient-il ? Ex. E-mail du « président »" aria-label={`Origine de l’extrait ${number}`} className={`${fieldClass} text-[13px]`} />
        <select value={card.mechanismId} onChange={(e) => onChange({ mechanismId: e.target.value })} aria-label={`Mécanisme de l’extrait ${number}`} className={`${fieldClass} text-[13px]`}>
          <option value="">Mécanisme correct…</option>
          {mechanisms.map((m, i) => <option key={m.id} value={m.id}>{m.label || `Mécanisme ${i + 1}`}</option>)}
        </select>
      </div>
      <textarea value={card.explanation} onChange={(e) => onChange({ explanation: e.target.value })} maxLength={2000} rows={2} placeholder="Pourquoi : l’explication affichée à l’apprenant pour cette association." aria-label={`Explication de l’extrait ${number}`} className={`${fieldClass} ml-7 w-[calc(100%-1.75rem)]`} />
    </li>
  );
}

/**
 * Editor of a MATCHING_GAME: the introduction, then the mechanisms (name, definition, reflex, icon, colour), then the extracts, each
 * with the mechanism it belongs to and the explanation the learner reads. The whole game is data, so a new game is written here.
 */
export function MatchingGameEditor({ item, onChange }: { item: MatchingGameItem; onChange: (item: MatchingGameItem) => void }) {
  const updateMechanism = (id: string, patch: Partial<MatchMechanism>) => onChange({ ...item, mechanisms: item.mechanisms.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  // Removing a mechanism unlinks the extracts that pointed at it (they are flagged until they get another one).
  const removeMechanism = (id: string) => item.mechanisms.length > 2 && onChange({ ...item, mechanisms: item.mechanisms.filter((m) => m.id !== id), cards: item.cards.map((c) => (c.mechanismId === id ? { ...c, mechanismId: '' } : c)) });
  const updateCard = (id: string, patch: Partial<MatchCard>) => onChange({ ...item, cards: item.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const issues = matchingGamePublishIssues([item]);
  const rulesText = item.rules.join('\n');

  return (
    <div className="space-y-6 p-6 sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="game-title" className={labelClass}>Titre du jeu</label>
          <input id="game-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Dans la tête du fraudeur" className={`mt-1.5 ${fieldClass}`} />
        </div>
        <div>
          <label htmlFor="game-subtitle" className={labelClass}>Sous-titre</label>
          <input id="game-subtitle" value={item.subtitle} onChange={(e) => onChange({ ...item, subtitle: e.target.value })} maxLength={200} placeholder="Ex. Décodez les manipulations" className={`mt-1.5 ${fieldClass}`} />
        </div>
      </div>
      <div>
        <label htmlFor="game-intro" className={labelClass}>Présentation</label>
        <textarea id="game-intro" value={item.intro} onChange={(e) => onChange({ ...item, intro: e.target.value })} maxLength={2000} rows={2} placeholder="Une ou deux phrases pour donner envie de jouer." className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div>
        <label htmlFor="game-rules" className={labelClass}>Règles (une par ligne)</label>
        <textarea id="game-rules" value={rulesText} onChange={(e) => onChange({ ...item, rules: e.target.value.split('\n').slice(0, 12) })} rows={4} placeholder={'Laissez vide pour afficher les règles habituelles du jeu.'} className={`mt-1.5 ${fieldClass}`} />
        <p className={hintClass}>Vide : les règles standard (association par clic ou glisser-déposer, une correction possible) sont affichées.</p>
      </div>

      {issues.length > 0 && (
        <ul className="space-y-1">
          {issues.map((issue) => <li key={issue} className="flex items-center gap-1.5 text-[11px] font-semibold leading-4 text-amber-600 dark:text-amber-400"><AlertTriangle size={12} className="shrink-0" aria-hidden />{issue}</li>)}
        </ul>
      )}

      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Les mécanismes (colonne de droite)</span>
          {item.mechanisms.length < MAX_MATCH_MECHANISMS && <button type="button" onClick={() => onChange({ ...item, mechanisms: [...item.mechanisms, createMatchMechanism()] })} className={addButtonClass}><Plus size={12} aria-hidden />Ajouter un mécanisme</button>}
        </div>
        <ol className="mt-3 space-y-3">
          {item.mechanisms.map((m, i) => <MechanismRow key={m.id} mechanism={m} number={i + 1} onChange={(patch) => updateMechanism(m.id, patch)} onRemove={() => removeMechanism(m.id)} canRemove={item.mechanisms.length > 2} />)}
        </ol>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Les extraits (colonne de gauche)</span>
          {item.cards.length < MAX_MATCH_CARDS && <button type="button" onClick={() => onChange({ ...item, cards: [...item.cards, createMatchCard()] })} className={addButtonClass}><Plus size={12} aria-hidden />Ajouter un extrait</button>}
        </div>
        <p className={hintClass}>L’apprenant voit les extraits et les mécanismes dans un ordre mélangé. La bonne association n’est jamais montrée avant sa validation.</p>
        <ol className="mt-3 space-y-3">
          {item.cards.map((c, i) => <CardRow key={c.id} card={c} number={i + 1} mechanisms={item.mechanisms} onChange={(patch) => updateCard(c.id, patch)} onRemove={() => onChange({ ...item, cards: item.cards.filter((x) => x.id !== c.id) })} canRemove={item.cards.length > 1} />)}
        </ol>
      </div>

      <div>
        <label htmlFor="game-debrief" className={labelClass}>À retenir (affiché dans les résultats)</label>
        <textarea id="game-debrief" value={item.debrief} onChange={(e) => onChange({ ...item, debrief: e.target.value })} maxLength={2000} rows={2} placeholder="La règle à emporter, en une ou deux phrases." className={`mt-1.5 ${fieldClass}`} />
      </div>
    </div>
  );
}
