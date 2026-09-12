"use client";

import Link from 'next/link';
import { Mail } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';

type Organization = { id: string; name: string; industry: string | null; companySize: string | null; country: string; timezone: string };
type Member = { id: string; email: string; name: string; role: 'OWNER' | 'ADMIN' | 'ANALYST' };
type EmailDomain = { domain: string; status: 'NOT_CONFIGURED' | 'PENDING' | 'VERIFIED' | 'FAILED'; verifiedAt: string | null } | null;
type Employee = { id: string; email: string; firstName: string; lastName: string };

const roleLabels: Record<string, string> = { OWNER: 'Propriétaire', ADMIN: 'Administrateur', ANALYST: 'Analyste' };
const domainStatusLabels: Record<string, string> = { NOT_CONFIGURED: 'Non configuré', PENDING: 'En attente de vérification', VERIFIED: 'Vérifié', FAILED: 'Échec de vérification' };

export default function SettingsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const { data: members = [] } = useQuery<Member[]>({ queryKey: ['members'], queryFn: () => apiFetch('/organizations/members') });
  const { data: emailDomain } = useQuery<EmailDomain>({ queryKey: ['email-domain'], queryFn: () => apiFetch('/onboarding/email-domain') });

  // No effect needed: the input is "controlled" by the query result until the user edits it,
  // at which point the local override takes over — this survives the async data load cleanly.
  const [orgNameOverride, setOrgNameOverride] = useState<string | null>(null);
  const orgName = orgNameOverride ?? organization?.name ?? '';
  const [domain, setDomain] = useState('');
  const [dnsRecord, setDnsRecord] = useState<{ name: string; value: string } | null>(null);
  const [error, setError] = useState('');

  const updateOrg = useMutation({
    mutationFn: () => apiFetch('/organizations/me', { method: 'PATCH', body: JSON.stringify({ name: orgName }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['organization', 'me'] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });

  const registerDomain = useMutation({
    mutationFn: () => apiFetch<{ dnsRecord: { name: string; value: string } }>('/onboarding/email-domain', { method: 'POST', body: JSON.stringify({ domain }) }),
    onSuccess: (result) => {
      setDnsRecord(result.dnsRecord);
      queryClient.invalidateQueries({ queryKey: ['email-domain'] });
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const verifyDomain = useMutation({
    mutationFn: () => apiFetch('/onboarding/email-domain/verify', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['email-domain'] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Vérification impossible'),
  });

  const updateRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => apiFetch(`/organizations/members/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Mise à jour du rôle impossible'),
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const changePassword = useMutation({
    mutationFn: () => apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
    onSuccess: () => {
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setError('');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Changement de mot de passe impossible'),
  });

  const { data: employeesResult } = useQuery<{ data: Employee[] }>({ queryKey: ['employees'], queryFn: () => apiFetch('/employees'), enabled: canManage });
  const employees = employeesResult?.data ?? [];
  const [privacyEmployeeId, setPrivacyEmployeeId] = useState('');
  const [exportedData, setExportedData] = useState<unknown>(null);

  const exportEmployee = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}/export`),
    onSuccess: setExportedData,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Export impossible'),
  });

  const eraseEmployee = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}/erase`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setPrivacyEmployeeId('');
      setExportedData(null);
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Suppression des données impossible'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">Paramètres</h2>
        <p className="mt-1 text-sm text-slate-500">Configurez votre organisation, votre équipe et votre domaine d’envoi.</p>
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-sm font-bold text-slate-900">Organisation</h3>
        <div className="mt-4 flex flex-wrap gap-3">
          <input value={orgName} onChange={(e) => setOrgNameOverride(e.target.value)} disabled={!canManage} className="min-w-[240px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50" />
          {canManage && <button onClick={() => updateOrg.mutate()} disabled={updateOrg.isPending} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Enregistrer</button>}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Configuration SMTP</h3>
          <Link href="/settings/smtp" className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Mail size={13} />Configurer</Link>
        </div>
        <p className="mt-1 text-sm text-slate-500">Envoyez vos campagnes depuis votre propre serveur d’envoi.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-sm font-bold text-slate-900">Domaine d’envoi</h3>
        <p className="mt-1 text-sm text-slate-500">Vérifiez un domaine avant de lancer de vraies campagnes.</p>
        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
          <p className="text-sm font-medium text-slate-800">{emailDomain?.domain ?? 'Aucun domaine configuré'}</p>
          <p className="mt-1 text-xs text-slate-500">{domainStatusLabels[emailDomain?.status ?? 'NOT_CONFIGURED']}</p>
        </div>
        {canManage && (
          <div className="mt-4 flex flex-wrap gap-3">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="exemple.fr" className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <button onClick={() => domain.trim() && registerDomain.mutate()} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Enregistrer le domaine</button>
            {emailDomain?.domain && <button onClick={() => verifyDomain.mutate()} disabled={verifyDomain.isPending} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Vérifier</button>}
          </div>
        )}
        {dnsRecord && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            <p className="font-semibold">Ajoutez cet enregistrement TXT à votre zone DNS :</p>
            <p className="mt-2 font-mono">{dnsRecord.name}</p>
            <p className="mt-1 font-mono break-all">{dnsRecord.value}</p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-sm font-bold text-slate-900">Membres de l’équipe</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-500"><tr><th className="py-2">Nom</th><th className="py-2">Email</th><th className="py-2">Rôle</th></tr></thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id} className="border-t border-slate-100">
                  <td className="py-2 font-medium text-slate-800">{member.name}</td>
                  <td className="py-2 text-slate-500">{member.email}</td>
                  <td className="py-2">
                    {isOwner ? (
                      <select value={member.role} onChange={(e) => updateRole.mutate({ id: member.id, role: e.target.value })} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">
                        {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{roleLabels[member.role]}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-sm font-bold text-slate-900">Sécurité</h3>
        <p className="mt-1 text-sm text-slate-500">Changez votre mot de passe.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Mot de passe actuel" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Nouveau mot de passe (8 caractères min.)" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        {passwordSuccess && <p className="mt-2 text-sm text-emerald-700">Mot de passe mis à jour.</p>}
        <button
          onClick={() => { setPasswordSuccess(false); changePassword.mutate(); }}
          disabled={!currentPassword || newPassword.length < 8 || changePassword.isPending}
          className="mt-4 rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          Changer le mot de passe
        </button>
      </section>

      {canManage && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-sm font-bold text-slate-900">Confidentialité des données employés</h3>
          <p className="mt-1 text-sm text-slate-500">Exportez ou supprimez les données personnelles d’un employé (droit RGPD).</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <select value={privacyEmployeeId} onChange={(e) => { setPrivacyEmployeeId(e.target.value); setExportedData(null); }} className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="">Sélectionner un employé…</option>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.firstName} {employee.lastName} ({employee.email})</option>)}
            </select>
            <button onClick={() => privacyEmployeeId && exportEmployee.mutate(privacyEmployeeId)} disabled={!privacyEmployeeId} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">Exporter les données</button>
            <button
              onClick={() => privacyEmployeeId && confirm('Cette action anonymise définitivement les données personnelles de cet employé. Continuer ?') && eraseEmployee.mutate(privacyEmployeeId)}
              disabled={!privacyEmployeeId}
              className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600 disabled:opacity-40"
            >
              Supprimer les données
            </button>
          </div>
          {Boolean(exportedData) && (
            <pre className="mt-4 max-h-64 overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">{JSON.stringify(exportedData, null, 2)}</pre>
          )}
        </section>
      )}
    </div>
  );
}
