"use client";

import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Check, Code2, Loader2, MailPlus, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { presetsFor, type Preset } from '../../lib/studio/presets';
import { TEMPLATE_LANGUAGES } from '../../lib/template-languages';
import { useToast } from '../../lib/toast-context';
import { emptyDocument, type TemplateBlockDocument } from '../../lib/template-blocks';
import { GenerateTemplateDialog } from '../assistant/GenerateTemplateDialog';
import { fieldClass } from './controls';
import { previewDocument } from './StudioDialogs';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

// Rendering a preset is a request to the server's real renderer; one request per preset per session is plenty.
const thumbCache = new Map<string, Promise<string>>();
function renderPreset(kind: 'page' | 'email', preset: Preset): Promise<string> {
  const key = `${kind}:${preset.id}`;
  let cached = thumbCache.get(key);
  if (!cached) {
    cached = apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: preset.build(), templateKind: kind === 'page' ? 'LANDING_PAGE' : 'EMAIL' }) }).then((r) => r.html);
    cached.catch(() => thumbCache.delete(key));
    thumbCache.set(key, cached);
  }
  return cached;
}

/** A real miniature: the preset rendered by the server, shown at a desktop width and scaled down into the card. */
function PresetThumb({ kind, preset }: { kind: 'page' | 'email'; preset: Preset }) {
  const box = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(0.3);
  const width = kind === 'page' ? 1000 : 640;
  const height = kind === 'page' ? 640 : 520;
  useEffect(() => {
    let alive = true;
    renderPreset(kind, preset).then((h) => { if (alive) setHtml(h); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [kind, preset]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / width));
    ro.observe(el);
    setScale(el.clientWidth / width);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={box} aria-hidden className="relative w-full overflow-hidden rounded-t-xl bg-slate-100 dark:bg-slate-800" style={{ aspectRatio: `${width} / ${height}` }}>
      {html ? <iframe tabIndex={-1} title={`Aperçu : ${preset.name}`} sandbox="" srcDoc={previewDocument(html)} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-white" style={{ width, height, transform: `scale(${scale})` }} />
        : failed ? <span className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-500">Aperçu indisponible</span>
        : <span className="absolute inset-0 animate-pulse bg-slate-200 motion-reduce:animate-none dark:bg-slate-700" />}
    </div>
  );
}

/**
 * The start of every new page or e-mail: pick a starting layout (a blank one, or one of the presets — each a real, editable
 * document), name it, and land in the Studio. Writing HTML by hand stays available as a clearly separate, advanced path.
 */
export function NewTemplateStart({ kind }: { kind: 'page' | 'email' }) {
  return kind === 'email' ? <NewEmailStart /> : <NewPageStart kind={kind} />;
}

/**
 * A new e-mail always starts from an empty canvas: no starter library, no pre-built layout. The person names it, gives the subject,
 * and lands in the Studio with nothing on the page. Sections and components are added from there, only if wanted.
 */
function NewEmailStart() {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Général');
  const [language, setLanguage] = useState('fr');
  const [touched, setTouched] = useState(false);

  const create = useMutation({
    mutationFn: (input: { blocks: TemplateBlockDocument; name: string; subject: string }) =>
      apiFetch<{ id: string }>('/email-templates', { method: 'POST', body: JSON.stringify({ name: input.name, subject: input.subject, category, language, contentType: 'HTML', editorMode: 'VISUAL', blocks: input.blocks, isActive: true }) }),
    onSuccess: (created) => router.push(`/email-templates/${created.id}/editor`),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });
  const nameOk = name.trim().length > 0;
  const subjectOk = subject.trim().length > 0;
  const submit = () => { setTouched(true); if (nameOk && subjectOk && !create.isPending) create.mutate({ blocks: emptyDocument(), name: name.trim(), subject: subject.trim() }); };

  return (
    <div className="mx-auto max-w-2xl space-y-7">
      <div>
        <Link href="/email-templates" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Modèles d’e-mails</Link>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Nouveau modèle d’e-mail</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-500 dark:text-slate-400">Vous partez d’une page blanche. Ajoutez ensuite, depuis l’éditeur, les composants et les sections dont vous avez besoin.</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label htmlFor="new-name" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Nom du modèle (interne) <span className="text-rose-500">*</span></label>
          <input id="new-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={255} aria-invalid={touched && !nameOk} placeholder="Ex. Alerte de connexion inhabituelle" className={`${fieldClass} h-10`} />
          {touched && !nameOk && <p role="alert" className="mt-1 text-xs font-medium text-rose-600">Donnez un nom à ce modèle.</p>}
        </div>
        <div>
          <label htmlFor="new-subject" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Objet du message <span className="text-rose-500">*</span></label>
          <input id="new-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={255} aria-invalid={touched && !subjectOk} placeholder="Ex. Action requise sur votre compte" className={`${fieldClass} h-10`} />
          {touched && !subjectOk && <p role="alert" className="mt-1 text-xs font-medium text-rose-600">L’objet du message est obligatoire.</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="new-category" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Catégorie</label>
            <select id="new-category" value={category} onChange={(e) => setCategory(e.target.value)} className={`${fieldClass} h-10`}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <div>
            <label htmlFor="new-language" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Langue</label>
            <select id="new-language" value={language} onChange={(e) => setLanguage(e.target.value)} className={`${fieldClass} h-10`}>{TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}</select>
          </div>
        </div>
        <button type="submit" disabled={create.isPending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 hover:bg-violet-500 disabled:opacity-60">
          {create.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <MailPlus size={16} aria-hidden />}{create.isPending ? 'Création…' : 'Créer un e-mail vierge'}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-200 pt-5 text-xs dark:border-slate-800">
        <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <Sparkles size={14} aria-hidden className="text-violet-600" />Partir d’une description :
          <GenerateTemplateDialog kind="EMAIL" onGenerated={(result) => create.mutate({ blocks: result.blocks, name: result.name || name.trim() || 'Nouvel e-mail', subject: ('subject' in result && typeof result.subject === 'string' ? result.subject : '') || subject.trim() || 'Message' })} />
        </span>
        <Link href="/email-templates/new?mode=code" className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"><Code2 size={14} aria-hidden />Écrire en code HTML (avancé)</Link>
      </div>
    </div>
  );
}

function NewPageStart({ kind }: { kind: 'page' | 'email' }) {
  const router = useRouter();
  const toast = useToast();
  const base = kind === 'page' ? '/page-templates' : '/email-templates';
  const presets = presetsFor(kind);
  const [selected, setSelected] = useState(presets[1].id);
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Général');
  const [language, setLanguage] = useState('fr');
  const preset = presets.find((p) => p.id === selected)!;

  const create = useMutation({
    mutationFn: (input: { blocks: TemplateBlockDocument; name: string; subject: string }) =>
      apiFetch<{ id: string }>(base, { method: 'POST', body: JSON.stringify({ name: input.name, ...(kind === 'email' ? { subject: input.subject } : { description: '' }), category, language, contentType: 'HTML', editorMode: 'VISUAL', blocks: input.blocks, isActive: true }) }),
    onSuccess: (created) => router.push(`${base}/${created.id}/editor`),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const effectiveName = name.trim() || (nameTouched ? '' : preset.name);
  const canCreate = effectiveName.length > 0 && (kind === 'page' || subject.trim().length > 0) && !create.isPending;
  const submit = () => { setNameTouched(true); if (canCreate) create.mutate({ blocks: preset.build(), name: effectiveName, subject: subject.trim() }); };

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div>
        <Link href={base} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />{kind === 'page' ? 'Pages de simulation' : 'Modèles d’e-mails'}</Link>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{kind === 'page' ? 'Nouvelle page de connexion' : 'Nouveau modèle d’e-mail'}</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Choisissez un point de départ : tout reste modifiable ensuite, bloc par bloc.{kind === 'page' ? ' Les champs de connexion sont fictifs : rien de ce qui y est saisi n’est lu ni enregistré.' : ''}</p>
      </div>

      <ul role="radiogroup" aria-label="Point de départ" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {presets.map((p) => {
          const on = p.id === selected;
          return (
            <li key={p.id}>
              <button type="button" role="radio" aria-checked={on} onClick={() => setSelected(p.id)} onDoubleClick={() => { setSelected(p.id); setTimeout(submit, 0); }} className={`group block w-full overflow-hidden rounded-xl border bg-white text-left outline-none transition focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-slate-900 ${on ? 'border-violet-500 shadow-[0_0_0_3px_rgba(124,58,237,0.18)]' : 'border-slate-200 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:hover:border-slate-700'}`}>
                <PresetThumb kind={kind} preset={p} />
                <span className="flex items-start justify-between gap-3 px-4 py-3">
                  <span className="min-w-0"><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{p.description}</span></span>
                  {on ? <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white"><Check size={12} /></span> : <span className="mt-0.5 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">{p.tag}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <section aria-label="Informations du template" className="sticky bottom-3 z-10 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_9rem_9rem_auto] md:items-end">
          <div>
            <label htmlFor="new-name" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Nom (interne) <span className="text-rose-500">*</span></label>
            <input id="new-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setNameTouched(true)} placeholder={preset.name} aria-invalid={nameTouched && !effectiveName} className={`${fieldClass} h-10`} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
          </div>
          {kind === 'email' ? (
            <div>
              <label htmlFor="new-subject" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Objet <span className="text-rose-500">*</span></label>
              <input id="new-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex. Action requise sur votre compte" className={`${fieldClass} h-10`} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
            </div>
          ) : <div className="hidden md:block" />}
          <div>
            <label htmlFor="new-category" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Catégorie</label>
            <select id="new-category" value={category} onChange={(e) => setCategory(e.target.value)} className={`${fieldClass} h-10`}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <div>
            <label htmlFor="new-language" className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">Langue</label>
            <select id="new-language" value={language} onChange={(e) => setLanguage(e.target.value)} className={`${fieldClass} h-10`}>{TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}</select>
          </div>
          <button type="button" onClick={submit} disabled={create.isPending} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 hover:bg-violet-500 disabled:opacity-60">
            {create.isPending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{create.isPending ? 'Création…' : 'Créer et ouvrir l’éditeur'}
          </button>
        </div>
        {(nameTouched && !effectiveName) && <p role="alert" className="mt-2 text-xs font-medium text-rose-600">Donnez un nom à ce template.</p>}
        {kind === 'email' && subject.trim().length === 0 && create.isIdle && nameTouched && <p role="alert" className="mt-2 text-xs font-medium text-rose-600">L’objet du message est obligatoire.</p>}
      </section>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-200 pt-5 text-xs dark:border-slate-800">
        <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <Sparkles size={14} aria-hidden className="text-violet-600" />Partir d’une description :
          <GenerateTemplateDialog kind={kind === 'page' ? 'LANDING_PAGE' : 'EMAIL'} onGenerated={(result) => create.mutate({ blocks: result.blocks, name: result.name || effectiveName || preset.name, subject: ('subject' in result && typeof result.subject === 'string' ? result.subject : '') || subject || 'Message' })} />
        </span>
        <Link href={`${base}/new?mode=code`} className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"><Code2 size={14} aria-hidden />Écrire en code HTML (avancé)</Link>
      </div>
    </div>
  );
}
