"use client";

import { Plus, Trash2 } from 'lucide-react';
import type { ChecklistItem, KeyPointItem, SecurityTipItem, SummaryItem } from '../../lib/course-content';
import { fieldClass, labelClass } from './field-styles';

const MAX_LIST_ITEMS = 12;

function TitleBodyForm({ title, body, onTitle, onBody, titlePlaceholder }: { title: string; body: string; onTitle: (v: string) => void; onBody: (v: string) => void; titlePlaceholder: string }) {
  return (
    <div className="space-y-4 p-6 sm:p-8">
      <div><label htmlFor="pt-title" className={labelClass}>Titre</label><input id="pt-title" value={title} onChange={(e) => onTitle(e.target.value)} maxLength={200} placeholder={titlePlaceholder} className={`mt-1.5 ${fieldClass} text-base font-semibold`} /></div>
      <div><label htmlFor="pt-body" className={labelClass}>Texte</label><textarea id="pt-body" value={body} onChange={(e) => onBody(e.target.value)} maxLength={2000} rows={5} className={`mt-1.5 ${fieldClass}`} /></div>
    </div>
  );
}

function StringListForm({ title, items, onTitle, onItems, titlePlaceholder, itemPlaceholder, addLabel }: { title: string; items: string[]; onTitle: (v: string) => void; onItems: (items: string[]) => void; titlePlaceholder: string; itemPlaceholder: string; addLabel: string }) {
  const update = (index: number, value: string) => onItems(items.map((it, i) => (i === index ? value : it)));
  const remove = (index: number) => items.length > 1 && onItems(items.filter((_, i) => i !== index));
  const add = () => items.length < MAX_LIST_ITEMS && onItems([...items, '']);
  return (
    <div className="space-y-4 p-6 sm:p-8">
      <div><label htmlFor="list-title" className={labelClass}>Titre</label><input id="list-title" value={title} onChange={(e) => onTitle(e.target.value)} maxLength={200} placeholder={titlePlaceholder} className={`mt-1.5 ${fieldClass} text-base font-semibold`} /></div>
      <div>
        <span className={labelClass}>Éléments</span>
        <ul className="mt-1.5 space-y-1.5">
          {items.map((value, index) => (
            <li key={index} className="flex items-center gap-2">
              <input value={value} onChange={(e) => update(index, e.target.value)} maxLength={300} placeholder={itemPlaceholder} className={`${fieldClass} flex-1`} />
              <button type="button" onClick={() => remove(index)} disabled={items.length <= 1} aria-label="Supprimer cet élément" className="rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600 disabled:opacity-0"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
        {items.length < MAX_LIST_ITEMS && <button type="button" onClick={add} className="mt-1.5 flex items-center gap-1.5 rounded-md px-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 hover:text-violet-600"><Plus size={12} aria-hidden />{addLabel}</button>}
      </div>
    </div>
  );
}

type PedagogicalItem = KeyPointItem | SecurityTipItem | ChecklistItem | SummaryItem;

export function PedagogicalEditor({ item, onChange }: { item: PedagogicalItem; onChange: (item: PedagogicalItem) => void }) {
  switch (item.type) {
    case 'KEY_POINT':
      return <TitleBodyForm title={item.title} body={item.body} onTitle={(title) => onChange({ ...item, title })} onBody={(body) => onChange({ ...item, body })} titlePlaceholder={item.tone === 'warning' ? 'Ex. Ne cliquez jamais sur un lien inattendu' : 'Ex. Vérifiez toujours l’expéditeur'} />;
    case 'SECURITY_TIP':
      return <TitleBodyForm title={item.title} body={item.body} onTitle={(title) => onChange({ ...item, title })} onBody={(body) => onChange({ ...item, body })} titlePlaceholder="Ex. Activez la double authentification" />;
    case 'CHECKLIST':
      return <StringListForm title={item.title} items={item.items} onTitle={(title) => onChange({ ...item, title })} onItems={(items) => onChange({ ...item, items })} titlePlaceholder="Ex. Avant de cliquer, vérifiez :" itemPlaceholder="Ex. L’adresse de l’expéditeur" addLabel="Ajouter une vérification" />;
    case 'SUMMARY':
      return <StringListForm title={item.title} items={item.points} onTitle={(title) => onChange({ ...item, title })} onItems={(points) => onChange({ ...item, points })} titlePlaceholder="Ex. Les réflexes à retenir" itemPlaceholder="Ex. Vérifiez toujours l’expéditeur" addLabel="Ajouter un point" />;
  }
}
