"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { HumelyMark } from '../../../components/brand/HumelyLogo';
import { PublicApiError } from '../../../lib/api';
import { recapLinkApi } from '../../../lib/gamification-api';

/**
 * /recap/:token — opened from the links of a monthly Cyber League recap ("Voir mon espace", "Se désabonner"). Opening the page changes
 * nothing (mail scanners follow links): the person acts with a button.
 */
export default function RecapLinkPage() {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();
  const status = useQuery<Awaited<ReturnType<typeof recapLinkApi.status>>, PublicApiError>({ queryKey: ['recap-link', token], queryFn: () => recapLinkApi.status(token), retry: false });
  const change = useMutation({
    mutationFn: (subscribed: boolean) => recapLinkApi.setSubscribed(token, subscribed),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['recap-link', token] }),
  });
  const space = useMutation({ mutationFn: () => recapLinkApi.openSpace(token), onSuccess: ({ path }) => { window.location.href = path; } });
  const data = status.data;
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-lg space-y-6">
        <header className="flex items-center gap-2 text-sm font-bold text-slate-900"><HumelyMark height={30} decorative />Humely · Cyber League</header>
        <div role="status" className="rounded-3xl border border-slate-200 bg-white p-8 text-center">
          {status.isLoading && <p className="text-sm text-slate-500">Chargement…</p>}
          {status.error && <><h1 className="text-lg font-bold text-slate-900">Ce lien n’est plus valide</h1><p className="mt-2 text-sm leading-6 text-slate-600">Retrouvez votre progression depuis <Link href="/mon-espace" className="font-semibold text-violet-700 underline">votre espace</Link> : indiquez votre adresse, le lien vous est envoyé par e-mail.</p></>}
          {data && (
            <>
              <h1 className="text-lg font-bold text-slate-900">Récapitulatif mensuel de la Cyber League</h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {data.unsubscribed
                  ? `${data.firstName ? `${data.firstName}, vous` : 'Vous'} ne recevez plus le récapitulatif mensuel de ${data.orgName}. Vos points et votre progression restent consultables depuis votre espace.`
                  : `${data.firstName ? `${data.firstName}, vous` : 'Vous'} recevez en fin de mois un récapitulatif de vos points dans la Cyber League de ${data.orgName}.`}
              </p>
              <div className="mt-5 flex flex-col items-center gap-2.5">
                <button type="button" disabled={space.isPending} onClick={() => space.mutate()} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{space.isPending ? 'Chargement…' : 'Voir mon espace'}</button>
                <button type="button" disabled={change.isPending} onClick={() => change.mutate(data.unsubscribed)} className="min-h-11 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                  {data.unsubscribed ? 'Recevoir à nouveau le récapitulatif' : 'Ne plus recevoir ce récapitulatif'}
                </button>
              </div>
              {space.isError && <p role="alert" className="mt-3 text-sm text-rose-700">Votre espace n’a pas pu s’ouvrir. Réessayez.</p>}
              {change.isError && <p role="alert" className="mt-3 text-sm text-rose-700">La modification n’a pas pu être enregistrée. Réessayez.</p>}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
