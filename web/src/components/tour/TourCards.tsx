'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarClock, Check, Compass, LifeBuoy, RotateCcw, Send, Sparkles, Users, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { chaptersOf, estimateMinutes, type ChapterProgress, type TourStep } from '../../lib/product-tour';
import { tx, useT } from '../../lib/i18n';

/* The cards of the guided tour: pure presentation (where they go and how they move: TourStage.tsx).
   Restraint is the design: one accent (the product's violet) used only for the module's name and the page indicator, an "ink" primary button
   like the product's own main actions, a hairline table for the pages, and a tinted footer bar that holds every control. No tile behind the
   icon, no bullets, no gradient. */

export const CARD_WIDTH = { step: 400, welcome: 880, finish: 920, finishPlain: 520 } as const;
/** The opening page is laid out in two columns from this width. */
export const WELCOME_TWO_COLUMNS_FROM = 720;

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-900';
const ink = `inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[11px] bg-slate-950 px-4 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(15,23,42,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors hover:bg-slate-800 active:bg-slate-900 disabled:pointer-events-none motion-reduce:transition-none dark:bg-white dark:text-slate-950 dark:shadow-none dark:hover:bg-slate-200 ${FOCUS}`;
const ghost = `inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-0 motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white ${FOCUS}`;
const iconButton = `inline-flex h-10 w-10 items-center justify-center rounded-[11px] border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-0 motion-reduce:transition-none dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white ${FOCUS}`;
/** The tinted bar at the foot of a card: every control lives there, the reading above it stays clear. */
const FOOTER = 'flex items-center justify-between gap-3 border-t border-slate-200/70 bg-slate-50/90 px-6 py-3 dark:border-white/10 dark:bg-white/[0.04]';
const EYEBROW = 'inline-flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold tracking-[0.005em] text-violet-600 dark:text-violet-300';

/** A card is read once, so its title is what the stage focuses (a screen reader announces the step as the focus lands on it). */
const titleProps = { 'data-tour-title': '', tabIndex: -1 } as const;

function CloseButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={`-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 motion-reduce:transition-none pointer-coarse:h-11 pointer-coarse:w-11 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-slate-200 ${FOCUS.replace('ring-offset-slate-50', 'ring-offset-white')}`}>
      <X size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/**
 * A page indicator, as on a phone: one dot per module, the current one stretched, the ones already seen filled. Each dot is a way to jump to that
 * module: the tour is long enough that someone coming back to it wants to land on a module, not click through the ones before.
 */
function Dots({ chapters, probe, onJump }: { chapters: ChapterProgress[]; probe: boolean; onJump: (index: number) => void }) {
  const t = useT();
  return (
    <ol className="flex items-center" aria-label={t('Progression de la visite')}>
      {chapters.map((chapter) => {
        const done = chapter.reached === chapter.count;
        const current = chapter.reached > 0 && !done;
        const seen = chapter.reached > 0;
        return (
          <li key={chapter.id}>
            <button type="button" disabled={probe} onClick={() => onJump(chapter.first)} title={t(chapter.label)} aria-label={t('Aller à « {chapter} »', { chapter: t(chapter.label) })} aria-current={current ? 'step' : undefined} className="group flex h-8 items-center justify-center px-[3px] outline-none">
              <span className={`block h-1.5 rounded-full transition-[width,background-color] duration-300 ease-[var(--lx-ease)] group-focus-visible:ring-2 group-focus-visible:ring-violet-500 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-slate-50 motion-reduce:transition-none dark:group-focus-visible:ring-offset-slate-900 ${current ? 'w-5' : 'w-1.5 group-hover:scale-125'} ${seen ? 'bg-violet-600 dark:bg-violet-400' : 'bg-slate-300 group-hover:bg-slate-400 dark:bg-slate-600 dark:group-hover:bg-slate-500'}`} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** A step of the tour: where you are (module and number), what it is, what it holds, how to go on. `probe`: an invisible twin used only to measure the card. */
export function StepCard({ steps, index, compact, probe = false, onNext, onPrevious, onQuit, onJump }: {
  steps: readonly TourStep[]; index: number; /** A small screen: the card is a short panel, the pages of the module are left to the menu itself. */ compact: boolean; probe?: boolean;
  onNext: () => void; onPrevious: () => void; onQuit: () => void; onJump: (index: number) => void;
}) {
  const t = useT();
  const step = steps[index];
  const Icon = step.icon;
  const total = steps.length - 1;
  const chapters = chaptersOf(steps, index);
  return (
    <div>
      <div className="px-6 pb-5 pt-4">
        <div className="flex items-center justify-between gap-3">
          <p className={EYEBROW}><Icon size={15} strokeWidth={1.9} aria-hidden className="shrink-0" /><span className="truncate">{t(step.chapterLabel)}</span></p>
          <div className="flex items-center gap-1">
            <span className="text-xs font-medium tabular-nums text-slate-400 dark:text-slate-500" aria-label={t('Étape {n} sur {total}', { n: index, total })}><span aria-hidden>{index} / {total}</span></span>
            <CloseButton label={t('Quitter la visite')} onClick={onQuit} disabled={probe} />
          </div>
        </div>
        <h2 id={probe ? undefined : 'product-tour-title'} {...(probe ? {} : titleProps)} className="mt-2 text-[19px] font-semibold leading-[1.3] tracking-[-0.015em] text-slate-950 outline-none dark:text-white">{t(step.title)}</h2>
        <p id={probe ? undefined : 'product-tour-body'} className="mt-2 text-[14px] leading-[22px] text-slate-600 dark:text-slate-300">{t(step.body)}</p>
        {step.rows.length > 0 && !compact && (
          <dl className="mt-4 divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/10 dark:border-white/10">
            {step.rows.map((row) => (
              <div key={row.label} className="grid grid-cols-[8rem_1fr] gap-x-4 py-2 text-[13px] leading-[19px]">
                <dt className="font-medium text-slate-900 dark:text-slate-100">{t(row.label)}</dt>
                <dd className="text-slate-500 dark:text-slate-400">{t(row.text)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className={FOOTER}>
        <Dots chapters={chapters} probe={probe} onJump={onJump} />
        <div className="flex items-center gap-2">
          <button type="button" onClick={onPrevious} disabled={probe} aria-label={t('Précédent')} title={t('Précédent')} className={iconButton}><ArrowLeft size={16} strokeWidth={1.9} aria-hidden /></button>
          <button type="button" onClick={onNext} disabled={probe} className={ink}>{t('Suivant')}<ArrowRight size={16} strokeWidth={2.25} aria-hidden /></button>
        </div>
      </div>
    </div>
  );
}

const violetLarge = `inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 px-6 text-[15px] font-semibold text-white shadow-[0_6px_16px_-6px_rgba(109,40,217,0.6),inset_0_1px_0_rgba(255,255,255,0.18)] transition-[background-color,transform,box-shadow] hover:-translate-y-px hover:bg-violet-700 hover:shadow-[0_10px_20px_-8px_rgba(109,40,217,0.65),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-0 active:bg-violet-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${FOCUS.replace('ring-offset-slate-50', 'ring-offset-[#FFF8F0]')}`;

/** What the opening page lists: the menu's own entries, in the menu's own order. Each module has its own colour, so that it can be told apart at a glance. */
type MenuEntry = { id: string; label: string; icon: LucideIcon };

const HUES: Record<string, string> = {
  dashboard: 'bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300',
  simulator: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300',
  academy: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300',
  risk: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  sentinel: 'bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300',
  people: 'bg-teal-100 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300',
  insights: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300',
  league: 'bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300',
  footer: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
};

function menuEntries(steps: readonly TourStep[]): MenuEntry[] {
  return chaptersOf(steps, 0)
    .filter((chapter) => chapter.id !== 'handy')
    .map((chapter) => ({ id: chapter.id as string, label: chapter.label, icon: steps.find((s) => s.chapter === chapter.id)!.icon }));
}

/** The first word of the member's name, when there is a name (not an e-mail address). */
function firstNameOf(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first && !first.includes('@') ? first : null;
}

/**
 * The opening page. Warm and colourful, still plain in structure. Two columns on a wide screen: on a cream ground, a greeting by name, what this is
 * and how to begin; on the right, the route the tour will take — the menu's own entries, in the menu's own order, each in its own colour and linked
 * by a line that draws itself once (read from the real navigation, so it cannot show a page that is not there).
 */
export function WelcomeCard({ steps, wide, compact, onStart, onLater }: { steps: readonly TourStep[]; wide: boolean; compact: boolean; onStart: () => void; onLater: () => void }) {
  const t = useT();
  const { user } = useAuth();
  const name = firstNameOf(user?.name);
  const step = steps[0];
  const stepCount = steps.length - 1;
  // The assistant can be switched off by the organization: the page only promises it when it is there.
  const [hasAssistant] = useState(() => typeof document !== 'undefined' && document.querySelector('[data-tour="assistant"]') !== null);
  const entries = menuEntries(steps);
  const route = (
    <nav aria-label={t('Dans l’ordre du menu')} className={wide ? 'flex h-full flex-col justify-center' : ''}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">{t('Dans l’ordre du menu')}</p>
      {wide ? (
        <ol className="relative mt-4">
          <span aria-hidden className="tour-draw absolute bottom-[22px] left-[15px] top-[22px] w-0.5 rounded-full origin-top bg-gradient-to-b from-violet-300 via-slate-200 to-slate-200 dark:from-violet-400/60 dark:via-white/15 dark:to-white/15" />
          {entries.map((entry, i) => {
            const Icon = entry.icon;
            return (
              <li key={entry.id} className="tour-in relative flex h-11 items-center gap-3.5 text-[15px] font-medium text-slate-800 dark:text-slate-100" style={{ animationDelay: `${160 + i * 45}ms` }}>
                <span aria-hidden className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ring-[3px] ring-white dark:ring-slate-900 ${HUES[entry.id] ?? HUES.footer}`}><Icon size={17} strokeWidth={1.9} /></span>
                <span className="truncate">{t(entry.label)}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <ol className="mt-3 flex flex-wrap gap-1.5">
          {entries.map((entry) => {
            const Icon = entry.icon;
            return (
              <li key={entry.id} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-2 pr-3 text-[13px] font-medium ${HUES[entry.id] ?? HUES.footer}`}><Icon size={14} strokeWidth={1.9} aria-hidden />{t(entry.label)}</li>
            );
          })}
        </ol>
      )}
    </nav>
  );
  const AssistantIcon = hasAssistant ? Sparkles : LifeBuoy;
  return (
    <div className={wide ? 'grid grid-cols-[minmax(0,1fr)_19rem]' : ''}>
      <div className={`flex flex-col bg-[#FFF8F0] dark:bg-violet-950/30 ${compact ? 'px-6 pb-6 pt-6' : 'px-10 pb-8 pt-9'}`}>
        <div className={wide ? 'my-auto' : ''}>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 py-1 pl-2.5 pr-3 text-[12.5px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-200"><Compass size={14} strokeWidth={2} aria-hidden />{t('Visite guidée')}</p>
          {name && <p className={`font-medium text-orange-700 dark:text-orange-300 ${compact ? 'mt-4 text-[15px]' : 'mt-5 text-[17px]'}`}>{t('Bonjour {name},', { name })}</p>}
          <h2 id="product-tour-title" {...titleProps} className={`font-semibold tracking-[-0.03em] text-slate-950 outline-none dark:text-white ${name ? 'mt-1' : 'mt-4'} ${compact ? 'text-[28px] leading-[1.12]' : 'text-[40px] leading-[1.05]'}`}>{t(step.title)}</h2>
          <p id="product-tour-body" className={`mt-4 max-w-[26rem] text-balance text-slate-700 dark:text-slate-300 ${compact ? 'text-[15px] leading-6' : 'text-[17px] leading-[27px]'}`}>{t(step.body)}</p>
          <p className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">{t('{total} étapes, environ {minutes} minutes', { total: stepCount, minutes: estimateMinutes(stepCount) })}</p>
          {!wide && <div className="mt-5">{route}</div>}
          <div className={wide ? 'mt-8' : 'mt-6'}>
            <div className={compact ? 'flex flex-col gap-1' : 'flex flex-wrap items-center gap-2'}>
              <button type="button" onClick={onStart} className={`${violetLarge} ${compact ? 'w-full' : ''}`}>{t('Commencer la visite')}<ArrowRight size={17} strokeWidth={2.25} aria-hidden /></button>
              <button type="button" onClick={onLater} className={`${ghost} h-12 hover:bg-amber-100/70 dark:hover:bg-white/10 ${compact ? 'w-full' : ''}`}>{t('Plus tard')}</button>
            </div>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t('Vous pourrez la relancer depuis le menu de votre compte.')}</p>
          </div>
        </div>
        <p className={`flex items-start gap-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300 ${wide ? 'mt-7 border-t border-amber-200/60 pt-5 dark:border-white/10' : 'mt-5 border-t border-amber-200/60 pt-4 dark:border-white/10'}`}>
          <AssistantIcon size={16} strokeWidth={1.9} aria-hidden className="mt-0.5 shrink-0 text-orange-500 dark:text-orange-300" />
          <span>{hasAssistant ? t('Un doute en chemin ? Le centre d’aide et l’assistant sont là pour vous.') : t('Un doute en chemin ? Le centre d’aide est là pour vous.')}</span>
        </p>
      </div>
      {wide && <div className="px-6 py-8">{route}</div>}
    </div>
  );
}

/** One line of the sequence on the closing card: what to do, why, where (when there is a page for it), and the colour of the module it belongs to. */
type Move = { href: string | null; title: string; hint: string; icon: LucideIcon; hue: string };

/**
 * What the closing card suggests, from what the tour really showed. The order is the product's own: a campaign needs people to send to (the server refuses
 * one without), and its sending is always the person's decision (now, on a date, or later). Empty when the member was shown neither step.
 */
function movesOf(steps: readonly TourStep[], hasEmployees: boolean): Move[] {
  // tx() keeps the literal type of each text: the sequence is typed as plain strings, then filled only with what the tour really showed.
  const hasCampaign = steps.some((s) => s.id === 'simulator-action');
  return [
    ...(steps.some((s) => s.id === 'people-action') && !hasEmployees ? [{ href: '/employees', title: tx('Ajoutez vos employés'), hint: tx('Sans eux, aucune simulation ne peut partir.'), icon: Users, hue: HUES.people }] : []),
    ...(hasCampaign ? [
      { href: '/campaigns', title: tx('Préparez votre première campagne'), hint: tx('Choisissez un scénario et ceux qui le recevront.'), icon: Send, hue: HUES.simulator },
      { href: null, title: tx('Décidez quand elle part'), hint: tx('Tout de suite, à une date précise ou plus tard. Rien ne part sans votre accord.'), icon: CalendarClock, hue: HUES.risk },
    ] : []),
  ];
}
export const finishHasMoves = (steps: readonly TourStep[], hasEmployees: boolean) => movesOf(steps, hasEmployees).length > 0;

/**
 * The closing page, in the same spirit as the opening one: a cream ground with a greeting and the two ways out on the left; on the right, the first
 * steps as a short route, each in the colour of its module. The first two are links, the third is a decision, not a page: its marker is outlined.
 */
export function FinishCard({ steps, hasEmployees, wide, compact, onClose, onReplay }: { steps: readonly TourStep[]; /** The organization already has active employees (the quick start may have just added them): the first suggestion would be moot. */ hasEmployees: boolean; wide: boolean; compact: boolean; onClose: (goHome: boolean) => void; onReplay: () => void }) {
  const t = useT();
  const { user } = useAuth();
  const name = firstNameOf(user?.name);
  const moves = movesOf(steps, hasEmployees);
  const route = (
    <div className={wide ? 'flex h-full flex-col justify-center' : ''}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">{t('Pour bien commencer')}</p>
      <ol className="relative mt-4">
        {moves.length > 1 && <span aria-hidden className="tour-draw absolute left-[15px] top-6 w-0.5 origin-top rounded-full bg-gradient-to-b from-teal-300 via-rose-300 to-amber-300 dark:from-teal-400/60 dark:via-rose-400/60 dark:to-amber-400/60" style={{ bottom: wide ? 52 : 40 }} />}
        {moves.map((move, i) => {
          const Icon = move.icon;
          const chip = (
            <span aria-hidden className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ring-[3px] ring-white dark:ring-slate-900 ${move.href ? move.hue : `${move.hue} border border-dashed border-amber-400/80 dark:border-amber-300/60`}`}><Icon size={17} strokeWidth={1.9} /></span>
          );
          const text = (
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-6 text-slate-900 dark:text-slate-100">{t(move.title)}</span>
              <span className="block text-[13px] leading-5 text-slate-500 dark:text-slate-400">{t(move.hint)}</span>
            </span>
          );
          return (
            <li key={move.title} className="tour-in relative pb-3 last:pb-0" style={{ animationDelay: `${180 + i * 90}ms` }}>
              {move.href ? (
                <Link href={move.href} onClick={() => onClose(false)} className={`group -mx-2 flex items-start gap-3.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-slate-50 motion-reduce:transition-none dark:hover:bg-white/5 ${FOCUS.replace('ring-offset-slate-50', 'ring-offset-white')}`}>
                  {chip}{text}
                  <ArrowRight size={16} strokeWidth={1.75} aria-hidden className="mt-2 shrink-0 text-slate-300 transition-[transform,color] group-hover:translate-x-0.5 group-hover:text-slate-700 motion-reduce:transition-none dark:text-slate-600 dark:group-hover:text-slate-200" />
                </Link>
              ) : (
                <div className="-mx-2 flex items-start gap-3.5 px-2 py-1.5">{chip}{text}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
  return (
    <div className={wide ? 'grid grid-cols-[minmax(0,1fr)_23rem]' : ''}>
      <div className={`flex flex-col bg-[#FFF8F0] dark:bg-violet-950/30 ${compact ? 'px-6 pb-6 pt-6' : 'px-10 pb-9 pt-9'}`}>
        <div className={wide ? 'my-auto' : ''}>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 py-1 pl-2.5 pr-3 text-[12.5px] font-semibold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200">
            <svg aria-hidden viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round"><path className="lx-draw" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            {t('Visite terminée')}
          </p>
          {name && <p className={`font-medium text-orange-700 dark:text-orange-300 ${compact ? 'mt-4 text-[15px]' : 'mt-5 text-[17px]'}`}>{t('Bravo {name},', { name })}</p>}
          <h2 id="product-tour-title" {...titleProps} className={`font-semibold tracking-[-0.03em] text-slate-950 outline-none dark:text-white ${name ? 'mt-1' : 'mt-4'} text-balance ${compact ? 'text-[28px] leading-[1.12]' : 'text-[38px] leading-[1.06]'}`}>{t('Vous savez où tout se trouve')}</h2>
          <p id="product-tour-body" className={`mt-4 max-w-[26rem] text-balance text-slate-700 dark:text-slate-300 ${compact ? 'text-[15px] leading-6' : 'text-[17px] leading-[27px]'}`}>{t('Le menu garde le même ordre que la visite. Si vous avez un doute, le centre d’aide et l’assistant sont toujours là.')}</p>
          {!wide && moves.length > 0 && <div className="mt-6 rounded-2xl bg-white/70 px-4 py-4 dark:bg-white/[0.04]">{route}</div>}
          <div className={`${wide ? 'mt-9' : 'mt-6'} ${compact ? 'flex flex-col gap-1' : 'flex flex-wrap items-center gap-2'}`}>
            <button type="button" onClick={() => onClose(true)} className={`${violetLarge} ${compact ? 'w-full' : ''}`}>{t('Terminer')}<Check size={17} strokeWidth={2.5} aria-hidden /></button>
            <button type="button" onClick={onReplay} className={`${ghost} h-12 hover:bg-amber-100/70 dark:hover:bg-white/10 ${compact ? 'w-full' : ''}`}><RotateCcw size={15} strokeWidth={1.75} aria-hidden />{t('Revoir la visite')}</button>
          </div>
        </div>
      </div>
      {wide && moves.length > 0 && <div className="px-6 py-8">{route}</div>}
    </div>
  );
}
