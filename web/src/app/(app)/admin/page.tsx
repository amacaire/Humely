"use client";

import Link from 'next/link';
import { CreditCard, AlertTriangle, BarChart3, BookOpen, Database, GraduationCap, Mail, MessageSquare, MonitorSmartphone, Repeat, ShieldHalf, Lock, Network, Zap } from 'lucide-react';
import { useAuth } from '../../../lib/auth-context';

export default function AdminHome() {
  const { user } = useAuth();

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-slate-100"><ShieldHalf size={22} className="text-amber-600" />Administration Humely</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Gérez le contenu système partagé avec tous les clients : scénarios, pages, e-mails, formations et base de connaissance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/admin/scenarios" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <Repeat size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Scénarios de simulation</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Le catalogue de phishing simulé versionné, publié et partagé avec tous les clients.</p>
        </Link>
        <Link href="/admin/page-templates" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <MonitorSmartphone size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Pages de simulation système</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Créez et gérez la bibliothèque de pages disponible pour tous les clients.</p>
        </Link>
        <Link href="/admin/email-templates" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <Mail size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Modèles d’e-mails système</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Créez et gérez la bibliothèque d’e-mails disponible pour tous les clients.</p>
        </Link>
        <Link href="/admin/formations" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <GraduationCap size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Formations Humely</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Créez des formations avec le studio de cours : une fois publiées, elles apparaissent dans la bibliothèque de tous les clients.</p>
        </Link>
        <Link href="/admin/activites" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <Zap size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Activités interactives</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">La bibliothèque d’activités (e-mails à examiner, boîtes mail, scénarios, jeux…) que les clients ajoutent à leurs formations sans pouvoir les modifier.</p>
        </Link>
        <Link href="/admin/organisations" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <Lock size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Modules par organisation</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Activez ou verrouillez Simulateur, Académie et Risque humain pour chaque client, selon ce qu’il a acheté.</p>
        </Link>
        <Link href="/admin/commerce" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <CreditCard size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Abonnements et droits</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Phase, offre et effectif de chaque organisation ; exceptions (bêta, contrat), prolongation d’essai, historique commercial.</p>
        </Link>
        <Link href="/admin/revendeurs" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <Network size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Revendeurs et cabinets</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Accordez ou retirez l’offre Revendeur, voyez les organisations de chaque compte et l’historique des changements.</p>
        </Link>
        <Link href="/admin/offre-partenaire" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <Network size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Offre partenaire</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">La grille de remise de volume, les conditions et l’ouverture de l’activation en libre-service du statut de revendeur.</p>
        </Link>
        <Link href="/admin/knowledge-base" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <BookOpen size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Base de connaissance</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Bibliothèque de sensibilisation employés et centre d’aide admin, partagés avec tous les clients.</p>
        </Link>
        <Link href="/admin/analytics" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <BarChart3 size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Trafic & conversion</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Pages vues, clics sur les offres et taux de conversion à l’inscription sur le site marketing.</p>
        </Link>
        <Link href="/admin/contacts" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <MessageSquare size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Messages de contact</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tout ce qui est soumis depuis le formulaire /contact du site marketing.</p>
        </Link>
        <Link href="/admin/backups" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-300">
          <Database size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Sauvegardes</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Historique des sauvegardes de la base de données, déclenchement manuel et téléchargement.</p>
        </Link>
        <Link href="/admin/deletion-requests" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-rose-300">
          <AlertTriangle size={22} className="text-rose-600" />
          <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Suppressions d’organisation</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Demandes de suppression en attente, à exécuter après revue.</p>
        </Link>
      </div>
    </div>
  );
}
