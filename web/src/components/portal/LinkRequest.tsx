"use client";

import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Check, Loader2, Mail } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { portalApi } from '../../lib/employee-portal';
import { EXAMPLE_ADDRESS, FAILURE_MESSAGE, LINK_EMAIL_SUBJECT_HINT, PROBLEM_MESSAGE, addressProblem, cleanAddress, failureOf, resendWait, type RequestFailure } from '../../lib/link-request';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2';

/**
 * "Recevoir mon lien": the way into the personal space — and the way back when a link is lost or expired. Two states in the same place: the question, then the answer.
 *
 * The API answers the same whether the address is known or not (and an address that asked too often within the hour is silently absorbed), so the confirmation says
 * "if this address is known…", never "e-mail sent". "Renvoyer le lien" is a real second request, made possible after a short wait; "Modifier l'adresse" goes back to the
 * form with what was typed. The address is only validated for its shape, gently, on submit — never while typing.
 */
export function LinkRequest({ title, description, organization }: { title: string; description: string; /** The organisation the e-mail came from (`?o=`): only its link is then sent. */ organization?: string | null }) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const input = useRef<HTMLInputElement>(null);
  const confirmTitle = useRef<HTMLHeadingElement>(null);
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState<{ message: string; field: boolean } | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(0);
  const [resend, setResend] = useState<{ ok: true } | { ok: false; message: string } | null>(null);
  const backToField = useRef(false);
  const request = useMutation({ mutationFn: (address: string) => portalApi.requestLink(address, organization) });

  // After the request: bring the reader to the answer (focus on its title, which is read out). After "Modifier": back in the field, its content selected.
  useEffect(() => {
    if (sentTo) confirmTitle.current?.focus();
    else if (backToField.current) { backToField.current = false; input.current?.focus(); input.current?.select(); }
  }, [sentTo]);
  // The countdown only runs while there is something to count.
  const wait = sentTo ? resendWait(sentAt, now) : 0;
  useEffect(() => {
    if (!sentTo || wait <= 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sentTo, wait]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (request.isPending) return; // one request at a time: a second tap or Enter changes nothing
    const found = addressProblem(email);
    if (found) { setProblem({ message: PROBLEM_MESSAGE[found], field: true }); input.current?.focus(); return; }
    const address = cleanAddress(email);
    setProblem(null);
    request.mutate(address, {
      onSuccess: () => { const at = Date.now(); setEmail(address); setSentTo(address); setSentAt(at); setNow(at); setResend(null); },
      onError: (cause) => { const kind: RequestFailure = failureOf(cause); setProblem({ message: FAILURE_MESSAGE[kind], field: kind === 'invalid' }); if (kind === 'invalid') input.current?.focus(); },
    });
  }

  function again() {
    if (request.isPending || wait > 0 || !sentTo) return;
    setResend(null);
    request.mutate(sentTo, {
      onSuccess: () => { const at = Date.now(); setSentAt(at); setNow(at); setResend({ ok: true }); },
      onError: (cause) => setResend({ ok: false, message: FAILURE_MESSAGE[failureOf(cause)] }),
    });
  }

  function edit() {
    request.reset();
    setSentTo(null);
    setResend(null);
    setProblem(null);
    backToField.current = true;
  }

  if (sentTo) {
    return (
      <div key="sent" className="lx-rise">
        <span aria-hidden className="flex size-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-700"><Mail size={22} strokeWidth={1.75} /></span>
        <h1 ref={confirmTitle} tabIndex={-1} className="mt-6 text-[1.75rem] font-semibold leading-[1.15] tracking-tight text-slate-950 outline-none sm:text-[2rem]">Vérifiez votre boîte mail</h1>
        <p className="mt-3 text-base leading-7 text-slate-600 sm:text-[17px] sm:leading-7">Si cette adresse est connue de votre organisation, un lien personnel vient de lui être envoyé. Ouvrez le message et cliquez sur le lien : vous arrivez directement dans votre espace.{!organization && ' Si votre adresse est connue de plusieurs organisations, un seul e-mail regroupe un lien pour chacune.'}</p>

        <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
          <span className="min-w-0 break-all text-[15px] font-medium text-slate-900"><span className="sr-only">Adresse saisie : </span>{sentTo}</span>
          <button type="button" onClick={edit} className={`-my-1 inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-sm font-semibold text-violet-700 hover:text-violet-900 hover:underline ${FOCUS}`}>Modifier<span className="sr-only"> l’adresse</span></button>
        </div>

        <p className="mt-6 text-sm leading-6 text-slate-600">Rien reçu au bout de quelques minutes ? Regardez dans vos courriers indésirables (l’objet se termine par « {LINK_EMAIL_SUBJECT_HINT} ») et vérifiez l’adresse ci-dessus. Si le message n’arrive toujours pas, contactez votre équipe informatique.</p>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={again} aria-disabled={wait > 0 || request.isPending} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 aria-disabled:cursor-not-allowed aria-disabled:border-slate-200 aria-disabled:bg-white aria-disabled:text-slate-500 ${FOCUS}`}>
            {request.isPending ? <><Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />Envoi…</> : wait > 0 ? <>Renvoyer le lien <span className="tabular-nums" aria-hidden>({wait} s)</span><span className="sr-only"> possible dans {wait} secondes</span></> : 'Renvoyer le lien'}
          </button>
          {resend?.ok && <p role="status" className="inline-flex items-center gap-1.5 text-sm text-slate-700"><Check size={16} aria-hidden className="text-emerald-700" />Nouvelle demande envoyée.</p>}
          {resend && !resend.ok && <p role="alert" className="inline-flex items-start gap-1.5 text-sm text-rose-700"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />{resend.message}</p>}
        </div>
      </div>
    );
  }

  return (
    <div key="form" className="lx-rise">
      <h1 className="text-[1.75rem] font-semibold leading-[1.15] tracking-tight text-slate-950 sm:text-[2rem]">{title}</h1>
      <p className="mt-3 text-base leading-7 text-slate-600 sm:text-[17px] sm:leading-7">{description}</p>

      <form noValidate onSubmit={submit} aria-busy={request.isPending} className="mt-8">
        <label htmlFor={inputId} className="block text-sm font-medium text-slate-900">Adresse e-mail professionnelle</label>
        <input
          ref={input} id={inputId} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" maxLength={255}
          placeholder={EXAMPLE_ADDRESS} value={email} onChange={(event) => { setEmail(event.target.value); if (problem) setProblem(null); }}
          aria-invalid={problem?.field || undefined} aria-describedby={problem ? errorId : undefined}
          className={`mt-2 h-12 w-full rounded-xl border bg-white px-4 text-base text-slate-950 outline-none transition-colors placeholder:text-slate-500 motion-reduce:transition-none ${problem?.field ? 'border-rose-500 focus:ring-2 focus:ring-rose-200' : 'border-slate-300 hover:border-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-200'}`}
        />
        {problem && <p id={errorId} role="alert" className="mt-2 flex items-start gap-1.5 text-sm leading-5 text-rose-700"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />{problem.message}</p>}

        <button type="submit" aria-disabled={request.isPending} className={`mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 text-base font-semibold text-white transition-colors hover:bg-violet-700 aria-disabled:cursor-wait aria-disabled:bg-violet-500 motion-reduce:transition-none ${FOCUS}`}>
          {request.isPending ? <><Loader2 size={18} aria-hidden className="animate-spin motion-reduce:animate-none" />Envoi en cours…</> : 'Recevoir mon lien'}
        </button>
      </form>
      <p className="mt-4 text-sm leading-6 text-slate-600">Sans compte à créer, sans mot de passe.</p>
    </div>
  );
}
