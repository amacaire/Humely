"use client";

import { DatabaseZap } from 'lucide-react';
import { useState } from 'react';

/** What is sent, what is kept, what is not: said before anything is switched on. */
export function ExposureConsent({ canManage, onEnable, pending }: { canManage: boolean; onEnable: () => void; pending: boolean }) {
  const [ack, setAck] = useState(false);
  return (
    <section aria-labelledby="exposure-consent" className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><DatabaseZap size={19} aria-hidden /></span>
        <div>
          <h3 id="exposure-consent" className="text-base font-semibold text-slate-900 dark:text-slate-100">Détecter les adresses présentes dans des fuites de données</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Désactivée par défaut : rien n’est transmis tant qu’un administrateur ne l’a pas activée. Une fois activée, Humely vérifie si l’adresse professionnelle de chaque collaborateur actif apparaît dans une fuite de données publique (piratage d’un service tiers). Vous voyez quels collaborateurs sont concernés et quoi leur demander : renouveler leurs mots de passe, activer l’authentification à deux facteurs.</p>
        </div>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4"><h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Ce qui est transmis</h4><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">L’adresse e-mail de chaque collaborateur actif, envoyée à <strong>HackMyIP</strong> (qui interroge la base XposedOrNot). L’adresse figure dans la requête : elle peut apparaître dans les journaux du prestataire. Rien d’autre n’est envoyé.</p></div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4"><h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Ce qui est conservé</h4><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Par personne : le nombre de fuites, un niveau, si un mot de passe en clair est concerné et 20 noms de services au plus. L’adresse n’est pas stockée ici. Renouvelé tous les 30 jours.</p></div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4"><h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Ce qui n’est pas fait</h4><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Aucun mot de passe n’est vu ni testé. Ces résultats n’entrent pas dans le score de risque humain. Désactiver la fonction <strong>supprime tous les résultats</strong>.</p></div>
      </div>
      {canManage ? (
        <div className="mt-5 border-t border-slate-100 dark:border-slate-800 pt-5">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1 h-4 w-4 accent-violet-600" />
            <span>Je confirme que l’organisation a informé ses collaborateurs (et consulté ses représentants si nécessaire) et qu’elle accepte que leurs adresses e-mail soient transmises à ce prestataire tiers. Ma confirmation est enregistrée.</span>
          </label>
          <button type="button" onClick={onEnable} disabled={!ack || pending} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{pending ? 'Activation…' : 'Activer la détection'}</button>
        </div>
      ) : <p className="mt-5 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">Seul un administrateur de l’organisation peut activer cette fonction.</p>}
    </section>
  );
}
