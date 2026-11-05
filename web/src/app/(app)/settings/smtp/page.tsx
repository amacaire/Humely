"use client";

import { CheckCircle2, Mail, ShieldAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { HelpLink } from '../../../../components/help/HelpLink';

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

  if (isLoading) return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement…</div>;

  // Keyed so a save-triggered refetch that changes hasPassword/lastTestStatus doesn't wipe
  // whatever the user is mid-typing; only an actual config swap (there is none here) would remount.
  return <SmtpForm config={config ?? null} />;
}

function SmtpForm({ config }: { config: SmtpConfig }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canManage = hasPermission('smtp.edit');
  const canTest = hasPermission('smtp.test');
  const canSendTest = hasPermission('smtp.send_test');
  const queryClient = useQueryClient();

  const [host, setHost] = useState(config?.host ?? '');
  const [hostTouched, setHostTouched] = useState(false);
  const [port, setPort] = useState(config?.port ?? 587);
  const [encryption, setEncryption] = useState<'NONE' | 'STARTTLS' | 'TLS'>(config?.encryption ?? 'STARTTLS');
  const [username, setUsername] = useState(config?.username ?? '');
  const [password, setPassword] = useState('');
  const [fromEmail, setFromEmail] = useState(config?.fromEmail ?? '');
  const [fromEmailTouched, setFromEmailTouched] = useState(false);
  const [fromName, setFromName] = useState(config?.fromName ?? '');
  const [testEmailTo, setTestEmailTo] = useState('');
  const [error, setError] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; error?: string; kind: 'connection' | 'email' } | null>(null);

  const saveMutation = useMutation({
    mutationFn: () => apiFetch('/settings/smtp', {
      method: 'PUT',
      body: JSON.stringify({ host, port, encryption, username, password: password || undefined, fromEmail, fromName }),
    }),
    onSuccess: async () => {
      setPassword('');
      setError('');
      setTestResult(null);
      // Explicit refetch (not just invalidate) so the confirmation the user sees is
      // genuinely a fresh read-back from the database, not an optimistic assumption.
      await queryClient.refetchQueries({ queryKey: ['smtp-config'] });
      toast.success('Configuration SMTP enregistrée.');
    },
    onError: (cause) => {
      const message = cause instanceof Error ? cause.message : 'Enregistrement impossible';
      setError(message);
      toast.error(message);
    },
  });

  const testConnectionMutation = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-connection', { method: 'POST' }),
    onSuccess: async (result) => {
      setTestResult({ ...result, kind: 'connection' });
      if (result.success) toast.success('Connexion SMTP réussie.');
      else toast.error(result.error ?? 'Connexion SMTP impossible.');
      await queryClient.refetchQueries({ queryKey: ['smtp-config'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Test de connexion impossible'),
  });

  const testEmailMutation = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-email', { method: 'POST', body: JSON.stringify({ to: testEmailTo }) }),
    onSuccess: async (result) => {
      setTestResult({ ...result, kind: 'email' });
      if (result.success) toast.success(`E-mail de test envoyé à ${testEmailTo}.`);
      else toast.error(result.error ?? "Échec de l'envoi de l'e-mail de test.");
      await queryClient.refetchQueries({ queryKey: ['smtp-config'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : "Échec de l'envoi de l'e-mail de test"),
  });

  const hostError = hostTouched && !host.trim() ? "L'hôte SMTP est obligatoire." : null;
  const fromEmailError = fromEmailTouched && fromEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail) ? 'Adresse e-mail invalide.' : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-slate-100"><Mail size={22} />Configuration SMTP</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Envoyez vos campagnes de simulation depuis votre propre infrastructure d’envoi.</p>
        <p className="mt-2"><HelpLink slug="configurer-serveur-envoi" label="Guide : configurer le serveur d’envoi" /></p>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
        <ShieldAlert size={15} className="mt-0.5 shrink-0" />
        Réservé aux campagnes de simulation autorisées. Le mot de passe est chiffré au repos et n’est jamais réaffiché en clair après enregistrement.
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Hôte SMTP</label>
            <input
              value={host}
              onChange={(e) => setHost(e.target.value)}
              onBlur={() => setHostTouched(true)}
              disabled={!canManage}
              placeholder="smtp.exemple.fr"
              className={`h-11 w-full rounded-lg border px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800 ${hostError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-800'}`}
            />
            {hostError && <p className="mt-1 text-xs text-rose-600">{hostError}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Port</label>
            <input type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} disabled={!canManage} className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Chiffrement</label>
          <div className="flex gap-2">
            {(['NONE', 'STARTTLS', 'TLS'] as const).map((option) => (
              <button key={option} disabled={!canManage} onClick={() => setEncryption(option)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${encryption === option ? 'bg-slate-900 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}>{option}</button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Nom d&apos;utilisateur</label>
            <input value={username} onChange={(e) => setUsername(e.target.value)} disabled={!canManage} className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Mot de passe {config?.hasPassword && <span className="text-slate-400 dark:text-slate-500">(déjà configuré)</span>}</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={!canManage} placeholder={config?.hasPassword ? '••••••••' : ''} className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Adresse d&apos;expédition</label>
            <input
              type="email"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              onBlur={() => setFromEmailTouched(true)}
              disabled={!canManage}
              placeholder="simulation@votre-domaine.fr"
              className={`h-11 w-full rounded-lg border px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800 ${fromEmailError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-800'}`}
            />
            {fromEmailError && <p className="mt-1 text-xs text-rose-600">{fromEmailError}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Nom de l&apos;expéditeur</label>
            <input value={fromName} onChange={(e) => setFromName(e.target.value)} disabled={!canManage} placeholder="Équipe Sécurité" className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />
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

        {(canManage || canTest || canSendTest) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex flex-wrap gap-2">
              {canTest && <button onClick={() => testConnectionMutation.mutate()} disabled={!config || testConnectionMutation.isPending} className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40">Tester la connexion</button>}
              {canSendTest && (
                <div className="flex items-center gap-2">
                  <input value={testEmailTo} onChange={(e) => setTestEmailTo(e.target.value)} placeholder="destinataire@test.fr" className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs" />
                  <button onClick={() => testEmailMutation.mutate()} disabled={!config || !testEmailTo || testEmailMutation.isPending} className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40">Envoyer un e-mail de test</button>
                </div>
              )}
            </div>
            {canManage && (
              <button
                onClick={() => { setHostTouched(true); setFromEmailTouched(true); if (host.trim() && username.trim() && fromEmail.trim() && fromName.trim() && !fromEmailError) saveMutation.mutate(); }}
                disabled={!host.trim() || !username.trim() || !fromEmail.trim() || !fromName.trim() || Boolean(fromEmailError) || saveMutation.isPending}
                className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
