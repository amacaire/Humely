"use client";

import { Eye, Pencil, Plus } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { DIFFICULTY } from '../library/library-meta';
import type { LibraryDifficulty } from '../../lib/learning-types';
import type { PickedItem } from '../TemplateLibraryPicker';
import { Problem, smallButtonClass } from './ui';

export type ScenarioInfo = { difficulty?: string; category?: string; subject?: string; senderName?: string };

/** A block of the step: what it is (title + one sentence), and the choice made — or the way to make one. */
function Block({ title, optional, help, children }: { title: string; optional?: boolean; help: ReactNode; children: ReactNode }) {
  const t = useT();
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-xl border border-slate-200 p-4 sm:p-5 dark:border-slate-800">
      <h4 id={id} className="flex items-baseline gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
        {title}
        {optional && <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t('facultative')}</span>}
      </h4>
      <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">{help}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Chosen({ name, detail, tag, actions }: { name: string; detail?: ReactNode; tag?: string; actions: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="break-words text-[15px] font-semibold text-slate-950 dark:text-slate-100">
          {name}
          {tag && <span className="ml-2 inline-block rounded-full bg-emerald-50 px-2 py-0.5 align-middle text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">{tag}</span>}
        </p>
        {detail && <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">{detail}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
    </div>
  );
}

/**
 * Step 1 — what the collaborators will receive: the message (a ready-made Humely scenario, or the person's own e-mail), and the page shown after the click.
 * Each choice says what it is in a sentence that is always visible; what a missing page means is said where it is chosen, not discovered at the report.
 */
export function StepSimulation({
  mode, onMode, scenario, scenarioInfo, emailTemplate, landing, landingIsBundled, showIssue,
  onPick, onPreviewEmail, onPreviewLanding, previewPending, onClearLanding, onClearEmail,
}: {
  mode: 'LIBRARY' | 'CUSTOM';
  onMode: (mode: 'LIBRARY' | 'CUSTOM') => void;
  scenario: PickedItem | null;
  scenarioInfo: ScenarioInfo | null;
  emailTemplate: PickedItem | null;
  landing: PickedItem | null;
  landingIsBundled: boolean;
  showIssue: boolean;
  onPick: (kind: 'scenario' | 'email' | 'page') => void;
  onPreviewEmail: () => void;
  onPreviewLanding: () => void;
  previewPending: { email: boolean; landing: boolean };
  onClearLanding: () => void;
  onClearEmail: () => void;
}) {
  const t = useT();
  const segId = useId();
  const difficulty = scenarioInfo?.difficulty ? DIFFICULTY[scenarioInfo.difficulty as LibraryDifficulty] : undefined;
  const scenarioDetail = scenario ? [scenarioInfo?.category, difficulty ? t('difficulté : {level}', { level: t(difficulty.label).toLowerCase() }) : null].filter(Boolean).join(' · ') : '';
  const contentChosen = mode === 'LIBRARY' ? scenario : emailTemplate;

  return (
    <div className="space-y-5">
      <div>
        <div role="radiogroup" aria-labelledby={segId} className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <span id={segId} className="sr-only">{t('Origine de la simulation')}</span>
          {([['LIBRARY', t('Scénario Humely')], ['CUSTOM', t('Mes propres modèles')]] as const).map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => onMode(value)} className={`min-h-9 rounded-lg px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${mode === value ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-slate-100' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>{label}</button>
          ))}
        </div>
        <p className="mt-2 text-sm leading-5 text-slate-500 dark:text-slate-400">
          {mode === 'LIBRARY' ? t('Le plus rapide : l’e-mail, la page affichée après le clic et le parcours d’apprentissage sont déjà prêts.') : t('Partez de vos modèles d’e-mail et, si vous le souhaitez, de votre page de simulation.')}
        </p>
      </div>

      <Block
        title={mode === 'LIBRARY' ? t('Le message') : t('Modèle d’e-mail')}
        help={mode === 'LIBRARY' ? t('Le faux e-mail que recevront vos collaborateurs : expéditeur, objet et contenu.') : t('Le faux e-mail que recevront vos collaborateurs.')}
      >
        {contentChosen ? (
          <Chosen
            name={contentChosen.name}
            detail={mode === 'LIBRARY' ? (
              <>
                {scenarioDetail}
                {scenarioInfo?.senderName && <span className="mt-0.5 block">{t('Expéditeur affiché : {sender}', { sender: scenarioInfo.senderName })}</span>}
                {scenarioInfo?.subject && <span className="mt-0.5 block">{t('Objet : « {subject} »', { subject: scenarioInfo.subject })}</span>}
                {emailTemplate && <span className="mt-1.5 block font-medium text-amber-700 dark:text-amber-300">{t('E-mail remplacé par le vôtre : {name}', { name: emailTemplate.name })}</span>}
              </>
            ) : undefined}
            actions={(
              <>
                <button type="button" onClick={onPreviewEmail} disabled={previewPending.email} className={smallButtonClass}><Eye size={14} aria-hidden />{t('Aperçu')}</button>
                <button type="button" onClick={() => onPick(mode === 'LIBRARY' ? 'scenario' : 'email')} className={smallButtonClass}><Pencil size={14} aria-hidden />{t('Changer')}</button>
              </>
            )}
          />
        ) : (
          <div className="space-y-3">
            <button type="button" onClick={() => onPick(mode === 'LIBRARY' ? 'scenario' : 'email')} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none dark:bg-violet-600 dark:hover:bg-violet-500">
              <Plus size={16} aria-hidden />{mode === 'LIBRARY' ? t('Choisir un scénario') : t('Choisir un modèle d’e-mail')}
            </button>
            {showIssue && <Problem>{mode === 'LIBRARY' ? t('Choisissez un scénario pour continuer.') : t('Choisissez un modèle d’e-mail pour continuer.')}</Problem>}
          </div>
        )}
      </Block>

      {(mode === 'CUSTOM' || scenario) && (
        <Block title={t('Page de simulation')} optional help={t('S’affiche juste après le clic, avant la page pédagogique. Les formulaires y sont neutralisés.')}>
          {landing ? (
            <Chosen
              name={landing.name}
              tag={landingIsBundled ? t('incluse dans le scénario') : undefined}
              actions={(
                <>
                  <button type="button" onClick={onPreviewLanding} disabled={previewPending.landing} className={smallButtonClass}><Eye size={14} aria-hidden />{t('Aperçu')}</button>
                  <button type="button" onClick={() => onPick('page')} className={smallButtonClass}><Pencil size={14} aria-hidden />{t('Changer')}</button>
                  <button type="button" onClick={onClearLanding} className={smallButtonClass}>{t('Retirer')}</button>
                </>
              )}
            />
          ) : (
            <div className="space-y-3">
              <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">{t('Sans page, le clic mène directement à la page pédagogique, et la saisie d’identifiants ne peut pas être mesurée.')}</p>
              <button type="button" onClick={() => onPick('page')} className={smallButtonClass}><Plus size={14} aria-hidden />{t('Ajouter une page de simulation')}</button>
            </div>
          )}
        </Block>
      )}

      {mode === 'LIBRARY' && scenario && (
        <details className="group rounded-xl border border-dashed border-slate-200 px-4 py-3 dark:border-slate-800" open={Boolean(emailTemplate)}>
          <summary className="cursor-pointer text-sm font-semibold text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300">{t('Utiliser mon propre e-mail à la place du scénario')}</summary>
          <div className="mt-3 space-y-3">
            <p className="text-sm leading-5 text-slate-500 dark:text-slate-400">{t('Votre e-mail remplace celui du scénario ; la page et le parcours d’apprentissage sont conservés.')}</p>
            {emailTemplate ? (
              <Chosen name={emailTemplate.name} actions={(
                <>
                  <button type="button" onClick={onPreviewEmail} disabled={previewPending.email} className={smallButtonClass}><Eye size={14} aria-hidden />{t('Aperçu')}</button>
                  <button type="button" onClick={() => onPick('email')} className={smallButtonClass}><Pencil size={14} aria-hidden />{t('Changer')}</button>
                  <button type="button" onClick={onClearEmail} className={smallButtonClass}>{t('Retirer')}</button>
                </>
              )} />
            ) : (
              <button type="button" onClick={() => onPick('email')} className={smallButtonClass}><Plus size={14} aria-hidden />{t('Choisir un modèle d’e-mail')}</button>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
