"use client";

import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Mail, ShieldAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';

type SmtpConfig = {
  host: string;
  port: number;
  encryption: 'NONE' | 'STARTTLS' | 'TLS';
  username: string;
  fromEmail: string;
  fromName: string;
  hasPassword: boolean;
  lastTestStatus: 'UNTESTED' | 'SUCCESS' | 'FAILED';
  lastTestedAt: string | null;
  lastTestError: string | null;
} | null;

export default function SmtpSettingsPage() {
  const { isLoading, data: config } = useQuery<SmtpConfig>({ queryKey: ['smtp-config'], queryFn: () => apiFetch('/settings/smtp') });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement…</div>;

  // Keyed so a save-triggered refetch that changes hasPassword/lastTestStatus doesn't wipe
  // whatever the user is mid-typing; only an actual config swap (there is none here) would remount.
  return <SmtpForm config={config ?? null} />;
}

function SmtpForm({ config }: { config: SmtpConfig }) {
  const { user } = useAuth();
  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [host, setHost] = useState(config?.host ?? '');
  const [port, setPort] = useState(config?.port ?? 587);
  const [encryption, setEncryption] = useState<'NONE' | 'STARTTLS' | 'TLS'>(config?.encryption ?? 'STARTTLS');
  const [username, setUsername] = useState(config?.username ?? '');
  const [password, setPassword] = useState('');
  const [fromEmail, setFromEmail] = useState(config?.fromEmail ?? '');
  const [fromName, setFromName] = useState(config?.fromName ?? '');
  const [testEmailTo, setTestEmailTo] = useState('');
  const [error, setError] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; error?: string; kind: 'connection' | 'email' } | null>(null);

  const saveMutation = useMutation({
    mutationFn: () => apiFetch('/settings/smtp', {
      method: 'PUT',
      body: JSON.stringify({ host, port, encryption, username, password: password || undefined, fromEmail, fromName }),
    }),
    onSuccess: () => {
      setPassword('');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['smtp-config'] });
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const testConnectionMutation = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-connection', { method: 'POST' }),
    onSuccess: (result) => setTestResult({ ...result, kind: 'connection' }),
  });

  const testEmailMutation = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-email', { method: 'POST', body: JSON.stringify({ to: testEmailTo }) }),
    onSuccess: (result) => setTestResult({ ...result, kind: 'email' }),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/settings" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux paramètres</Link>
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900"><Mail size={22} />Configuration SMTP</h2>
        <p className="mt-1 text-sm text-slate-500">Envoyez vos campagnes de simulation depuis votre propre infrastructure d’envoi.</p>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
        <ShieldAlert size={15} className="mt-0.5 shrink-0" />
        Réservé aux campagnes de simulation autorisées. Le mot de passe est chiffré au repos et n’est jamais réaffiché en clair après enregistrement.
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Hôte SMTP</label>
            <input value={host} onChange={(e) => setHost(e.target.value)} disabled={!canManage} placeholder="smtp.exemple.fr" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Port</label>
            <input type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} disabled={!canManage} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-500">Chiffrement</label>
          <div className="flex gap-2">
            {(['NONE', 'STARTTLS', 'TLS'] as const).map((option) => (
              <button key={option} disabled={!canManage} onClick={() => setEncryption(option)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${encryption === option ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>{option}</button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Nom d&apos;utilisateur</label>
            <input value={username} onChange={(e) => setUsername(e.target.value)} disabled={!canManage} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Mot de passe {config?.hasPassword && <span className="text-slate-400">(déjà configuré)</span>}</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={!canManage} placeholder={config?.hasPassword ? '••••••••' : ''} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Adresse d&apos;expédition</label>
            <input type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} disabled={!canManage} placeholder="simulation@votre-domaine.fr" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Nom de l&apos;expéditeur</label>
            <input value={fromName} onChange={(e) => setFromName(e.target.value)} disabled={!canManage} placeholder="Équipe Sécurité" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          </div>
        </div>

        {config?.lastTestStatus && config.lastTestStatus !== 'UNTESTED' && (
          <div className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${config.lastTestStatus === 'SUCCESS' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
            {config.lastTestStatus === 'SUCCESS' ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            Dernier test : {config.lastTestStatus === 'SUCCESS' ? 'réussi' : `échec (${config.lastTestError ?? 'erreur inconnue'})`}
          </div>
        )}
        {testResult && (
          <div className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${testResult.success ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
            {testResult.success ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            {testResult.kind === 'connection' ? 'Connexion' : 'Envoi de test'} : {testResult.success ? 'réussi' : testResult.error}
          </div>
        )}

        {error && <p className="text-sm text-rose-600">{error}</p>}

        {canManage && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap gap-2">
              <button onClick={() => testConnectionMutation.mutate()} disabled={!config || testConnectionMutation.isPending} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">Tester la connexion</button>
              <div className="flex items-center gap-2">
                <input value={testEmailTo} onChange={(e) => setTestEmailTo(e.target.value)} placeholder="destinataire@test.fr" className="h-10 rounded-lg border border-slate-200 px-3 text-xs" />
                <button onClick={() => testEmailMutation.mutate()} disabled={!config || !testEmailTo || testEmailMutation.isPending} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">Envoyer un e-mail de test</button>
              </div>
            </div>
            <button onClick={() => saveMutation.mutate()} disabled={!host || !username || !fromEmail || !fromName || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        )}
      </div>
    </div>
  );
}
