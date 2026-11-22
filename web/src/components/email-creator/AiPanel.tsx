"use client";

import { ArrowLeft, Loader2, RefreshCw, Sparkles, Undo2, Wand2 } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { apiFetch, HttpError } from '../../lib/api';
import { generateTemplate, optimizeTemplateBrief, type GeneratedTemplate } from '../../lib/ai-assistant';
import { TEMPLATE_LANGUAGES } from '../../lib/template-languages';
import { Field, inputClass, Problem, primaryClass, secondaryClass, smallButtonClass } from '../campaign-wizard/ui';
import { TemplatePreview } from '../TemplatePreview';
import { IdentityFields, type Identity } from './IdentityFields';
import { chipClass, ReferenceImageField, Segmented, useReferenceImage } from './creator-ui';
import { aiErrorMessage, composeBrief, DESCRIPTION_MAX, describedEnough, DIFFICULTIES, SUGGESTIONS, TONES, variablesOf, type Difficulty, type Tone } from './creator-model';
import type { Mode } from './ModePicker';
import { EMAIL_VARIABLES } from './variables';

type Phase = 'compose' | 'generating' | 'draft';

/**
 * Creating from a description, in three phases: write (a description, a few optional guided choices), wait (the one honest thing that is known: the request is running),
 * and a draft to check (preview, name, subject, variables) before anything is saved. The generator is the existing one — `POST /ai/templates/generate` — and it still
 * only returns a draft: nothing is stored until « Créer le modèle ».
 */
export function AiPanel({ identity, onIdentity, attempted, onAttempt, onMode }: { identity: Identity; onIdentity: (patch: Partial<Identity>) => void; attempted: boolean; onAttempt: () => void; onMode: (mode: Mode) => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('compose');
  const [description, setDescription] = useState('');
  const [previousDescription, setPreviousDescription] = useState<string | null>(null);
  const [sender, setSender] = useState('');
  const [tone, setTone] = useState<Tone | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [goal, setGoal] = useState('');
  const [suggestionId, setSuggestionId] = useState<string | null>(null);
  const reference = useReferenceImage();
  const image = reference.image;
  const [draft, setDraft] = useState<GeneratedTemplate | null>(null);
  const [draftKey, setDraftKey] = useState(0);
  const [failure, setFailure] = useState<ReturnType<typeof aiErrorMessage> | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [createError, setCreateError] = useState('');
  const runRef = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failureRef = useRef<HTMLDivElement>(null);

  const languageLabel = identity.language === 'fr' ? null : TEMPLATE_LANGUAGES.find((l) => l.code === identity.language)?.label ?? null;
  const enough = describedEnough(description);
  const canGenerate = enough || image !== null;
  const brief = () => composeBrief({ description, sender, tone, difficulty, goal, language: languageLabel });

  // Moves the reading position to the new phase: a keyboard or screen-reader user otherwise stays on a button that no longer exists.
  useEffect(() => { if (phase !== 'compose' || draft) headingRef.current?.focus(); }, [phase, draft]);
  // A failed attempt brings its explanation into view: the button that was pressed is often a screen away from where the message appears.
  useEffect(() => { if (failure) { failureRef.current?.focus(); failureRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, [failure]);
  useEffect(() => {
    if (phase !== 'generating') return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  const generation = useMutation({
    mutationFn: (run: number) => generateTemplate('EMAIL', brief(), image?.file).then((result) => ({ run, result })),
    onSuccess: ({ run, result }) => {
      if (run !== runRef.current) return; // cancelled meanwhile: the answer is ignored
      const category = SUGGESTIONS.find((s) => s.id === suggestionId)?.category;
      setDraft(result);
      setDraftKey((k) => k + 1);
      onIdentity({ name: result.name || identity.name, subject: result.subject || identity.subject, ...(category ? { category } : {}) });
      setFailure(null);
      setPhase('draft');
    },
    onError: (cause, run) => {
      if (run !== runRef.current) return;
      setFailure(aiErrorMessage(cause instanceof HttpError ? cause : { message: cause instanceof Error ? cause.message : undefined }));
      setPhase(draft ? 'draft' : 'compose');
    },
  });

  const start = () => {
    if (!canGenerate || generation.isPending) return;
    runRef.current += 1;
    setFailure(null);
    setElapsed(0);
    setPhase('generating');
    generation.mutate(runRef.current);
  };
  const cancel = () => { runRef.current += 1; generation.reset(); setPhase(draft ? 'draft' : 'compose'); };

  const optimize = useMutation({
    mutationFn: () => optimizeTemplateBrief('EMAIL', description.trim()),
    onSuccess: (better) => { setPreviousDescription(description); setDescription(better.slice(0, DESCRIPTION_MAX)); },
  });

  const create = useMutation({
    mutationFn: () => apiFetch<{ id: string }>('/email-templates', { method: 'POST', body: JSON.stringify({ name: identity.name.trim(), subject: identity.subject.trim(), category: identity.category, language: identity.language, contentType: 'HTML', editorMode: 'VISUAL', blocks: draft?.blocks, isActive: true }) }),
    onSuccess: (created) => router.push(`/email-templates/${created.id}/editor`),
    onError: (cause) => setCreateError(cause instanceof Error ? cause.message : 'Création impossible : réessayez.'),
  });
  const createReady = identity.name.trim().length > 0 && identity.subject.trim().length > 0;
  const submit = () => { onAttempt(); setCreateError(''); if (createReady && draft && !create.isPending) create.mutate(); };

  const preview = useQuery({
    queryKey: ['email-creator-preview', draftKey],
    queryFn: () => apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: draft?.blocks, templateKind: 'EMAIL' }) }),
    enabled: draft !== null && phase === 'draft',
    staleTime: Infinity,
    retry: 1,
  });

  const failureBox = failure && (
    <div ref={failureRef} tabIndex={-1} role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm outline-none text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
      <p className="font-semibold">{failure.title}</p>
      <p className="mt-1 leading-5">{failure.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {failure.manual
          ? <button type="button" onClick={() => onMode('visual')} className={smallButtonClass}>Créer à la main, sur une page blanche</button>
          : <button type="button" onClick={start} disabled={!canGenerate} className={smallButtonClass}><RefreshCw size={14} aria-hidden />Réessayer</button>}
      </div>
    </div>
  );

  if (phase === 'generating') {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center rounded-2xl border border-dashed border-violet-200 bg-violet-50/50 px-6 py-14 text-center dark:border-violet-500/30 dark:bg-violet-500/5">
        <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"><Loader2 size={22} className="animate-spin motion-reduce:animate-none" /></span>
        <h3 ref={headingRef} tabIndex={-1} className="mt-5 text-lg font-semibold text-slate-900 outline-none dark:text-slate-100">L’IA rédige votre brouillon…</h3>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">La demande est en cours de traitement. Cela peut prendre plus d’une minute : vous pouvez rester sur cette page. Rien n’est enregistré avant votre validation.</p>
        <p className="mt-3 text-xs tabular-nums text-slate-500 dark:text-slate-400">{elapsed} s écoulées</p>
        <button type="button" onClick={cancel} className={`${secondaryClass} mt-6`}>Annuler</button>
      </div>
    );
  }

  if (phase === 'draft' && draft) {
    const { used, unknown } = variablesOf(draft.blocks, EMAIL_VARIABLES);
    return (
      <div className="space-y-6">
        <div>
          <h3 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-slate-900 outline-none dark:text-slate-100">Votre brouillon est prêt</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">Vérifiez l’aperçu et le nom proposé. <strong className="font-semibold text-slate-700 dark:text-slate-300">Rien n’est enregistré</strong> tant que vous n’avez pas créé le modèle ; vous pourrez ensuite tout modifier, bloc par bloc.</p>
        </div>
        {failureBox}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            {preview.isLoading && <div role="status" className="h-72 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement de l’aperçu…</span></div>}
            {preview.isError && <Problem>L’aperçu n’a pas pu se charger. Le brouillon est intact : vous pouvez tout de même créer le modèle et le voir dans l’éditeur.</Problem>}
            {preview.data && <TemplatePreview html={preview.data.html} subject={identity.subject} defaultDevice="mobile" />}
          </div>
          <div className="space-y-5">
            <IdentityFields value={identity} onChange={onIdentity} showErrors={attempted} />
            <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Variables utilisées</p>
              {used.length > 0 ? <ul className="mt-2 flex flex-wrap gap-1.5">{used.map((v) => <li key={v.token} title={v.label} className="rounded-md bg-white px-2 py-1 font-mono text-xs text-violet-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-violet-300 dark:ring-slate-700">{`{{${v.token}}}`}</li>)}</ul> : <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Aucune : le message est identique pour tous.</p>}
              {unknown.length > 0 && <p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-300">Variable inconnue : {unknown.map((t) => `{{${t}}}`).join(', ')}. Elle s’affichera telle quelle ; corrigez-la dans l’éditeur.</p>}
            </div>
          </div>
        </div>
        {createError && <Problem>{createError}</Problem>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setFailure(null); setPhase('compose'); }} className={secondaryClass}><ArrowLeft size={15} aria-hidden />Modifier la description</button>
            <button type="button" onClick={start} disabled={!canGenerate} className={secondaryClass}><RefreshCw size={15} aria-hidden />Générer une autre version</button>
          </div>
          <button type="button" onClick={submit} disabled={create.isPending} className={primaryClass}>{create.isPending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{create.isPending ? 'Création…' : 'Créer et ouvrir l’éditeur'}</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); start(); }} className="space-y-8">
      <h3 ref={headingRef} tabIndex={-1} className="sr-only">Décrire le message</h3>
      {draft && <p className="rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">Votre brouillon précédent est conservé. <button type="button" onClick={() => setPhase('draft')} className="font-semibold underline underline-offset-2">Revenir au brouillon</button></p>}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label htmlFor="ai-description" className="text-sm font-semibold text-slate-800 dark:text-slate-200">Décrivez le message à simuler</label>
          <div className="flex items-center gap-2">
            {previousDescription !== null && <button type="button" onClick={() => { setDescription(previousDescription); setPreviousDescription(null); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-200"><Undo2 size={14} aria-hidden />Annuler l’amélioration</button>}
            <button type="button" onClick={() => optimize.mutate()} disabled={!enough || optimize.isPending} className={smallButtonClass}>{optimize.isPending ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Wand2 size={14} aria-hidden />}{optimize.isPending ? 'Amélioration…' : 'Améliorer la description'}</button>
          </div>
        </div>
        <textarea id="ai-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={DESCRIPTION_MAX} rows={6} aria-describedby="ai-description-help" placeholder="Ex. Un faux e-mail de la DSI qui demande de réinitialiser son mot de passe avant expiration, ton urgent mais professionnel." className="min-h-36 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[15px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="ai-description-help" className="text-sm leading-5 text-slate-500 dark:text-slate-400">Qui écrit, pourquoi, et ce que le collaborateur doit faire (cliquer, ouvrir, répondre).</p>
          <span className="text-xs tabular-nums text-slate-400 dark:text-slate-500" aria-hidden>{description.length} / {DESCRIPTION_MAX}</span>
        </div>
        {optimize.isError && <Problem>{optimize.error instanceof Error ? optimize.error.message : 'Amélioration impossible : réessayez.'}</Problem>}
        <div>
          <p className="mb-2 text-sm font-medium text-slate-600 dark:text-slate-400">Ou partez d’un exemple à ajuster</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => <button key={s.id} type="button" aria-pressed={suggestionId === s.id} onClick={() => { setDescription(s.text); setSuggestionId(s.id); setPreviousDescription(null); }} className={chipClass(suggestionId === s.id)}>{s.label}</button>)}
          </div>
        </div>
      </div>

      <fieldset className="space-y-5 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <legend className="px-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Affiner <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Expéditeur imité" optional hint="Ex. la DSI, un fournisseur, un transporteur.">
            {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} value={sender} onChange={(e) => setSender(e.target.value)} maxLength={120} className={inputClass} />}
          </Field>
          <Field label="Langue du message">
            {({ id, describedBy }) => <select id={id} aria-describedby={describedBy} value={identity.language} onChange={(e) => onIdentity({ language: e.target.value })} className={inputClass}>{TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>}
          </Field>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium text-slate-700 dark:text-slate-300">Ton</p><Segmented label="Ton" value={tone} onChange={setTone} options={TONES} /></div>
        <div className="space-y-2"><p className="text-sm font-medium text-slate-700 dark:text-slate-300">Difficulté</p><Segmented label="Difficulté" value={difficulty} onChange={setDifficulty} options={DIFFICULTIES} />{difficulty && <p className="text-sm text-slate-500 dark:text-slate-400">{DIFFICULTIES.find((d) => d.value === difficulty)?.hint}</p>}</div>
        <Field label="Ce que les collaborateurs doivent repérer" optional hint="Ex. un lien vers un faux portail, une urgence artificielle.">
          {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={200} className={inputClass} />}
        </Field>
        <ReferenceImageField state={reference} imitates="L’IA s’en inspire pour reproduire un message similaire ; la description peut rester vide." />
      </fieldset>

      {failureBox}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
        <p className="max-w-md text-sm leading-5 text-slate-500 dark:text-slate-400">{canGenerate ? 'L’IA propose un brouillon : vous le vérifiez avant de créer quoi que ce soit.' : 'Décrivez le message en quelques mots (ou joignez une image) pour continuer.'}</p>
        <button type="submit" disabled={!canGenerate} className={primaryClass}><Sparkles size={15} aria-hidden />Générer le brouillon</button>
      </div>
    </form>
  );
}
