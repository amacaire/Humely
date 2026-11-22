"use client";

import { ArrowLeft, Check, Loader2, RefreshCw, Sparkles, Undo2, Wand2 } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, HttpError } from '../../lib/api';
import { generateTemplate, optimizeTemplateBrief, type GeneratedTemplate } from '../../lib/ai-assistant';
import { BLOCK_LABELS } from '../../lib/template-blocks';
import { TEMPLATE_LANGUAGES } from '../../lib/template-languages';
import { Field, inputClass, Problem, primaryClass, secondaryClass, smallButtonClass } from '../campaign-wizard/ui';
import { aiErrorMessage, DESCRIPTION_MAX, describedEnough, variablesOf } from '../email-creator/creator-model';
import { chipClass, ReferenceImageField, Segmented, useReferenceImage } from '../email-creator/creator-ui';
import { IdentityFields, type Identity } from '../email-creator/IdentityFields';
import type { Mode } from '../email-creator/ModePicker';
import { EMAIL_VARIABLES } from '../email-creator/variables';
import { BLOCK_ICONS } from '../studio/block-icons';
import { TemplatePreview } from '../TemplatePreview';
import { ACCENTS, LOOKS, PAGE_DIFFICULTIES, PAGE_ELEMENTS, PAGE_SUGGESTIONS, PAGE_TONES, applyLook, composePageBrief, draftAccent, draftStructure, isHexColor, type LookId, type PageDifficulty, type PageElementId, type PageTone } from './page-model';

type Phase = 'compose' | 'generating' | 'draft';

/**
 * Creating a landing page from a description, in three phases: write (a description, a few optional choices about what the page contains and how it reads), wait, and a draft to
 * check and dress — its look and its colour are chosen here, on the real render, before the Studio opens on it. The generator is the existing one
 * (`POST /ai/templates/generate`, kind LANDING_PAGE); nothing is stored until « Créer et ouvrir l'éditeur ».
 */
export function PageAiPanel({ identity, onIdentity, attempted, onAttempt, onMode }: { identity: Identity; onIdentity: (patch: Partial<Identity>) => void; attempted: boolean; onAttempt: () => void; onMode: (mode: Mode) => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('compose');
  const [description, setDescription] = useState('');
  const [previousDescription, setPreviousDescription] = useState<string | null>(null);
  const [service, setService] = useState('');
  const [elements, setElements] = useState<PageElementId[]>([]);
  const [tone, setTone] = useState<PageTone | null>(null);
  const [difficulty, setDifficulty] = useState<PageDifficulty | null>(null);
  const [goal, setGoal] = useState('');
  const [suggestionId, setSuggestionId] = useState<string | null>(null);
  const reference = useReferenceImage();
  const image = reference.image;
  const [draft, setDraft] = useState<GeneratedTemplate | null>(null);
  const [draftKey, setDraftKey] = useState(0);
  const [look, setLook] = useState<LookId>('card');
  const [accent, setAccent] = useState('#2563eb');
  // The preview follows a colour a moment after it stops moving: a colour picker fires on every pixel of its drag.
  const [shownAccent, setShownAccent] = useState('#2563eb');
  const [failure, setFailure] = useState<ReturnType<typeof aiErrorMessage> | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [createError, setCreateError] = useState('');
  const runRef = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failureRef = useRef<HTMLDivElement>(null);

  const languageLabel = identity.language === 'fr' ? null : TEMPLATE_LANGUAGES.find((l) => l.code === identity.language)?.label ?? null;
  const enough = describedEnough(description);
  const canGenerate = enough || image !== null;
  const brief = () => composePageBrief({ description, service, elements, tone, difficulty, goal, language: languageLabel });

  useEffect(() => { if (phase !== 'compose' || draft) headingRef.current?.focus(); }, [phase, draft]);
  useEffect(() => { if (failure) { failureRef.current?.focus(); failureRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, [failure]);
  useEffect(() => {
    if (phase !== 'generating') return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    const timer = setTimeout(() => setShownAccent(accent), 250);
    return () => clearTimeout(timer);
  }, [accent]);

  const generation = useMutation({
    mutationFn: (run: number) => generateTemplate('LANDING_PAGE', brief(), image?.file).then((result) => ({ run, result })),
    onSuccess: ({ run, result }) => {
      if (run !== runRef.current) return; // cancelled meanwhile: the answer is ignored
      const category = PAGE_SUGGESTIONS.find((s) => s.id === suggestionId)?.category;
      const colour = draftAccent(result.blocks);
      setDraft(result); setDraftKey((k) => k + 1); setLook('card'); setAccent(colour); setShownAccent(colour);
      onIdentity({ name: result.name || identity.name, ...(category ? { category } : {}) });
      setFailure(null); setPhase('draft');
    },
    onError: (cause, run) => {
      if (run !== runRef.current) return;
      setFailure(aiErrorMessage(cause instanceof HttpError ? cause : { message: cause instanceof Error ? cause.message : undefined }));
      setPhase(draft ? 'draft' : 'compose');
    },
  });
  const start = () => {
    if (!canGenerate || generation.isPending) return;
    runRef.current += 1; setFailure(null); setElapsed(0); setPhase('generating'); generation.mutate(runRef.current);
  };
  const cancel = () => { runRef.current += 1; generation.reset(); setPhase(draft ? 'draft' : 'compose'); };

  const optimize = useMutation({
    mutationFn: () => optimizeTemplateBrief('LANDING_PAGE', description.trim()),
    onSuccess: (better) => { setPreviousDescription(description); setDescription(better.slice(0, DESCRIPTION_MAX)); },
  });

  // The draft as it will be saved: the generated content, framed by the chosen look and coloured with the chosen accent.
  const dressed = useMemo(() => (draft ? applyLook(draft.blocks, look, accent) : null), [draft, look, accent]);
  const previewDoc = useMemo(() => (draft ? applyLook(draft.blocks, look, shownAccent) : null), [draft, look, shownAccent]);

  const create = useMutation({
    mutationFn: () => apiFetch<{ id: string }>('/page-templates', { method: 'POST', body: JSON.stringify({ name: identity.name.trim(), description: (identity.description ?? '').trim(), category: identity.category, language: identity.language, contentType: 'HTML', editorMode: 'VISUAL', blocks: dressed, isActive: true }) }),
    onSuccess: (created) => router.push(`/page-templates/${created.id}/editor`),
    onError: (cause) => setCreateError(cause instanceof Error ? cause.message : 'Création impossible : réessayez.'),
  });
  const createReady = identity.name.trim().length > 0;
  const submit = () => { onAttempt(); setCreateError(''); if (createReady && dressed && !create.isPending) create.mutate(); };

  const preview = useQuery({
    queryKey: ['page-creator-preview', draftKey, look, shownAccent],
    queryFn: () => apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: previewDoc, templateKind: 'LANDING_PAGE' }) }),
    enabled: previewDoc !== null && phase === 'draft',
    staleTime: Infinity, retry: 1, placeholderData: (previous) => previous,
  });

  const toggleElement = (id: PageElementId) => setElements((current) => (current.includes(id) ? current.filter((e) => e !== id) : [...current, id]));

  const failureBox = failure && (
    <div ref={failureRef} tabIndex={-1} role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900 outline-none dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
      <p className="font-semibold">{failure.title}</p>
      <p className="mt-1 leading-5">{failure.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {failure.manual
          ? <button type="button" onClick={() => onMode('visual')} className={smallButtonClass}>Partir d’un modèle de page</button>
          : <button type="button" onClick={start} disabled={!canGenerate} className={smallButtonClass}><RefreshCw size={14} aria-hidden />Réessayer</button>}
      </div>
    </div>
  );

  if (phase === 'generating') {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center rounded-2xl border border-dashed border-violet-200 bg-violet-50/50 px-6 py-14 text-center dark:border-violet-500/30 dark:bg-violet-500/5">
        <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"><Loader2 size={22} className="animate-spin motion-reduce:animate-none" /></span>
        <h3 ref={headingRef} tabIndex={-1} className="mt-5 text-lg font-semibold text-slate-900 outline-none dark:text-slate-100">L’IA compose votre page…</h3>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">La demande est en cours de traitement. Cela peut prendre plus d’une minute : vous pouvez rester sur cette page. Rien n’est enregistré avant votre validation.</p>
        <p className="mt-3 text-xs tabular-nums text-slate-500 dark:text-slate-400">{elapsed} s écoulées</p>
        <button type="button" onClick={cancel} className={`${secondaryClass} mt-6`}>Annuler</button>
      </div>
    );
  }

  if (phase === 'draft' && draft && dressed) {
    // Every variable the renderer knows, `{{link}}` included: the generator puts it on its buttons, where it leads to what comes next in the simulation.
    const { used, unknown } = variablesOf(dressed, EMAIL_VARIABLES);
    const structure = draftStructure(dressed);
    const custom = !ACCENTS.some((a) => a.value.toLowerCase() === accent.toLowerCase());
    return (
      // The action bar below sticks to the bottom of the screen: every control keeps clear of it when scrolled or focused into view, so none is ever hidden behind it.
      <div className="space-y-7 [&_button]:scroll-mb-24 [&_input]:scroll-mb-24 [&_label]:scroll-mb-24 [&_li]:scroll-mb-24 [&_select]:scroll-mb-24">
        <div>
          <h3 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-slate-900 outline-none dark:text-slate-100">Votre page est prête à ajuster</h3>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">C’est une première proposition, modifiable à volonté. <strong className="font-semibold text-slate-700 dark:text-slate-300">Rien n’est enregistré</strong> tant que vous n’avez pas créé le modèle ; l’éditeur permet ensuite de retoucher chaque texte, chaque champ et chaque couleur.</p>
        </div>
        {failureBox}

        <div className="min-w-0" aria-busy={preview.isFetching}>
          {preview.isLoading && <div role="status" className="h-96 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement de l’aperçu…</span></div>}
          {preview.isError && <Problem>L’aperçu n’a pas pu se charger. Le brouillon est intact : vous pouvez tout de même créer le modèle et le voir dans l’éditeur.</Problem>}
          {preview.data && <TemplatePreview html={preview.data.html} devices={['desktop', 'tablet', 'mobile']} viewport defaultDevice="desktop" />}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-2">
          <div className="space-y-6">
            <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">Aspect de la page</h4>
            <div role="radiogroup" aria-label="Aspect de la page" className="grid gap-2.5 sm:grid-cols-2">
              {LOOKS.map((l) => {
                const on = look === l.id;
                return (
                  <label key={l.id} className={`relative flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 motion-reduce:transition-none ${on ? 'border-violet-400 bg-violet-50/70 dark:border-violet-500/60 dark:bg-violet-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'}`}>
                    <input type="radio" name="page-look" value={l.id} checked={on} onChange={() => setLook(l.id)} className="sr-only" />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{l.label}</span><span className="block text-[13px] leading-4 text-slate-500 dark:text-slate-400">{l.hint}</span></span>
                    {on && <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white"><Check size={12} /></span>}
                  </label>
                );
              })}
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Couleur des boutons</p>
              <div role="group" aria-label="Couleur des boutons" className="flex flex-wrap items-center gap-2">
                {ACCENTS.map((a) => {
                  const on = accent.toLowerCase() === a.value.toLowerCase();
                  return (
                    <button key={a.value} type="button" aria-pressed={on} aria-label={a.label} title={a.label} onClick={() => setAccent(a.value)} className={`flex h-9 w-9 items-center justify-center rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-violet-400 dark:ring-offset-slate-900 ${on ? 'ring-2 ring-slate-900 dark:ring-slate-100' : 'hover:ring-2 hover:ring-slate-300'}`} style={{ backgroundColor: a.value }}>
                      {on && <Check size={15} aria-hidden className="text-white" />}
                    </button>
                  );
                })}
                <label className={`relative flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm font-medium text-slate-700 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 dark:text-slate-300 ${custom ? 'border-slate-900 dark:border-slate-100' : 'border-slate-200 dark:border-slate-700'}`}>
                  <span aria-hidden className="h-4 w-4 rounded-full border border-slate-300" style={{ backgroundColor: isHexColor(accent) ? accent : '#ffffff' }} />Autre
                  <input type="color" aria-label="Autre couleur" value={isHexColor(accent) && accent.length === 7 ? accent : '#2563eb'} onChange={(e) => setAccent(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                </label>
              </div>
              <p className="mt-2 text-[13px] leading-5 text-slate-500 dark:text-slate-400">Le texte du bouton s’adapte à la couleur pour rester lisible.</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Variables utilisées</p>
              {used.length > 0 ? <ul className="mt-2 flex flex-wrap gap-1.5">{used.map((v) => <li key={v.token} title={v.label} className="rounded-md bg-white px-2 py-1 font-mono text-xs text-violet-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-violet-300 dark:ring-slate-700">{`{{${v.token}}}`}</li>)}</ul> : <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Aucune : la page est identique pour tous.</p>}
              {unknown.length > 0 && <p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-300">Variable inconnue : {unknown.map((t) => `{{${t}}}`).join(', ')}. Elle s’affichera telle quelle ; corrigez-la dans l’éditeur.</p>}
            </div>
          </div>

          <div className="space-y-6">
            <IdentityFields kind="page" value={identity} onChange={onIdentity} showErrors={attempted} />
            <div>
              <h4 className="mb-2 text-base font-semibold text-slate-900 dark:text-slate-100">Contenu de la page</h4>
              <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800" aria-label="Contenu de la page, dans l’ordre d’affichage">
                {structure.map((item) => {
                  const Icon = BLOCK_ICONS[item.type];
                  return (
                    <li key={item.id} className="flex items-center gap-3 px-3.5 py-2.5">
                      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Icon size={15} /></span>
                      <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-slate-800 dark:text-slate-100">{BLOCK_LABELS[item.type]}</span>{item.text && <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{item.text}</span>}</span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-[13px] leading-5 text-slate-500 dark:text-slate-400">Les formulaires de la page sont neutralisés : rien de ce qui y est saisi n’est lu ni enregistré.</p>
            </div>
          </div>
        </div>

        {createError && <Problem>{createError}</Problem>}
        {/* On a phone the sticky bar keeps only the main action (three stacked buttons would take a fifth of the screen); the other two sit just above it. */}
        <div className="flex flex-wrap gap-2 sm:hidden">
          <button type="button" onClick={() => { setFailure(null); setPhase('compose'); }} className={secondaryClass}><ArrowLeft size={15} aria-hidden />Modifier la description</button>
          <button type="button" onClick={start} disabled={!canGenerate} className={secondaryClass}><RefreshCw size={15} aria-hidden />Générer une autre version</button>
        </div>
        <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3 sm:-mx-7 sm:px-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="hidden flex-wrap gap-2 sm:flex">
            <button type="button" onClick={() => { setFailure(null); setPhase('compose'); }} className={secondaryClass}><ArrowLeft size={15} aria-hidden />Modifier la description</button>
            <button type="button" onClick={start} disabled={!canGenerate} className={secondaryClass}><RefreshCw size={15} aria-hidden />Générer une autre version</button>
          </div>
          <button type="button" onClick={submit} disabled={create.isPending} className={`${primaryClass} max-sm:w-full`}>{create.isPending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{create.isPending ? 'Création…' : 'Créer et ouvrir l’éditeur'}</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); start(); }} className="space-y-8">
      <h3 ref={headingRef} tabIndex={-1} className="sr-only">Décrire la page</h3>
      {draft && <p className="rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">Votre brouillon précédent est conservé. <button type="button" onClick={() => setPhase('draft')} className="font-semibold underline underline-offset-2">Revenir au brouillon</button></p>}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label htmlFor="page-description" className="text-sm font-semibold text-slate-800 dark:text-slate-200">Décrivez la page à simuler</label>
          <div className="flex items-center gap-2">
            {previousDescription !== null && <button type="button" onClick={() => { setDescription(previousDescription); setPreviousDescription(null); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-200"><Undo2 size={14} aria-hidden />Annuler l’amélioration</button>}
            <button type="button" onClick={() => optimize.mutate()} disabled={!enough || optimize.isPending} className={smallButtonClass}>{optimize.isPending ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Wand2 size={14} aria-hidden />}{optimize.isPending ? 'Amélioration…' : 'Améliorer la description'}</button>
          </div>
        </div>
        <textarea id="page-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={DESCRIPTION_MAX} rows={9} aria-describedby="page-description-help" placeholder="Ex. Une page de connexion au portail RH d’une entreprise, sobre et rassurante : un titre qui annonce qu’un nouveau document est disponible, les champs de connexion et un bouton pour continuer." className="min-h-48 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[15px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="page-description-help" className="text-sm leading-5 text-slate-500 dark:text-slate-400">Quel service la page imite, ce qu’elle affiche et ce qu’on y demande de faire.</p>
          <span className="text-xs tabular-nums text-slate-400 dark:text-slate-500" aria-hidden>{description.length} / {DESCRIPTION_MAX}</span>
        </div>
        {optimize.isError && <Problem>{optimize.error instanceof Error ? optimize.error.message : 'Amélioration impossible : réessayez.'}</Problem>}
        <div>
          <p className="mb-2 text-sm font-medium text-slate-600 dark:text-slate-400">Ou partez d’un exemple à ajuster</p>
          <div className="flex flex-wrap gap-2">
            {PAGE_SUGGESTIONS.map((s) => <button key={s.id} type="button" aria-pressed={suggestionId === s.id} onClick={() => { setDescription(s.text); setElements(s.elements); setSuggestionId(s.id); setPreviousDescription(null); }} className={chipClass(suggestionId === s.id)}>{s.label}</button>)}
          </div>
        </div>
      </div>

      <fieldset className="space-y-5 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <legend className="px-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Préciser la page <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></legend>
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Ce que la page contient</p>
          <div role="group" aria-label="Ce que la page contient" className="flex flex-wrap gap-2">
            {PAGE_ELEMENTS.map((e) => <button key={e.id} type="button" aria-pressed={elements.includes(e.id)} title={e.hint} onClick={() => toggleElement(e.id)} className={chipClass(elements.includes(e.id))}>{elements.includes(e.id) && <Check size={14} aria-hidden className="mr-1.5" />}{e.label}</button>)}
          </div>
          <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">Seuls les éléments que le générateur sait construire sont proposés. Vous pourrez en ajouter d’autres dans l’éditeur.</p>
        </div>
        <div className="space-y-5">
          <Field label="Service imité" optional hint="Ex. le portail RH, la messagerie, un transporteur.">
            {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} value={service} onChange={(e) => setService(e.target.value)} maxLength={120} className={inputClass} />}
          </Field>
          <Field label="Langue de la page">
            {({ id, describedBy }) => <select id={id} aria-describedby={describedBy} value={identity.language} onChange={(e) => onIdentity({ language: e.target.value })} className={inputClass}>{TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>}
          </Field>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium text-slate-700 dark:text-slate-300">Ton</p><Segmented label="Ton" value={tone} onChange={setTone} options={PAGE_TONES} /></div>
        <div className="space-y-2"><p className="text-sm font-medium text-slate-700 dark:text-slate-300">Difficulté</p><Segmented label="Difficulté" value={difficulty} onChange={setDifficulty} options={PAGE_DIFFICULTIES} />{difficulty && <p className="text-sm text-slate-500 dark:text-slate-400">{PAGE_DIFFICULTIES.find((d) => d.value === difficulty)?.hint}</p>}</div>
        <Field label="Ce que les collaborateurs doivent repérer" optional hint="Ex. l’adresse du site, une urgence artificielle.">
          {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={200} className={inputClass} />}
        </Field>
        <ReferenceImageField state={reference} inputId="page-ai-image" imitates="L’IA s’en inspire pour reproduire une page similaire ; la description peut rester vide." />
        <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">L’aspect de la page (carte, fond) et la couleur des boutons se choisissent juste après, sur l’aperçu.</p>
      </fieldset>
      </div>

      {failureBox}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
        <p className="max-w-md text-sm leading-5 text-slate-500 dark:text-slate-400">{canGenerate ? 'L’IA propose une première version : vous la voyez et l’ajustez avant de créer quoi que ce soit.' : 'Décrivez la page en quelques mots (ou joignez une image) pour continuer.'}</p>
        <button type="submit" disabled={!canGenerate} className={primaryClass}><Sparkles size={15} aria-hidden />Générer la page</button>
      </div>
    </form>
  );
}
