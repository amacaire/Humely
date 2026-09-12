"use client";

import { Calendar, Filter, Mail, MoreHorizontal, Plus, Search, ShieldCheck, Target, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../../lib/api';

type Campaign = {
  id: string;
  name: string;
  objective: string;
  audience: string;
  status: string;
  metrics?: { delivered: number; clicked: number; reported: number };
};

const statusLabels: Record<string, string> = { DRAFT: 'Brouillon', RUNNING: 'En cours', COMPLETED: 'Terminée', SCHEDULED: 'Planifiée' };

function StatusBadge({ status }: { status: string }) {
  const style = status === 'RUNNING' ? 'bg-blue-50 text-blue-700 border-blue-200' : status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : status === 'SCHEDULED' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-violet-50 text-violet-700 border-violet-200';
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${style}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabels[status] ?? status}</span>;
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Toutes');
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('Microsoft 365 - Vérification');
  const [objective, setObjective] = useState('Réduire les clics');
  const [audience, setAudience] = useState('42 destinataires');
  const [error, setError] = useState('');
  const [launching, setLaunching] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Campaign[]>('/campaigns').then(setCampaigns).catch((cause) => setError(cause instanceof Error ? cause.message : 'Chargement impossible'));
  }, []);

  const filtered = useMemo(() => campaigns.filter((campaign) => {
    return campaign.name.toLowerCase().includes(search.toLowerCase()) && (filter === 'Toutes' || campaign.status === filter);
  }), [campaigns, search, filter]);

  async function createCampaign() {
    try {
      const created = await apiFetch<Campaign>('/campaigns', { method: 'POST', body: JSON.stringify({ name, objective, audience, status: 'DRAFT' }) });
      setCampaigns((items) => [created, ...items]);
      setShowForm(false);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Création impossible');
    }
  }

  async function launch(id: string) {
    setLaunching(id);
    try {
      await apiFetch(`/campaigns/${id}/launch`, { method: 'POST' });
      setCampaigns((items) => items.map((item) => item.id === id ? { ...item, status: 'RUNNING' } : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Lancement impossible');
    } finally {
      setLaunching(null);
    }
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
        <div><div className="mb-2 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-violet-500" /><span className="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-600">Programme de sensibilisation</span></div><h2 className="text-3xl font-bold tracking-tight text-slate-950">Campagnes</h2><p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Créez des simulations contrôlées, mesurez les comportements et accompagnez vos équipes.</p></div>
        <button onClick={() => setShowForm(!showForm)} className="flex w-fit items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800"><Plus size={17} />Nouvelle campagne</button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[['Campagnes', campaigns.length, Target], ['Taux de clic moyen', 'En direct', Mail], ['Taux de signalement', 'En direct', ShieldCheck], ['Employés testés', 'Organisation', Users]].map(([label, value, Icon]) => <div key={String(label)} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Icon size={17} /></span><div className="mt-5 text-2xl font-bold text-slate-950">{value}</div><div className="mt-1 text-xs font-medium text-slate-400">{label}</div></div>)}
      </div>

      {showForm && <div className="rounded-2xl border border-violet-100 bg-violet-50/50 p-5"><div className="grid gap-3 md:grid-cols-3"><input value={name} onChange={(event) => setName(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" placeholder="Nom" /><input value={objective} onChange={(event) => setObjective(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" placeholder="Objectif" /><div className="flex gap-2"><input value={audience} onChange={(event) => setAudience(event.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" placeholder="Audience" /><button onClick={createCampaign} className="rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white">Créer</button></div></div></div>}

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center md:px-6"><div><h3 className="text-sm font-bold text-slate-900">Toutes les campagnes</h3><p className="mt-1 text-xs text-slate-400">Suivez les résultats de vos simulations.</p></div><div className="flex flex-wrap gap-2"><div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher..." className="h-9 w-[220px] rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-xs outline-none focus:border-violet-300 focus:bg-white" /></div><button className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600"><Filter size={14} /> Filtres</button><button className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600"><Calendar size={14} />30 jours</button></div></div>
        <div className="flex gap-2 border-b border-slate-100 px-5 py-3 md:px-6">{['Toutes', 'DRAFT', 'RUNNING', 'COMPLETED'].map((item) => <button key={item} onClick={() => setFilter(item)} className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${filter === item ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>{item === 'Toutes' ? item : statusLabels[item]}</button>)}</div>
        {error && <p className="px-6 py-3 text-sm text-rose-600">{error}</p>}
        <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr className="border-b border-slate-100 bg-slate-50/40"><th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Campagne</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Statut</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Audience</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Clics</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Signalements</th><th className="px-6 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-slate-400">Actions</th></tr></thead><tbody>{filtered.map((campaign) => <tr key={campaign.id} className="group border-b border-slate-100 transition hover:bg-slate-50/60"><td className="px-6 py-4"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Mail size={16} /></span><span><span className="block max-w-[300px] truncate text-xs font-semibold text-slate-800">{campaign.name}</span><span className="mt-1 block text-[10px] text-slate-400">{campaign.objective}</span></span></div></td><td className="px-4 py-4"><StatusBadge status={campaign.status} /></td><td className="px-4 py-4 text-xs text-slate-600">{campaign.audience}</td><td className="px-4 py-4 text-xs font-semibold text-slate-700">{campaign.metrics?.clicked ?? 0}</td><td className="px-4 py-4 text-xs font-semibold text-emerald-700">{campaign.metrics?.reported ?? 0}</td><td className="px-6 py-4 text-right">{campaign.status === 'DRAFT' ? <button onClick={() => launch(campaign.id)} disabled={launching === campaign.id} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white">{launching === campaign.id ? '...' : 'Lancer'}</button> : <MoreHorizontal size={17} className="ml-auto text-slate-300" />}</td></tr>)}</tbody></table></div>
        {filtered.length === 0 && <div className="px-6 py-16 text-center text-sm text-slate-400">Aucune campagne trouvée.</div>}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]"><div className="rounded-2xl border border-slate-200/80 bg-white p-5"><div className="flex items-start gap-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50"><ShieldCheck size={18} className="text-emerald-600" /></span><div><h3 className="text-sm font-bold text-slate-900">Votre programme progresse</h3><p className="mt-1.5 text-xs leading-5 text-slate-500">Les campagnes régulières permettent de mesurer les bons réflexes dans le temps.</p></div></div></div><div className="rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 p-5 text-white"><div className="flex items-center gap-2"><ShieldCheck size={16} /><span className="text-xs font-bold">Prochaine étape</span></div><h3 className="mt-3 text-sm font-bold">Testez un nouveau scénario</h3><p className="mt-1 text-[11px] leading-5 text-violet-100">Lancez une campagne différente pour mesurer la progression.</p></div></div>
    </div>
  );
}
