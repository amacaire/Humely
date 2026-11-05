"use client";

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { portalApi } from '../../lib/employee-portal';

/** "Recevoir mon lien": the way back when a link is lost or expired. The answer is the same whether the address is known or not. */
export function RequestLinkForm() {
  const [email, setEmail] = useState('');
  const request = useMutation({ mutationFn: () => portalApi.requestLink(email.trim()) });
  if (request.isSuccess) {
    return <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">Si cette adresse est connue de votre organisation, un lien vient de lui être envoyé. Pensez à regarder vos courriers indésirables. Rien reçu après quelques minutes ? Contactez votre équipe informatique.</p>;
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); request.mutate(); }} className="mx-auto mt-5 max-w-sm space-y-3 text-left">
      <label htmlFor="portal-email" className="block text-sm font-semibold text-slate-800">Votre adresse e-mail professionnelle</label>
      <input id="portal-email" type="email" required autoComplete="email" maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400" />
      <button type="submit" disabled={request.isPending} className="min-h-11 w-full rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-50">{request.isPending ? 'Envoi…' : 'Recevoir mon lien'}</button>
      {request.isError && <p role="alert" className="text-sm text-rose-700">La demande n’a pas abouti. Vérifiez l’adresse, puis réessayez dans une minute.</p>}
    </form>
  );
}
