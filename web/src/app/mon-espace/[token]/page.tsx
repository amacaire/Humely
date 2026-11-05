"use client";

import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronDown, Download, X } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { OrgBrand, type PublicBranding } from '../../../components/brand/OrgBrand';
import { PersonAvatar } from '../../../components/league/PersonAvatar';
import { ManagerVisibilityNote } from '../../../components/league/ManagerVisibilityNote';
import { NoticeView } from '../../../components/league/NoticeView';
import { RequestLinkForm } from '../../../components/portal/RequestLinkForm';
import { portalApi, type LeagueRow, type PortalDashboard, type PortalLeague, type PortalProfile, type PortalTraining, type SkillBand } from '../../../lib/employee-portal';
import { getApiOrigin, PublicApiError } from '../../../lib/api';
import { BAND_LABEL, MAX_PHOTO_BYTES, actionFailure, courseCta, courseFacts, focusText, greetingLine, planCourses, portalDate, skillsView, type PortalCourse } from '../../../lib/portal-view';

/* ---------- Layout primitives. One surface style; hierarchy comes from placement and type, not from colour or decoration. ---------- */

function Shell({ children, account, branding }: { children: React.ReactNode; account?: React.ReactNode; branding?: PublicBranding | null }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <OrgBrand branding={branding} product="Mon espace" />
          {account}
        </header>
        {children}
      </div>
    </main>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return <Shell><div role="status" className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-lg font-semibold text-slate-950">{title}</h1><div className="mt-2 text-sm leading-6 text-slate-600">{children}</div></div></Shell>;
}

/** A link can stop working while the page is open, as well as before: both end here, with the way back on the same screen. */
function LinkGone({ expired }: { expired: boolean }) {
  return (
    <Notice title={expired ? 'Ce lien a expiré' : 'Ce lien n’est plus valide'}>
      <p>Indiquez votre adresse professionnelle : un nouveau lien vous est envoyé par e-mail.</p>
      <RequestLinkForm />
    </Notice>
  );
}

const SURFACE = 'rounded-xl border border-slate-200 bg-white';
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2';
const SECONDARY_BUTTON = `inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 ${FOCUS}`;
const TEXT_TOGGLE = `flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-950 ${FOCUS}`;

function Section({ id, title, aside, children, className = '' }: { id: string; title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id={id} className="scroll-mt-6 text-sm font-semibold text-slate-950">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Chevron() {
  return <ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />;
}

/** Rare settings: one click away, never in the way. */
function Fold({ id, title, hint, open, onToggle, children }: { id: string; title: string; hint: string; open: boolean; onToggle: (open: boolean) => void; children: React.ReactNode }) {
  return (
    <details id={id} open={open} onToggle={(e) => onToggle(e.currentTarget.open)} className="group scroll-mt-6">
      <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-3 ${FOCUS}`}>
        <span className="text-sm font-semibold text-slate-950">{title}</span>
        <span className="flex items-center gap-1.5 text-right text-xs text-slate-600">{hint}<Chevron /></span>
      </summary>
      <div className="space-y-5 border-t border-slate-100 p-5">{children}</div>
    </details>
  );
}

/** Used when the risk model has no specific advice for the person yet: what to do, in the words of the skill to work on. */
const TIPS: Record<string, string> = {
  phishing: 'Vérifiez la vraie adresse d’un lien avant de cliquer. Un message qui crée de l’urgence mérite une seconde lecture.',
  credential: 'Une page qui demande votre mot de passe après un lien reçu par e-mail doit être vérifiée. Passez plutôt par vos favoris.',
  reporting: 'Un message suspect signalé aide toute l’équipe. Signalez-le avant même de savoir si c’est une simulation.',
  attachment: 'Une pièce jointe inattendue se confirme auprès de l’expéditeur, par un autre canal, avant toute ouverture.',
  socialEngineering: 'Une demande urgente et confidentielle, par téléphone ou SMS, se vérifie toujours par un autre canal.',
};
const DEFAULT_TIP = 'Si un message vous paraît inhabituel, signalez-le : vous protégez aussi vos collègues.';

/** Words first; colour only supports them. No red here: this describes what to practise, it does not judge anyone. */
const BAND_TEXT: Record<SkillBand, string> = {
  SOLID: 'text-emerald-800',
  PRACTICE: 'text-slate-700',
  REINFORCE: 'text-amber-800',
  NOT_MEASURED: 'text-slate-600',
};

/** One course still to do, on one line: what it is, what matters about it, and the way in. */
function CourseRow({ training, starting, busy, onStart }: { training: PortalCourse; starting: boolean; busy: boolean; onStart: (id: string) => void }) {
  const facts = courseFacts(training);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
      <div className="min-w-0 flex-1 basis-56">
        <h3 className="text-sm font-medium text-slate-950">{training.title}</h3>
        <p className={`mt-0.5 text-xs leading-5 ${training.daysOverdue ? 'text-rose-800' : 'text-slate-600'}`}>{facts}</p>
      </div>
      <button type="button" disabled={busy} onClick={() => onStart(training.id)} className={SECONDARY_BUTTON}>{starting ? 'Chargement…' : courseCta(training)}</button>
    </li>
  );
}

function LeagueRowItem({ row }: { row: LeagueRow }) {
  return (
    <li className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${row.you ? 'bg-slate-100 font-medium' : ''}`}>
      <span className="w-5 shrink-0 text-right text-xs tabular-nums text-slate-600" aria-label={`Rang ${row.rank}`}>{row.rank}</span>
      {row.avatarUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${getApiOrigin()}${row.avatarUrl}`} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" />
      )}
      <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{row.label}{row.you && ' (vous)'}</span>
      <span className="shrink-0 text-xs tabular-nums text-slate-700">{row.value} pts</span>
    </li>
  );
}

/** Cyber League: taking part is the employee's own choice, and it applies everywhere (podium, monthly ranking, palmarès, title).
 * Joining and leaving carry the same visual weight: leaving is a right, not a hidden option.
 * The board — only when the organisation opened the individual ranking — lists people who take part, under their alias. */
function LeaguePanel({ league, busy, onToggle }: { league: NonNullable<PortalLeague>; busy: boolean; onToggle: (optIn: boolean) => void }) {
  const board = league.board;
  const rows = board?.rows ?? [];
  const me = board?.me ?? null;
  const meOutsideTop = me && !rows.some((r) => r.you);
  return (
    <Section id="league" title="Cyber League">
      <div className={`${SURFACE} space-y-3 p-5`}>
        <p className="text-sm leading-6 text-slate-700">{league.optedIn ? 'Vous participez : vous pouvez apparaître au classement du mois et au palmarès. Vous pouvez arrêter quand vous voulez.' : 'Vous n’apparaissez dans aucun classement. Si vous participez, vous pourrez apparaître au classement du mois et au palmarès. En arrêtant, vous disparaîtrez aussi des mois passés.'}</p>
        <ManagerVisibilityNote alwaysLight managerNames={league.managerNames === true} />
        <button type="button" disabled={busy} onClick={() => onToggle(!league.optedIn)} className={SECONDARY_BUTTON}>{league.optedIn ? 'Ne plus participer' : 'Participer'}</button>
        {league.minParticipants && <p className="text-xs leading-5 text-slate-600">Le classement s’affiche à partir de {league.minParticipants} participants, pour que personne ne soit reconnaissable.</p>}
        {board && rows.length === 0 && !me && !league.minParticipants && <p className="text-xs leading-5 text-slate-600">Personne n’a encore de points ce mois-ci.</p>}
        {(rows.length > 0 || me) && (
          <details className="group">
            <summary className={TEXT_TOGGLE}>Voir le classement du mois<Chevron /></summary>
            <ol className="mt-1 space-y-0.5">
              {rows.map((r) => <LeagueRowItem key={r.rank} row={r} />)}
              {meOutsideTop && me && <LeagueRowItem row={me} />}
            </ol>
          </details>
        )}
      </div>
    </Section>
  );
}

/** Each choice is saved as soon as it is made, on its own: nothing can be half saved, and no draft can be lost. */
function ProfileSection({ profile, contact, busy, onPhoto, onRemovePhoto, onReminders, onRecap, onError }: {
  profile: PortalProfile;
  contact: string;
  busy: boolean;
  onPhoto: (file: File) => void;
  onRemovePhoto: () => void;
  onReminders: (enabled: boolean) => void;
  onRecap: (subscribed: boolean) => void;
  onError: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    if (picked.size > MAX_PHOTO_BYTES) return onError('Photo trop volumineuse (2 Mo maximum).');
    onPhoto(picked);
  };
  const avatar = profile.avatarUrl ? `${getApiOrigin()}${profile.avatarUrl}` : null;
  return (
    <>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Nom sur vos certificats</h3>
        <p className="mt-1 text-sm text-slate-800">{profile.fullName}</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">Une erreur ? Votre nom et votre adresse sont gérés par votre organisation : demandez la correction à {contact}.</p>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-900">E-mails</legend>
        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm text-slate-800">
          <input type="checkbox" checked={profile.remindersEnabled} disabled={busy} onChange={(e) => onReminders(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-slate-900" />
          <span>Recevoir les rappels de formation<span className="mt-0.5 block text-xs leading-5 text-slate-600">Votre organisation peut vous relancer pour une formation restée à terminer. Décocher ne supprime aucune formation.</span></span>
        </label>
        {profile.recapAvailable && (
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm text-slate-800">
            <input type="checkbox" checked={profile.recapSubscribed} disabled={busy} onChange={(e) => onRecap(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-slate-900" />
            <span>Recevoir le récapitulatif mensuel de la Cyber League<span className="mt-0.5 block text-xs leading-5 text-slate-600">Vos points et vos actions du mois, si votre organisation l’envoie.</span></span>
          </label>
        )}
      </fieldset>

      {(profile.photoOffered || avatar) && (
        <div className="flex flex-wrap items-center gap-4">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="Votre photo de profil" className="h-14 w-14 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-200 text-lg font-semibold text-slate-800">{profile.firstName.trim().charAt(0).toUpperCase() || '?'}</span>
          )}
          <div className="min-w-0 flex-1 basis-60">
            <h3 className="text-sm font-semibold text-slate-900">Photo</h3>
            <p className="mt-0.5 text-xs leading-5 text-slate-600">Facultative. Visible par les responsables de votre organisation{profile.photoInRankings ? ' et, si vous participez à la Cyber League, par vos collègues dans les classements' : ''}. Ses données cachées (lieu, appareil) sont retirées à l’envoi.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className={SECONDARY_BUTTON}>{avatar ? 'Changer' : 'Ajouter'}</button>
            {avatar && <button type="button" disabled={busy} onClick={onRemovePhoto} className={SECONDARY_BUTTON}>Retirer</button>}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choisir une photo" className="sr-only" tabIndex={-1} onChange={pick} />
        </div>
      )}
    </>
  );
}

function DataSection({ token, data, busy, onRevoke, loadNotice }: { token: string; data: PortalDashboard; busy: boolean; onRevoke: () => void; loadNotice: boolean }) {
  const notice = useQuery({ queryKey: ['employee-portal', token, 'notice'], queryFn: () => portalApi.notice(token), enabled: loadNotice && Boolean(data.league), retry: false, staleTime: 300_000 });
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Qui voit quoi</h3>
        <p className="mt-1 text-sm leading-6 text-slate-700">Vos collègues n’ont pas accès à cette page. Selon leurs droits, les personnes qui pilotent la sensibilisation dans votre organisation peuvent voir vos formations (état, score, dates), vos résultats aux simulations et le niveau de risque calculé à partir de ceux-ci.</p>
        {data.league && <ManagerVisibilityNote alwaysLight managerNames={data.league.managerNames === true} className="mt-2" />}
      </div>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Vos droits</h3>
        <p className="mt-1 text-sm leading-6 text-slate-700">{data.contacts.dpo ? <>Pour accéder à vos données, les faire corriger ou poser une question, contactez le délégué à la protection des données : <strong className="break-all font-semibold">{data.contacts.dpo}</strong>.</> : 'Pour accéder à vos données, les faire corriger ou poser une question, adressez-vous à votre service RH ou à votre responsable informatique.'}</p>
        {data.league && (
          <details className="mt-2">
            <summary className={TEXT_TOGGLE}>Lire la note d’information de la Cyber League</summary>
            <div className="mt-2">{notice.data ? <NoticeView notice={notice.data} headingLevel={3} /> : notice.isError ? <p className="text-sm text-slate-600">La note n’a pas pu être chargée. Réessayez dans un instant.</p> : <p className="text-sm text-slate-600">Chargement…</p>}</div>
          </details>
        )}
      </div>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Votre lien d’accès</h3>
        <p className="mt-1 text-sm leading-6 text-slate-700">Ce lien vous est personnel : quiconque le possède voit cette page. Il reste valable jusqu’au {portalDate(data.linkExpiresAt)}, et vous pouvez en demander un autre à tout moment.</p>
        {confirming ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
            <p className="basis-full text-sm text-slate-800">Couper tous vos autres liens ? Celui-ci continuera de fonctionner.</p>
            <button type="button" disabled={busy} onClick={() => { onRevoke(); setConfirming(false); }} className={`inline-flex min-h-11 items-center rounded-lg bg-slate-950 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 ${FOCUS}`}>Couper mes autres liens</button>
            <button type="button" onClick={() => setConfirming(false)} className={SECONDARY_BUTTON}>Annuler</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className={`mt-2 ${SECONDARY_BUTTON}`}>Un lien a été transféré par erreur ?</button>
        )}
      </div>
    </>
  );
}

/** Enough for the latest proofs; the rest is one click away, so the list never pushes the page down. */
const CERTIFICATES_SHOWN = 3;

const certificateFilename = (title: string) => `certificat-${title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}.pdf`;

/**
 * /mon-espace/:token — the employee's own coach. It assembles what the owning services already compute (assignments,
 * progression, risk-derived skill bands) and shows bands and actions, never raw risk scores or other people's data.
 */
export default function EmployeePortalPage() {
  const { token } = useParams<{ token: string }>();
  const [startingId, setStartingId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [gone, setGone] = useState<'INVALID' | 'EXPIRED' | null>(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [allCertificates, setAllCertificates] = useState(false);
  // Coming back from a finished course: said once, then the mark leaves the address so a favourite does not repeat it.
  const [justFinished, setJustFinished] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('terminee'));
  useEffect(() => { if (window.location.search) window.history.replaceState(null, '', window.location.pathname); }, []);

  // Refreshed when the person comes back to the tab, not on a timer: nothing on this page needs to move by the second.
  const { data, error, isLoading, isFetching, refetch } = useQuery<PortalDashboard, PublicApiError>({
    queryKey: ['employee-portal', token],
    queryFn: () => portalApi.get(token),
    retry: false,
    refetchOnWindowFocus: true,
  });

  /** Every action fails the same way: in words, on the page. A link cut in the meantime leads to the screen that gives a new one. */
  const fail = (cause: unknown) => {
    const api = cause instanceof PublicApiError ? cause : null;
    if (api?.status === 410) return setGone(api.code === 'EXPIRED' ? 'EXPIRED' : 'INVALID');
    setConfirmation(null);
    setProblem(actionFailure(api?.status, api?.message));
  };
  const save = async (action: () => Promise<unknown>, done?: string) => {
    setProblem(null);
    setConfirmation(null);
    setSaving(true);
    try {
      await action();
      await refetch();
      if (done) setConfirmation(done);
    } catch (cause) {
      fail(cause);
    } finally {
      setSaving(false);
    }
  };

  const leagueToggle = useMutation({
    mutationFn: (optIn: boolean) => portalApi.setLeague(token, optIn),
    onMutate: () => setProblem(null),
    onSuccess: () => void refetch(),
    onError: fail,
  });
  const start = useMutation({
    mutationFn: (assignmentId: string) => portalApi.startTraining(token, assignmentId),
    onMutate: (assignmentId) => { setProblem(null); setStartingId(assignmentId); },
    onSuccess: ({ path }) => { window.location.href = path; },
    onError: fail,
    onSettled: () => setStartingId(null),
  });
  const downloadCertificate = async (training: PortalTraining) => {
    setProblem(null);
    setDownloading(training.id);
    try {
      const url = URL.createObjectURL(await portalApi.certificate(token, training.id));
      const link = document.createElement('a');
      link.href = url;
      link.download = certificateFilename(training.title);
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      fail(cause);
    } finally {
      setDownloading(null);
    }
  };

  const queryGone = error?.status === 410;
  if (gone || queryGone) return <LinkGone expired={gone === 'EXPIRED' || (queryGone && error?.code === 'EXPIRED')} />;
  if (isLoading) {
    return (
      <Shell>
        <div role="status" aria-live="polite" className="space-y-4 motion-safe:animate-pulse">
          <span className="sr-only">Chargement…</span>
          <div className="h-8 w-48 rounded-lg bg-slate-200/70" />
          <div className="h-40 rounded-xl bg-slate-200/70" />
          <div className="h-56 rounded-xl bg-slate-200/70" />
        </div>
      </Shell>
    );
  }
  if (error && !data) {
    return (
      <Notice title="Impossible de charger cette page">
        <p>{actionFailure(error.status, undefined)}</p>
        <button type="button" onClick={() => void refetch()} className={`mt-3 ${SECONDARY_BUTTON}`}>Réessayer</button>
      </Notice>
    );
  }
  if (!data) return null;

  const { nextBestAction, trainings, progression, health, recentActivity, firstName, skills, league, contacts, profile } = data;
  const { focus, next } = planCourses(trainings.toDo, trainings.overdue);
  const done = trainings.done;
  const total = trainings.toDo.length + done.length;
  const skillLines = skillsView(skills);
  // The model's own advice when it has one; otherwise the plain reflex that goes with the skill to work on.
  const advice = nextBestAction.kind === 'RISK' ? nextBestAction.title : skillLines.focus ? TIPS[skillLines.focus.key] ?? DEFAULT_TIP : DEFAULT_TIP;
  const detailCount = skillLines.measured.length + skillLines.notMeasured.length;

  const openProfile = () => {
    setProfileOpen(true);
    document.getElementById('profile-settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const account = (
    <button type="button" onClick={openProfile} className={`group flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-1.5 hover:bg-white ${FOCUS}`}>
      <PersonAvatar label={profile.firstName} initials={profile.firstName.trim().charAt(0).toUpperCase() || '?'} levelIcon="" avatarUrl={profile.avatarUrl} size="sm" />
      <span className="text-sm font-medium text-slate-800">Mon profil</span>
    </button>
  );

  return (
    <Shell account={account} branding={data.branding}>
      {/* What just went wrong or right: at the top, in words, and it stays until dismissed or replaced. */}
      {problem && (
        <div role="alert" className="sticky top-3 z-20 flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-900">
          <span>{problem}</span>
          <button type="button" aria-label="Fermer ce message" onClick={() => setProblem(null)} className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-rose-100"><X size={15} aria-hidden /></button>
        </div>
      )}
      {confirmation && !problem && <p role="status" className="sticky top-3 z-20 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-900">{confirmation}</p>}
      {justFinished && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-900">
          <span>Formation terminée. {done.length > 0 && <a href="#certificates" className="underline">Votre certificat est disponible.</a>}</span>
          <button type="button" aria-label="Fermer ce message" onClick={() => setJustFinished(false)} className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-emerald-100"><X size={15} aria-hidden /></button>
        </div>
      )}
      {error && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <span>Cette page n’a pas pu être actualisée : les informations affichées datent peut-être un peu.</span>
          <button type="button" disabled={isFetching} onClick={() => void refetch()} className="min-h-11 rounded-lg px-3 font-medium underline disabled:opacity-50">Réessayer</button>
        </div>
      )}

      {/* Where I stand, in one sentence and one bar over the person's real list of courses. */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Bonjour {firstName}</h1>
        <p className="mt-1 text-sm text-slate-700">{greetingLine({ total, done: done.length, overdue: trainings.overdue.length })}</p>
        {total > 0 && (
          <div role="progressbar" aria-label="Formations terminées" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done.length} className="mt-3 h-1 max-w-sm overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-violet-700" style={{ width: `${(done.length / total) * 100}%` }} />
          </div>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {/* The one thing to do now. */}
          {focus ? (
            <section aria-labelledby="next-action" className={`${SURFACE} p-5 sm:p-6`}>
              <p className={`text-xs font-medium ${focus.daysOverdue ? 'text-rose-800' : 'text-slate-600'}`}>{focus.daysOverdue ? `En retard de ${focus.daysOverdue} jour${focus.daysOverdue > 1 ? 's' : ''}` : 'À faire maintenant'}</p>
              <h2 id="next-action" className="mt-1 text-xl font-semibold leading-snug text-slate-950">{focus.title}</h2>
              {focus.description && <p className="mt-1.5 line-clamp-2 max-w-2xl text-sm leading-6 text-slate-700">{focus.description}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="button" disabled={start.isPending} onClick={() => start.mutate(focus.id)} className={`inline-flex min-h-11 items-center rounded-lg bg-violet-700 px-5 text-sm font-medium text-white hover:bg-violet-800 disabled:opacity-60 ${FOCUS}`}>{startingId === focus.id ? 'Chargement…' : courseCta(focus)}</button>
                <p className="text-sm text-slate-700">{focusText(focus)}</p>
              </div>
            </section>
          ) : (
            <section aria-labelledby="next-action" className={`${SURFACE} flex items-center gap-4 p-5 sm:p-6`}>
              <div className="min-w-0 flex-1">
                <h2 id="next-action" className="text-lg font-semibold text-slate-950">Rien à faire pour l’instant</h2>
                <p className="mt-1 text-sm leading-6 text-slate-700">Vous recevrez un e-mail quand une formation vous sera proposée.</p>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset, decorative */}
              <img src="/brand/mascot/mascot-waving.png" alt="" className="h-20 w-auto shrink-0 object-contain" />
            </section>
          )}

          {/* The others, most urgent first. The one above is not repeated here. */}
          {next.length > 0 && (
            <Section id="my-trainings" title="Ensuite">
              <ul className={`${SURFACE} divide-y divide-slate-100`}>
                {next.map((t) => <CourseRow key={t.id} training={t} starting={startingId === t.id} busy={start.isPending} onStart={(id) => start.mutate(id)} />)}
              </ul>
            </Section>
          )}

          {/* Proof: what is finished and its certificate. */}
          {done.length > 0 && (
            <Section id="certificates" title="Formations terminées et certificats">
              <ul className={`${SURFACE} divide-y divide-slate-100`}>
                {(allCertificates ? done : done.slice(0, CERTIFICATES_SHOWN)).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-slate-950" title={t.title}>{t.title}</p>
                      <p className="text-xs leading-5 text-slate-600">{t.completedAt ? `Terminée le ${portalDate(t.completedAt)}` : 'Terminée'}{t.score !== null ? ` · ${t.score} %` : ''}</p>
                    </div>
                    <button type="button" disabled={downloading === t.id} onClick={() => void downloadCertificate(t)} className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 ${FOCUS}`} aria-label={`Télécharger le certificat de « ${t.title} »`}>
                      <Download size={15} aria-hidden /><span className="hidden sm:inline">{downloading === t.id ? 'Préparation…' : 'Certificat'}</span>
                    </button>
                  </li>
                ))}
                {done.length > CERTIFICATES_SHOWN && (
                  <li className="px-5 py-1">
                    <button type="button" aria-expanded={allCertificates} onClick={() => setAllCertificates(!allCertificates)} className={`min-h-11 text-sm font-medium text-slate-700 hover:text-slate-950 ${FOCUS}`}>{allCertificates ? 'Réduire la liste' : `Voir les ${done.length - CERTIFICATES_SHOWN} autres`}</button>
                  </li>
                )}
              </ul>
            </Section>
          )}
        </div>

        <aside aria-label="Vos réflexes et votre progression" hidden={!health && !progression} className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* Simulations and reflexes, in the words of the model written for the person: never a score, never a list of mistakes. */}
          {health && (
            <Section id="reflexes" title="Vos réflexes">
              <div className={`${SURFACE} p-5`}>
                <p className="text-sm font-medium text-slate-950">{health.label}{health.trajectory === 'IMPROVING' && <span className="font-normal text-emerald-800"> · en progrès</span>}</p>
                <p className="mt-1 text-sm leading-6 text-slate-700">{health.text}</p>
                {health.strengths.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-sm leading-6 text-slate-700">
                    {health.strengths.map((s) => <li key={s}>{s}</li>)}
                  </ul>
                )}
                <div className="mt-3 border-t border-slate-100 pt-3">
                  {skillLines.focus && <p className="text-sm font-medium text-slate-950">À travailler : {skillLines.focus.label.toLowerCase()}</p>}
                  <p className="mt-0.5 text-sm leading-6 text-slate-700">{advice}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-700">{contacts.security ? <>Un message suspect ? Votre contact : <strong className="break-words font-medium">{contacts.security}</strong>.</> : 'Un message suspect ? Adressez-vous à votre service informatique.'}</p>
                </div>
                {detailCount > 0 && (
                  <details className="group mt-1">
                    <summary className={TEXT_TOGGLE}>Voir mes compétences<Chevron /></summary>
                    <ul className="mt-1 space-y-1.5">
                      {[...skillLines.measured, ...skillLines.notMeasured].map((s) => <li key={s.key} className="flex items-baseline justify-between gap-3 text-sm text-slate-800"><span className="min-w-0">{s.label}</span><span className={`shrink-0 text-xs font-medium ${BAND_TEXT[s.band]}`}>{BAND_LABEL[s.band]}</span></li>)}
                    </ul>
                  </details>
                )}
                {health.updatedOn && <p className="mt-2 text-xs text-slate-600">Bilan du {portalDate(health.updatedOn)}</p>}
              </div>
            </Section>
          )}

          {progression && (
            <Section id="level" title="Votre niveau">
              <div className={`${SURFACE} p-5`}>
                <p className="flex items-baseline justify-between gap-3"><span className="text-sm font-medium text-slate-950">{progression.level.name}</span><span className="text-xs tabular-nums text-slate-600">{progression.totalXp} XP</span></p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-slate-700" style={{ width: `${progression.levelPercent}%` }} /></div>
                {/* The level follows points earned over time: it says how active someone is, not how solid their reflexes are. */}
                <p className="mt-2 text-xs leading-5 text-slate-600">{progression.nextLevel ? `Encore ${progression.nextLevel.remaining} XP pour le niveau ${progression.nextLevel.name}. ` : ''}Il reflète vos actions, pas vos compétences.</p>
                {recentActivity.length > 0 && (
                  <details className="group mt-1">
                    <summary className={TEXT_TOGGLE}>Dernières réussites<Chevron /></summary>
                    <ul className="mt-1 space-y-1.5 text-sm text-slate-800">
                      {recentActivity.slice(0, 5).map((a, i) => (
                        <li key={`${a.at}-${i}`} className="flex items-baseline justify-between gap-3"><span className="min-w-0">{a.label}<span className="block text-xs text-slate-600">{portalDate(a.at)}</span></span><span className="shrink-0 text-xs tabular-nums text-slate-700">+{a.xp} XP</span></li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </Section>
          )}
        </aside>

        {/* Under the courses on a large screen; on a phone, last: reflexes matter more than a ranking. */}
        {league && <div className="min-w-0 lg:col-start-1"><LeaguePanel league={league} busy={leagueToggle.isPending} onToggle={(optIn) => leagueToggle.mutate(optIn)} /></div>}
      </div>

      {/* Settings and rights are one click away but never in the way. */}
      <div className={`${SURFACE} divide-y divide-slate-100`}>
        <Fold id="profile-settings" title="Mon profil et mes préférences" hint="Nom, e-mails, photo" open={profileOpen} onToggle={setProfileOpen}>
          <ProfileSection
            profile={profile}
            contact={contacts.security ?? 'votre service RH ou informatique'}
            busy={saving}
            onError={(message) => { setConfirmation(null); setProblem(message); }}
            onPhoto={(file) => void save(() => portalApi.uploadAvatar(token, file), 'Photo enregistrée.')}
            onRemovePhoto={() => void save(() => portalApi.removeAvatar(token), 'Photo retirée.')}
            onReminders={(enabled) => void save(() => portalApi.setReminders(token, enabled), enabled ? 'Rappels activés.' : 'Rappels désactivés.')}
            onRecap={(subscribed) => void save(() => portalApi.setRecap(token, subscribed), subscribed ? 'Récapitulatif activé.' : 'Récapitulatif désactivé.')}
          />
        </Fold>
        <Fold id="my-data" title="Vos données et votre accès" hint="Qui voit quoi, vos droits" open={dataOpen} onToggle={setDataOpen}>
          <DataSection token={token} data={data} busy={saving} loadNotice={dataOpen} onRevoke={() => void save(() => portalApi.revokeOtherLinks(token), 'Vos autres liens sont coupés.')} />
        </Fold>
      </div>

      <p className="pb-4 text-xs leading-5 text-slate-600">Vos collègues n’ont pas accès à cette page. Son adresse vous est personnelle : gardez-la en favori, ne la transférez pas.</p>
    </Shell>
  );
}
