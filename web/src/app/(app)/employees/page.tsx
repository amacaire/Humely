"use client";

import Link from 'next/link';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';

type Group = { id: string; name: string; memberCount: number };
type Employee = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  groups: Array<{ id: string; name: string }>;
};

export default function EmployeesPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [newGroupName, setNewGroupName] = useState('');
  const [error, setError] = useState('');

  const { data: employeesResult, isLoading } = useQuery<{ data: Employee[] }>({
    queryKey: ['employees'],
    queryFn: () => apiFetch('/employees'),
  });
  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });

  const employees = employeesResult?.data ?? [];

  const createEmployee = useMutation({
    mutationFn: () => apiFetch('/employees', { method: 'POST', body: JSON.stringify({ email, firstName, lastName, groupIds: selectedGroupIds }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      setEmail(''); setFirstName(''); setLastName(''); setSelectedGroupIds([]); setError('');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const deleteEmployee = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  const createGroup = useMutation({
    mutationFn: () => apiFetch('/groups', { method: 'POST', body: JSON.stringify({ name: newGroupName }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      setNewGroupName('');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création du groupe impossible'),
  });

  const deleteGroup = useMutation({
    mutationFn: (id: string) => apiFetch(`/groups/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Suppression du groupe impossible'),
  });

  function toggleGroup(id: string) {
    setSelectedGroupIds((current) => (current.includes(id) ? current.filter((g) => g !== id) : [...current, id]));
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Employés</h2>
          <p className="mt-1 text-sm text-slate-500">Gérez les personnes rattachées à votre organisation.</p>
        </div>
        {canManage && (
          <Link href="/employees/import" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Upload size={15} />Importer un CSV
          </Link>
        )}
      </header>

      {canManage && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-sm font-bold text-slate-900">Groupes</h3>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {groups.map((group) => (
              <span key={group.id} className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
                {group.name} · {group.memberCount}
                <button onClick={() => deleteGroup.mutate(group.id)} title="Supprimer le groupe" className="text-slate-400 hover:text-rose-600"><X size={12} /></button>
              </span>
            ))}
            <div className="flex items-center gap-2">
              <input value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Nouveau groupe" className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs" />
              <button onClick={() => newGroupName.trim() && createGroup.mutate()} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">Ajouter</button>
            </div>
          </div>
        </div>
      )}

      {canManage && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-sm font-bold text-slate-900">Ajouter un employé</h3>
          <div className="mt-4 grid gap-3 md:grid-cols-4">
            <input value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="Prénom" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Nom" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <button onClick={() => createEmployee.mutate()} disabled={!email || !firstName || !lastName || createEmployee.isPending} className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50">
              <Plus size={15} />Ajouter
            </button>
          </div>
          {groups.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {groups.map((group) => (
                <button key={group.id} onClick={() => toggleGroup(group.id)} className={`rounded-full border px-3 py-1 text-xs font-medium ${selectedGroupIds.includes(group.id) ? 'border-sky-400 bg-sky-50 text-sky-700' : 'border-slate-200 text-slate-500'}`}>{group.name}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {isLoading && <p className="px-6 py-10 text-center text-sm text-slate-400">Chargement…</p>}
        {!isLoading && employees.length === 0 && (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-slate-700">Aucun employé</p>
            <p className="mt-1 text-sm text-slate-400">Importez votre équipe ou ajoutez votre premier employé.</p>
          </div>
        )}
        {!isLoading && employees.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 text-slate-600"><tr><th className="px-4 py-3">Employé</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Groupes</th><th className="px-4 py-3">Statut</th>{canManage && <th className="px-4 py-3" />}</tr></thead>
              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.id} className="border-t border-slate-200">
                    <td className="px-4 py-3 font-medium text-slate-900"><Link href={`/employees/${employee.id}`} className="hover:text-sky-600 hover:underline">{employee.firstName} {employee.lastName}</Link></td>
                    <td className="px-4 py-3">{employee.email}</td>
                    <td className="px-4 py-3">{employee.groups.length > 0 ? employee.groups.map((g) => g.name).join(', ') : '—'}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">{employee.status}</span></td>
                    {canManage && (
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => deleteEmployee.mutate(employee.id)} className="text-slate-400 hover:text-rose-600"><Trash2 size={15} /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
