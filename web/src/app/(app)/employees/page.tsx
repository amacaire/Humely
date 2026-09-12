"use client";

import { useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';

type Employee = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
};

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [email, setEmail] = useState('alice@example.com');
  const [firstName, setFirstName] = useState('Alice');
  const [lastName, setLastName] = useState('Martin');
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ data: Employee[] }>('/employees')
      .then((result) => setEmployees(result.data))
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Chargement impossible'));
  }, []);

  async function handleCreate() {
    try {
      const created = await apiFetch<Employee>('/employees', {
        method: 'POST',
        body: JSON.stringify({ email, firstName, lastName, groupIds: ['finance'] }),
      });
      setEmployees((current) => [...current, created]);
      setEmail('');
      setFirstName('');
      setLastName('');
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Création impossible');
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-2xl font-semibold text-slate-900">Employés</h2>
      <p className="mt-1 text-sm text-slate-500">Gérez les personnes rattachées à votre organisation.</p>
      <div className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-4">
        <input value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="Prénom" className="rounded-xl border border-slate-200 px-3 py-2" />
        <input value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Nom" className="rounded-xl border border-slate-200 px-3 py-2" />
        <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" className="rounded-xl border border-slate-200 px-3 py-2" />
        <button onClick={handleCreate} className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500">Ajouter</button>
      </div>
      {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
      <div className="mt-6 overflow-x-auto">
        <table className="min-w-full text-left text-sm text-slate-700">
          <thead className="bg-slate-50 text-slate-600"><tr><th className="px-4 py-3">Employé</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Groupe</th><th className="px-4 py-3">Statut</th></tr></thead>
          <tbody>
            {employees.map((employee) => (
              <tr key={employee.id} className="border-t border-slate-200">
                <td className="px-4 py-3 font-medium text-slate-900">{employee.firstName} {employee.lastName}</td>
                <td className="px-4 py-3">{employee.email}</td>
                <td className="px-4 py-3">Finance</td>
                <td className="px-4 py-3"><span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">{employee.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
