'use client';

import { FormEvent, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { publicApiFetch, PublicApiError } from '../../lib/api';
import { trackMarketingEvent } from '../../lib/marketing-analytics';

const TOPICS: { value: string; label: string; placeholder: string }[] = [
  { value: 'devis', label: 'Demande de devis', placeholder: 'Indiquez votre effectif, le nombre d’organisations à gérer et vos besoins particuliers.' },
  { value: 'produit', label: 'Question sur le produit', placeholder: 'Comment pouvons-nous vous aider ?' },
  { value: 'tarification', label: 'Tarification', placeholder: 'Quelle est votre question sur les offres ou la facturation ?' },
  { value: 'partenaire', label: 'Je suis un cabinet, un revendeur ou un prestataire', placeholder: 'Décrivez votre activité et le nombre de clients à accompagner.' },
  { value: 'autre', label: 'Autre', placeholder: 'Comment pouvons-nous vous aider ?' },
];

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100';

export function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  // `?sujet=devis` (links of the site) preselects the topic; anything unknown falls back to the product question.
  const requested = useSearchParams().get('sujet');
  const [topic, setTopic] = useState(TOPICS.some((t) => t.value === requested) ? (requested as string) : 'produit');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot — kept empty by real visitors, hidden via CSS below
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await publicApiFetch('/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, organizationName: organizationName || undefined, topic, message, website }),
      });
      trackMarketingEvent('contact_submitted', { topic });
      setSent(true);
    } catch (cause) {
      setError(cause instanceof PublicApiError ? cause.message : 'Envoi impossible, merci de réessayer.');
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-6 py-10 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden />
        <h2 className="mt-4 text-lg font-bold text-slate-950">Message envoyé</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Merci, votre message a bien été transmis à l’équipe Humely. Nous répondons généralement en moins d’un jour ouvré.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      {/* Honeypot: invisible to a real visitor (off-screen, never focusable), filled only by bots. */}
      <div className="absolute left-[-9999px] top-auto h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Ne pas remplir</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="mb-1.5 block text-xs font-semibold text-slate-600">Nom</label>
          <input id="contact-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Jeanne Martin" className={inputClass} />
        </div>
        <div>
          <label htmlFor="contact-email" className="mb-1.5 block text-xs font-semibold text-slate-600">Email</label>
          <input id="contact-email" value={email} onChange={(e) => setEmail(e.target.value)} required type="email" placeholder="vous@entreprise.com" className={inputClass} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-org" className="mb-1.5 block text-xs font-semibold text-slate-600">Entreprise <span className="font-normal text-slate-600">(optionnel)</span></label>
          <input id="contact-org" value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} placeholder="Acme SAS" className={inputClass} />
        </div>
        <div>
          <label htmlFor="contact-topic" className="mb-1.5 block text-xs font-semibold text-slate-600">Sujet</label>
          <select id="contact-topic" value={topic} onChange={(e) => setTopic(e.target.value)} className={inputClass}>
            {TOPICS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="contact-message" className="mb-1.5 block text-xs font-semibold text-slate-600">Message</label>
        <textarea id="contact-message" value={message} onChange={(e) => setMessage(e.target.value)} required minLength={10} rows={5} placeholder={TOPICS.find((t) => t.value === topic)?.placeholder} className={inputClass} />
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <button disabled={loading} className="group flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-7">
        {loading ? 'Envoi…' : 'Envoyer le message'}<ArrowRight className="h-4 w-4" aria-hidden />
      </button>
    </form>
  );
}
