"use client";

import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiUpload, getApiOrigin, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { compactSettings, effectiveSettings, type CourseSettings, type NavigationMode } from '../../lib/course-content';
import { DEFAULT_CATEGORY, TRAINING_CATEGORIES, friendlyError, looksLikeImageUrl, type TrainingDetail, type TrainingDifficulty } from '../../lib/training';
import { trainingSettingsApi } from '../../lib/training-settings';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { CategoryIcon } from '../training/TrainingThumbnail';
import { fieldLgClass, hintLgClass, labelLgClass } from './field-styles';
import { ChoiceCards, CompactChoices, CoverField, DurationField, ObjectivesField, SwitchRow } from './SettingsParts';
import { LEVELS, finalAssessment, inheritedThreshold, type QuestionStats } from './settings-model';

const DEFAULT_PASSING_SCORE = 70;
const SECTIONS = [{ id: 'identity', label: 'Identité' }, { id: 'objectives', label: 'Objectifs' }, { id: 'path', label: 'Parcours' }, { id: 'validation', label: 'Validation et réussite' }] as const;

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-28 space-y-7 border-t border-slate-200 pt-10 first:border-t-0 first:pt-0 dark:border-slate-800">
      <div>
        <h3 id={`${id}-heading`} className="text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** Two small drawings of the two ways through a course: a line of steps taken in order, and a free choice among contents. Decorative — the choice's text says the same. */
function GuidedDrawing() {
  return <span className="flex items-center">{[1, 2, 3].map((n) => <span key={n} className="flex items-center"><span className={`grid size-7 place-items-center rounded-full text-xs font-bold ${n === 1 ? 'bg-violet-600 text-white' : 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400'}`}>{n === 1 ? n : <Lock size={11} />}</span>{n < 3 && <span className="h-0.5 w-6 bg-slate-300 dark:bg-slate-600" />}</span>)}</span>;
}
function FreeDrawing() {
  return <span className="flex gap-1.5">{[0, 1, 2].map((n) => <span key={n} className="h-7 w-11 rounded-md border-2 border-violet-300 bg-violet-50 dark:border-violet-500/50 dark:bg-violet-500/10" />)}</span>;
}

type Metadata = { title: string; description: string; category: string; difficulty: TrainingDifficulty | null; durationMinutes: number | null; thumbnailUrl: string | null };

/**
 * The course settings, as a page of the studio: its identity, its objectives, how the learner moves through it, and how it is validated. Every change is kept at once — the
 * identity through its own endpoint as soon as a field is left or a choice made, the objectives and the path with the content's own autosave — so there is no « Enregistrer »
 * and nothing to forget. Each choice says what it changes for the learner and for the publication; nothing is offered that the course player ignores.
 */
export function SettingsTab({ training, scope, objectives, onObjectivesChange, settings, onSettingsChange, questions, estimatedMinutes, onBack, onTitleSaved }: {
  training: TrainingDetail; scope: TrainingScopeConfig; objectives: string[]; settings?: CourseSettings; onSettingsChange: (settings: CourseSettings | undefined) => void; onObjectivesChange: (objectives: string[]) => void;
  questions: QuestionStats;
  /** Minutes worked out from the course's contents (0 when it has none). */
  estimatedMinutes: number;
  onBack: () => void;
  /** The title the server now holds, so the studio's own title bar shows it too. */
  onTitleSaved: (title: string) => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(training.title);
  const [titleMissing, setTitleMissing] = useState(false);
  // The title the server holds (shown back when the field is left empty): state, not the ref below, because it is read while rendering.
  const [savedTitle, setSavedTitle] = useState(training.title);
  const [savedThumbnail, setSavedThumbnail] = useState(training.thumbnailUrl);
  const [description, setDescription] = useState(training.description);
  const [category, setCategory] = useState(training.category || DEFAULT_CATEGORY);
  const [difficulty, setDifficulty] = useState<TrainingDifficulty | null>(training.difficulty);
  const [durationMinutes, setDurationMinutes] = useState<number | null>(training.durationMinutes);
  const [thumbnailUrl, setThumbnailUrl] = useState(training.thumbnailUrl ?? '');
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [active, setActive] = useState<string>('identity');
  // What the server has: a field is only sent when it differs.
  const saved = useRef<Metadata>({ title: training.title, description: training.description, category: training.category || DEFAULT_CATEGORY, difficulty: training.difficulty, durationMinutes: training.durationMinutes, thumbnailUrl: training.thumbnailUrl });

  const thumbnailTrimmed = thumbnailUrl.trim();
  const thumbnailInvalid = thumbnailTrimmed !== '' && !looksLikeImageUrl(thumbnailTrimmed);

  const save = useMutation({
    mutationFn: (changes: Partial<Metadata>) => apiFetch(`${scope.apiBase}/${training.id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: (_result, changes) => { saved.current = { ...saved.current, ...changes }; if (changes.title !== undefined) { setSavedTitle(changes.title); onTitleSaved(changes.title); } if (changes.thumbnailUrl !== undefined) setSavedThumbnail(changes.thumbnailUrl); void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] }); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });
  const commit = (changes: Partial<Metadata>) => {
    const differing = Object.fromEntries(Object.entries(changes).filter(([key, value]) => saved.current[key as keyof Metadata] !== value)) as Partial<Metadata>;
    if (Object.keys(differing).length > 0) save.mutate(differing);
  };

  async function onThumbnailFile(file: File) {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) { toast.error('Format non pris en charge : utilisez une image PNG, JPEG, WebP ou GIF.'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image trop volumineuse (5 Mo maximum).'); return; }
    setUploadingThumbnail(true);
    try {
      const { url } = await apiUpload<{ url: string }>(`${scope.apiBase}/${training.id}/images`, file);
      const full = `${getApiOrigin()}${url}`;
      setThumbnailUrl(full);
      commit({ thumbnailUrl: full });
    } catch (cause) {
      toast.error(cause instanceof HttpError ? cause.message : 'Impossible d’importer cette image.');
    } finally {
      setUploadingThumbnail(false);
    }
  }

  // The organisation's own bar, to say which one applies when this course sets none. Read only for an organisation's course (a Humely course is read by every organisation, each with its own).
  const org = useQuery({ queryKey: ['training-settings'], queryFn: () => trainingSettingsApi.get(), enabled: scope.key === 'organization', retry: false, staleTime: 60_000 });
  const inherited = inheritedThreshold(scope.key === 'organization' ? org.data : null);

  const current = effectiveSettings({ settings });
  const apply = (changes: Partial<CourseSettings>) => onSettingsChange(compactSettings({ ...settings, ...changes }));
  const assessment = finalAssessment(questions);
  const ownScore = current.passingScore !== null;

  // The section being read, for the navigation on the side.
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => e !== null);
    const watch = new IntersectionObserver((entries) => { const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (top) setActive(top.target.id); }, { rootMargin: '-20% 0px -65% 0px' });
    els.forEach((e) => watch.observe(e));
    return () => watch.disconnect();
  }, []);

  // Starts where the course title starts in the bar above: the page's left inset is the bar's own inset plus the title's offset inside it.
  return (
    <div className="px-3 pb-24 pt-4 sm:px-4 xl:py-8 xl:pl-[5.8125rem] xl:pr-8">
      <header className="mb-10 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-100"><ArrowLeft size={15} aria-hidden />Retour au contenu de la formation</button>
          <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50">Réglages de la formation</h2>
          <p className="mt-2 max-w-xl text-[15px] leading-6 text-slate-600 dark:text-slate-400">Comment la formation se présente, ce qu’elle apprend, comment on la suit et ce qu’il faut pour la réussir.</p>
        </div>
        <p role="status" className="flex items-center gap-1.5 pt-2 text-sm text-slate-600 dark:text-slate-400">
          {save.isPending ? <><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />Enregistrement…</> : <><Check size={14} className="text-emerald-600" aria-hidden />Tout est enregistré automatiquement</>}
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 xl:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Sections des réglages" className="hidden xl:block">
          <ul className="sticky top-28 space-y-1">
            {SECTIONS.map((s) => (
              <li key={s.id}><a href={`#${s.id}`} aria-current={active === s.id ? 'true' : undefined} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setActive(s.id); }} className={`block rounded-lg border-l-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${active === s.id ? 'border-violet-600 bg-violet-50 font-semibold text-violet-800 dark:bg-violet-500/10 dark:text-violet-200' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`}>{s.label}</a></li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-12">
          <Section id="identity" title="Identité de la formation" description="Ce que les collaborateurs voient dans la bibliothèque avant de commencer.">
            <div>
              <div className="flex items-baseline justify-between gap-3"><label htmlFor="s-title" className={labelLgClass}>Titre de la formation</label>{title.length >= 128 && <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{title.length} / 160</span>}</div>
              <input id="s-title" value={title} onChange={(e) => { setTitle(e.target.value); if (e.target.value.trim()) setTitleMissing(false); }} onBlur={() => { if (title.trim()) { setTitleMissing(false); commit({ title: title.trim() }); } else setTitleMissing(true); }} maxLength={160} aria-invalid={titleMissing} aria-describedby={titleMissing ? 's-title-error' : 's-title-help'} placeholder="Ex. Reconnaître un e-mail frauduleux" className={`mt-2 ${fieldLgClass} !py-3.5 text-xl font-semibold ${titleMissing ? 'border-rose-400' : ''}`} />
              {titleMissing ? <p id="s-title-error" role="alert" className="mt-1.5 text-[13px] font-semibold leading-5 text-rose-700 dark:text-rose-400">Le titre est obligatoire. Le titre actuel « {savedTitle} » est conservé tant que vous n’en saisissez pas un autre.</p> : <p id="s-title-help" className={hintLgClass}>Le nom qui permet de retrouver la formation dans la bibliothèque et dans l’application.</p>}
            </div>
            <div>
              <div className="flex items-baseline justify-between gap-3"><label htmlFor="s-desc" className={labelLgClass}>Description <span className="font-normal text-slate-500 dark:text-slate-400">(facultative)</span></label>{description.length >= 800 && <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{description.length} / 1000</span>}</div>
              <textarea id="s-desc" value={description} onChange={(e) => setDescription(e.target.value)} onBlur={() => commit({ description })} maxLength={1000} rows={3} aria-describedby="s-desc-help" placeholder="Ex. En dix minutes, apprenez à repérer les messages frauduleux et à réagir au bon moment." className={`mt-2 resize-y ${fieldLgClass}`} />
              <p id="s-desc-help" className={hintLgClass}>Une ou deux phrases simples, qui donnent envie de suivre la formation. Elle s’affiche sur sa carte dans la bibliothèque.</p>
            </div>
            <CoverField url={thumbnailUrl} previewUrl={thumbnailInvalid ? savedThumbnail : thumbnailTrimmed || null} category={category} uploading={uploadingThumbnail} invalid={thumbnailInvalid} onFile={(f) => void onThumbnailFile(f)} onUrl={setThumbnailUrl} onUrlCommit={() => { if (!thumbnailInvalid) commit({ thumbnailUrl: thumbnailTrimmed || null }); }} onRemove={() => { setThumbnailUrl(''); commit({ thumbnailUrl: null }); }} />
            <CompactChoices legend="Catégorie" name="category" value={category} onChange={(value) => { setCategory(value); commit({ category: value }); }} choices={TRAINING_CATEGORIES.map((c) => ({ value: c, label: c, icon: <CategoryIcon category={c} size={16} /> }))} />
            <ChoiceCards legend="Niveau" hint="À quel public s’adresse la formation." name="level" columns={3} value={difficulty} onChange={(value) => { setDifficulty(value); commit({ difficulty: value }); }} choices={LEVELS.map((l) => ({ value: l.value, title: l.label, text: l.who }))} />
            <DurationField minutes={durationMinutes} estimated={estimatedMinutes} onChange={(minutes) => { setDurationMinutes(minutes); commit({ durationMinutes: minutes }); }} />
          </Section>

          <Section id="objectives" title="Objectifs pédagogiques" description="Ce que les collaborateurs sauront faire à la fin. Affichés dans la formation, dans l’ordre ci-dessous.">
            <ObjectivesField objectives={objectives} onChange={onObjectivesChange} />
          </Section>

          <Section id="path" title="Parcours de l’apprenant" description="Comment le collaborateur avance dans la formation.">
            <ChoiceCards legend="Parcours" name="navigation" columns={2} value={current.navigation} onChange={(navigation: NavigationMode) => apply({ navigation })} choices={[
              { value: 'linear', title: 'Guidé', visual: <GuidedDrawing />, text: 'L’apprenant avance contenu après contenu, dans l’ordre. Il doit répondre à une question pour passer à la suite.' },
              { value: 'free', title: 'Libre', visual: <FreeDrawing />, text: 'L’apprenant ouvre les contenus dans l’ordre qu’il veut, depuis un sommaire. La formation se termine une fois tous les contenus obligatoires faits.' },
            ]} />
            {current.navigation === 'linear' && (
              <SwitchRow title="Interdire de revenir en arrière" hint="L’apprenant ne peut plus revenir au contenu précédent : utile pour une évaluation." checked={!current.allowBack} onChange={(forbid) => apply({ allowBack: !forbid })} />
            )}
          </Section>

          <Section id="validation" title="Validation et réussite" description="Ce qu’il faut pour valider la formation, et ce que reçoit le collaborateur à la fin.">
            <SwitchRow title="Attestation de complétion" hint={current.certificate ? 'À la fin de la formation, le collaborateur peut télécharger son attestation (PDF).' : 'Aucune attestation n’est proposée à la fin de la formation.'} checked={current.certificate} onChange={(certificate) => apply({ certificate })} />

            <div className="space-y-4 border-t border-slate-100 pt-7 dark:border-slate-800">
              <ChoiceCards legend="Score minimum de réussite" name="passing" columns={2} disabled={questions.total === 0 && !ownScore} value={ownScore ? 'own' : 'org'} onChange={(v) => apply({ passingScore: v === 'own' ? DEFAULT_PASSING_SCORE : undefined })} choices={[
                { value: 'org', title: 'Réglage de l’organisation', text: scope.key === 'organization' ? inherited.text : 'Chaque organisation applique le seuil de ses propres paramètres.' },
                { value: 'own', title: 'Seuil propre à cette formation', text: 'Remplace le réglage de l’organisation pour cette formation seulement.' },
              ]} />
              {questions.total === 0 && !ownScore && <p className={hintLgClass}>Ajoutez une question pour pouvoir fixer un seuil : sans question, il n’y a pas de score.</p>}
              {ownScore && (
                <div className="rounded-xl bg-slate-50 p-5 dark:bg-slate-800/50">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                    <label htmlFor="s-passing-range" className="sr-only">Score minimum en pourcentage</label>
                    <input id="s-passing-range" type="range" min={1} max={100} value={current.passingScore ?? DEFAULT_PASSING_SCORE} onChange={(e) => apply({ passingScore: Number(e.target.value) })} aria-valuetext={`${current.passingScore} %`} className="h-2 min-w-40 flex-1 cursor-pointer accent-violet-600" />
                    <div className="flex items-center gap-2">
                      <label htmlFor="s-passing" className="sr-only">Score minimum, valeur exacte</label>
                      <input id="s-passing" type="number" min={1} max={100} value={current.passingScore ?? DEFAULT_PASSING_SCORE} onChange={(e) => { const n = Math.round(Number(e.target.value)); apply({ passingScore: Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : DEFAULT_PASSING_SCORE }); }} className={`${fieldLgClass} !w-24 text-center text-lg font-semibold tabular-nums`} />
                      <span className="text-lg font-semibold text-slate-700 dark:text-slate-300">%</span>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">Il faut au moins <strong>{current.passingScore} %</strong> des points pour valider la formation. En dessous, le collaborateur doit repasser l’évaluation ; son meilleur score est conservé.</p>
                </div>
              )}
              {!ownScore && inherited.known && scope.key === 'organization' && <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">Ce réglage se modifie dans Paramètres › Formations.</p>}
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-7 dark:border-slate-800">
              <SwitchRow title="Évaluation finale obligatoire" hint="Impose que la formation contienne au moins une question obligatoire : c’est une condition pour pouvoir la publier." checked={current.requireFinalAssessment} onChange={(requireFinalAssessment) => apply({ requireFinalAssessment })}>
                {current.requireFinalAssessment && (
                  <p role="status" className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm leading-5 ${assessment.ready ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200'}`}>
                    {assessment.ready ? <CheckCircle2 size={17} aria-hidden className="mt-0.5 shrink-0" /> : <AlertTriangle size={17} aria-hidden className="mt-0.5 shrink-0" />}{assessment.message}
                  </p>
                )}
              </SwitchRow>
            </div>
          </Section>

          <div className="flex justify-end border-t border-slate-200 pt-8 dark:border-slate-800">
            <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2"><ArrowLeft size={16} aria-hidden />Retour au contenu</button>
          </div>
        </div>
      </div>
    </div>
  );
}
