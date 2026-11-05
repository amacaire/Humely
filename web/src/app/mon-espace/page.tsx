"use client";

import { OrgBrand } from '../../components/brand/OrgBrand';
import { RequestLinkForm } from '../../components/portal/RequestLinkForm';

/** /mon-espace with no link: the page anyone can come back to, whatever happened to their e-mails. */
export default function PortalEntryPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <header><OrgBrand product="Mon espace" /></header>
        <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="text-lg font-bold text-slate-900">Accéder à mon espace</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Vos formations et vos certificats, sans compte à créer. Indiquez votre adresse : le lien personnel vous est envoyé par e-mail.</p>
          <RequestLinkForm />
        </section>
      </div>
    </main>
  );
}
