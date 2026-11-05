"use client";

import { AlertTriangle, Compass, Eye, EyeOff, MapPin, Plus, Route, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { EMAIL_HOTSPOT_FIELDS, MAX_HOTSPOT_ZONES, createEmailHotspotZone, type EmailHotspotField, type EmailHotspotItem, type EmailHotspotMode, type EmailHotspotZone } from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';

const FIELD_LABEL: Record<EmailHotspotField, string> = { sender: 'Expéditeur', subject: 'Objet', body: 'Corps' };

/** A small pressed/unpressed pill, the same role as QuestionEditor's correct/incorrect circle — a binary property
 * toggled by clicking, never a checkbox (keeps every studio editor's "click to flip a property" feel consistent). */
function TogglePill({ active, onClick, icon: Icon, activeLabel, inactiveLabel, activeClass }: { active: boolean; onClick: () => void; icon: React.ElementType; activeLabel: string; inactiveLabel: string; activeClass: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`inline-flex min-h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${active ? activeClass : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
      <Icon size={12} aria-hidden />{active ? activeLabel : inactiveLabel}
    </button>
  );
}

/**
 * A message (email, SMS…) rebuilt line by line: each line is independently clickable or not, and — when clickable —
 * either a genuine indicator or a harmless decoy. The learner player (CourseItemView) renders the exact same zones
 * as something to click and reveal; this is where an author defines what each zone actually is.
 */
export function EmailHotspotEditor({ item, onChange }: { item: EmailHotspotItem; onChange: (item: EmailHotspotItem) => void }) {
  const updateZone = (id: string, patch: Partial<EmailHotspotZone>) => onChange({ ...item, zones: item.zones.map((z) => (z.id === id ? { ...z, ...patch } : z)) });
  const removeZone = (id: string) => item.zones.length > 1 && onChange({ ...item, zones: item.zones.filter((z) => z.id !== id) });
  const addZone = () => item.zones.length < MAX_HOTSPOT_ZONES && onChange({ ...item, zones: [...item.zones, createEmailHotspotZone()] });
  const suspiciousCount = item.zones.filter((z) => z.suspicious).length;

  return (
    <div className="space-y-5 p-6 sm:p-8">
      <div>
        <label htmlFor="hotspot-title" className={labelClass}>Titre</label>
        <input id="hotspot-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Analysez cet email" className={`mt-1.5 ${fieldClass} text-base font-semibold`} />
      </div>

      <div>
        <label htmlFor="hotspot-instruction" className={labelClass}>Consigne affichée au-dessus du message</label>
        <input id="hotspot-instruction" value={item.instruction} onChange={(e) => onChange({ ...item, instruction: e.target.value })} maxLength={2000} placeholder="Ex. Cliquez sur les éléments de ce message qui vous semblent suspects." className={`mt-1.5 ${fieldClass}`} />
      </div>

      <div>
        <span className={labelClass}>Mode</span>
        <p className={hintClass}>Les deux modes utilisent exactement les mêmes lignes ci-dessous — seule l’interaction change.</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <TogglePill active={item.mode === 'explore'} onClick={() => onChange({ ...item, mode: 'explore' as EmailHotspotMode })} icon={Compass} activeLabel="Exploration : l’apprenant clique" inactiveLabel="Exploration" activeClass="bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300" />
          <TogglePill active={item.mode === 'tour'} onClick={() => onChange({ ...item, mode: 'tour' as EmailHotspotMode })} icon={Route} activeLabel="Visite guidée animée" inactiveLabel="Visite guidée" activeClass="bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300" />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Le message, ligne par ligne {suspiciousCount > 0 && <span className="font-normal text-slate-400 dark:text-slate-500">— {suspiciousCount} indice{suspiciousCount > 1 ? 's' : ''} suspect{suspiciousCount > 1 ? 's' : ''}</span>}</span>
          {item.zones.length < MAX_HOTSPOT_ZONES && <button type="button" onClick={addZone} className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25"><Plus size={12} aria-hidden />Ajouter une ligne</button>}
        </div>
        <p className={hintClass}>Chaque ligne du message reconstitué. Rendez cliquables aussi bien les vrais indices que quelques passages anodins (une formule de politesse, une signature) : l’apprenant doit distinguer un vrai signal du bruit, pas cliquer partout au hasard. Marquez une ligne « Expéditeur » ou « Objet » pour qu’elle apparaisse dans l’en-tête du message plutôt que dans le corps ; sans marquage, une ligne va dans le corps.</p>

        <ul className="mt-3 space-y-3">
          {item.zones.map((zone) => (
            <li key={zone.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
              <div className="flex items-start gap-2">
                <textarea value={zone.text} onChange={(e) => updateZone(zone.id, { text: e.target.value })} maxLength={2000} rows={2} placeholder="Ex. De : Service RH <rh.support@entreprise-portail-secure.com>" className={`${fieldClass} flex-1 font-mono text-[13px]`} />
                <button type="button" onClick={() => removeZone(zone.id)} disabled={item.zones.length <= 1} aria-label="Supprimer cette ligne" className="rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600 disabled:opacity-0"><Trash2 size={15} /></button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <TogglePill active={zone.clickable} onClick={() => updateZone(zone.id, { clickable: !zone.clickable })} icon={zone.clickable ? Eye : EyeOff} activeLabel="Cliquable" inactiveLabel="Texte simple" activeClass="bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300" />
                {zone.clickable && (
                  <TogglePill active={zone.suspicious} onClick={() => updateZone(zone.id, { suspicious: !zone.suspicious })} icon={zone.suspicious ? ShieldAlert : ShieldCheck} activeLabel="Indice suspect" inactiveLabel="Anodin (décoy)" activeClass="bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300" />
                )}
                <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
                <MapPin size={12} className="text-slate-300 dark:text-slate-600" aria-hidden />
                {EMAIL_HOTSPOT_FIELDS.map((f) => (
                  <TogglePill key={f} active={zone.field === f} onClick={() => updateZone(zone.id, { field: zone.field === f ? undefined : f })} icon={MapPin} activeLabel={FIELD_LABEL[f]} inactiveLabel={FIELD_LABEL[f]} activeClass="bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300" />
                ))}
              </div>

              {zone.clickable && (
                <div className="grid gap-2 sm:grid-cols-[180px_1fr]">
                  <input value={zone.label} onChange={(e) => updateZone(zone.id, { label: e.target.value })} maxLength={200} placeholder="Nom de l’indice" className={`${fieldClass} text-[13px]`} />
                  <textarea value={zone.explanation} onChange={(e) => updateZone(zone.id, { explanation: e.target.value })} maxLength={2000} rows={2} placeholder={zone.suspicious ? 'Pourquoi cet élément est suspect…' : 'Pourquoi cet élément n’a rien d’anormal…'} className={`${fieldClass} text-[13px]`} />
                </div>
              )}
            </li>
          ))}
        </ul>
        {item.zones.every((z) => !z.clickable) && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold leading-4 text-amber-600 dark:text-amber-400"><AlertTriangle size={12} className="shrink-0" aria-hidden />Aucune ligne n’est cliquable — l’apprenant n’aura rien à faire sur cet écran.</p>
        )}
      </div>
    </div>
  );
}
