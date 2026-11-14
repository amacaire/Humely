"use client";

import { AssetLibrary } from '../../../../components/studio/AssetLibrary';

/** The organisation's image library, shared by every landing page and e-mail built in the Studio. */
export default function StudioAssetsPage() {
  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Ressources visuelles</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Logos, illustrations et arrière-plans, importés une seule fois et réutilisables dans toutes vos pages de simulation et tous vos e-mails. Une image encore utilisée ne peut pas être supprimée : elle laisserait un trou dans un contenu existant.</p>
      </header>
      <section aria-label="Bibliothèque d’images" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        <AssetLibrary manage />
      </section>
      <p className="max-w-2xl text-xs leading-5 text-slate-500 dark:text-slate-400">Format PNG, JPEG ou WebP, 2 Mo au maximum. Chaque image est vérifiée à l’import, puis ré-encodée : les métadonnées (position GPS, appareil) sont supprimées. N’importez que des visuels que vous avez le droit d’utiliser : logos de votre organisation, ou d’un tiers avec son accord pour cette simulation autorisée.</p>
    </div>
  );
}
