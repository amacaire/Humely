"use client";

import Link from 'next/link';
import { Mail, MonitorSmartphone, ShieldHalf } from 'lucide-react';
import { useAuth } from '../../../lib/auth-context';

export default function AdminHome() {
  const { user } = useAuth();

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900"><ShieldHalf size={22} className="text-amber-600" />Administration Humely</h2>
        <p className="mt-1 text-sm text-slate-500">Gérez la bibliothèque de templates système partagée avec tous les clients.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/admin/page-templates" className="rounded-2xl border border-slate-200 bg-white p-6 hover:border-amber-300">
          <MonitorSmartphone size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900">Pages de simulation système</p>
          <p className="mt-1 text-sm text-slate-500">Créez et gérez la bibliothèque de pages disponible pour tous les clients.</p>
        </Link>
        <Link href="/admin/email-templates" className="rounded-2xl border border-slate-200 bg-white p-6 hover:border-amber-300">
          <Mail size={22} className="text-amber-600" />
          <p className="mt-3 font-semibold text-slate-900">Modèles d’e-mails système</p>
          <p className="mt-1 text-sm text-slate-500">Créez et gérez la bibliothèque d’e-mails disponible pour tous les clients.</p>
        </Link>
      </div>
    </div>
  );
}
