"use client";

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';

type ContactTopic = 'partenaire' | 'tarification' | 'produit' | 'autre' | 'support';
type ContactMessage = {
  id: string;
  name: string;
  email: string;
  organizationName: string | null;
  topic: ContactTopic;
  message: string;
  createdAt: string;
};

const TOPIC_LABEL: Record<ContactTopic, string> = {
  partenaire: 'Partenariat / cabinet',
  tarification: 'Tarification',
  produit: 'Produit',
  autre: 'Autre',
  support: 'Support client',
};

export default function AdminContactsPage() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery<ContactMessage[]>({
    queryKey: ['admin-contact-messages'],
    queryFn: () => apiFetch('/admin/contact'),
    enabled: Boolean(user?.isPlatformAdmin),
  });

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Administration</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Messages du formulaire de contact</h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Tout ce qui est soumis depuis /contact sur le site marketing, le plus récent en premier.</p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>
      ) : !data || data.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-400 dark:text-slate-500">Aucun message reçu pour le moment.</p>
      ) : (
        <div className="space-y-3">
          {data.map((m) => (
            <div key={m.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{m.name} {m.organizationName && <span className="font-normal text-slate-400">— {m.organizationName}</span>}</p>
                  <a href={`mailto:${m.email}`} className="text-sm text-violet-600 hover:underline">{m.email}</a>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{TOPIC_LABEL[m.topic]}</span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">{new Date(m.createdAt).toLocaleString('fr-FR')}</span>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">{m.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
