import Image from 'next/image';
import { getAsset, type AssetKey } from '../../../lib/marketing-assets';

/**
 * The four screens of the collaborator's journey, drawn at a fixed design width (SCENE_W px) and scaled by their
 * container: the desktop "camera" (HomeMotion) or the mobile Fit wrapper. Scene 1 is an illustrative inbox (Humely
 * has no inbox of its own: the e-mail arrives in the collaborator's usual one); its message is the real "PipeCRM"
 * template seen in the application captures. Scenes 2 to 4 are real captures of the application (demonstration
 * organisation, fictitious data) with annotations positioned in percentages of the capture itself.
 *
 * `data-j-*` attributes are animation hooks read by HomeMotion; without script every scene shows its final state.
 */

export const SCENE_W = 780;

function Bar({ title, tone = 'app' }: { title: string; tone?: 'app' | 'mail' }) {
  return (
    <div aria-hidden className={`flex h-8 items-center gap-2 border-b px-3.5 ${tone === 'mail' ? 'border-slate-200 bg-[#eef1f5]' : 'border-slate-200/80 bg-[#f6f5fb]'}`}>
      <span className="flex gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
      </span>
      <span className="ml-2 truncate font-mono text-[11px] tracking-wide text-slate-500">{title}</span>
    </div>
  );
}

const frame = 'overflow-hidden rounded-[14px] bg-white ring-1 ring-ink/10 shadow-[0_40px_80px_-40px_rgba(16,14,43,0.45)]';

/* ---------------- 01 · The simulated e-mail, in an ordinary inbox ---------------- */

const INBOX = [
  { from: 'PipeCRM — Notifications', subject: 'Opportunité mise à jour : « Renouvellement…', time: '10:38', active: true },
  { from: 'Marion, RH', subject: 'Planning des congés d’été', time: '09:52' },
  { from: 'Lucas Bernard', subject: 'Point client jeudi, ordre du jour', time: '09:15' },
  { from: 'Équipe IT', subject: 'Maintenance prévue vendredi soir', time: 'Hier' },
  { from: 'Sophie Leroy', subject: 'Re: devis signé', time: 'Hier' },
];

export function MailScene() {
  return (
    <div className={`${frame} w-[780px]`} role="img" aria-label="Illustration : la boîte de réception d’Alex. Un message de « PipeCRM — Notifications » annonce qu’une opportunité a été mise à jour et propose un bouton « Voir les modifications ».">
      <Bar title="Messagerie · Boîte de réception" tone="mail" />
      <div aria-hidden className="relative grid h-[458px] grid-cols-[132px_236px_1fr] text-[12px] text-slate-700">
        <div className="border-r border-slate-100 bg-[#fafbfc] px-3 py-4">
          <p className="rounded-md bg-white px-2.5 py-1.5 font-semibold text-ink shadow-sm ring-1 ring-slate-200">Boîte de réception <span className="float-right text-signal">3</span></p>
          {['Favoris', 'Envoyés', 'Brouillons', 'Archives'].map((f) => <p key={f} className="px-2.5 py-1.5 text-slate-500">{f}</p>)}
        </div>
        <div className="border-r border-slate-100">
          {INBOX.map((m) => (
            <div key={m.from} className={`border-b border-slate-100 px-3.5 py-3 ${m.active ? 'bg-[#f1efff]' : ''}`}>
              <p className="flex items-center justify-between gap-2">
                <span className={`truncate ${m.active ? 'font-semibold text-ink' : 'text-slate-600'}`}>{m.active && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-signal align-middle" />}{m.from}</span>
                <span className="shrink-0 text-[11px] text-slate-400">{m.time}</span>
              </p>
              <p className={`mt-1 truncate ${m.active ? 'text-slate-700' : 'text-slate-400'}`}>{m.subject}</p>
            </div>
          ))}
        </div>
        <div className="relative px-6 py-5">
          <p className="text-[15px] font-semibold leading-snug text-ink">Opportunité mise à jour : « Renouvellement contrat cadre » (+ 18 500 €)</p>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#a0522d] text-[13px] font-semibold text-white">P</span>
            <div className="min-w-0 leading-tight">
              <p className="font-semibold text-ink">PipeCRM — Notifications</p>
              <p data-j-domain className="relative mt-0.5 truncate text-[11px] text-slate-500">notifications@crm-alertes.humely-simulation.example</p>
            </div>
          </div>
          <div className="mt-4 rounded-lg border border-slate-200 px-5 py-4">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink"><span className="h-3 w-3 rounded-[3px] bg-[#4f46e5]" />PipeCRM</p>
            <p className="mt-3 text-[14px] font-semibold text-ink">Une opportunité a été mise à jour</p>
            <p className="mt-2 leading-[1.55] text-slate-600">Bonjour Alex, la direction commerciale a modifié une opportunité de votre portefeuille. Le montant a été révisé. Merci de vérifier les modifications avant la clôture de ce soir.</p>
            <span data-j-button className="mt-4 inline-flex rounded-md bg-[#4f46e5] px-4 py-2 text-[12px] font-semibold text-white">Voir les modifications</span>
          </div>
          {/* The link a careful reader would check before clicking: shown like a browser status bar. */}
          <p data-j-status className="absolute bottom-0 left-0 max-w-full truncate rounded-tr-md border-r border-t border-slate-200 bg-[#f8fafc] px-2.5 py-1 font-mono text-[10px] text-slate-500">https://crm-alertes.humely-simulation.example/opportunite/4821</p>
        </div>
        {/* The cursor: rests on the button in the final state. */}
        <svg data-j-cursor className="absolute left-[488px] top-[296px] h-6 w-6 drop-shadow" viewBox="0 0 24 24">
          <path d="M4 2 L4 19 L8.5 15 L11.5 21.5 L14 20.4 L11 14 L17 14 Z" fill="#100e2b" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}

/* ---------------- 02 · The reaction, observed ---------------- */

const EVENTS = [
  { t: '09:12', label: 'Message reçu', tone: 'bg-slate-300' },
  { t: '10:41', label: 'Message ouvert', tone: 'bg-slate-400' },
  { t: '10:42', label: 'Lien cliqué', tone: 'bg-rose-500', strong: true },
  { t: '—', label: 'Identifiants non saisis', tone: 'bg-emerald-500' },
  { t: '—', label: 'Message non signalé', tone: 'bg-amber-500' },
];

function Capture({ asset, sizes, children }: { asset: AssetKey; sizes: string; children?: React.ReactNode }) {
  const a = getAsset(asset);
  if (!a) return null;
  return (
    <div className="relative">
      <Image src={a.src} width={a.width} height={a.height} alt={a.alt} sizes={sizes} className="block h-auto w-full" />
      {children}
    </div>
  );
}

/** An outline drawn over a zone of a capture, in percentages of the capture. */
function Zone({ hook, x, y, w, h, tone = 'signal' }: { hook: string; x: number; y: number; w: number; h: number; tone?: 'signal' | 'rose' | 'amber' }) {
  const ring = { signal: 'ring-signal shadow-[0_0_0_6px_rgba(124,58,237,0.14)]', rose: 'ring-rose-500 shadow-[0_0_0_6px_rgba(225,29,72,0.14)]', amber: 'ring-amber-500 shadow-[0_0_0_6px_rgba(245,158,11,0.18)]' }[tone];
  return <span aria-hidden {...{ [hook]: '' }} className={`pointer-events-none absolute rounded-xl ring-2 ${ring}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} />;
}

/** A short annotation that sits on a capture. */
function Note({ hook, x, y, children, align = 'left' }: { hook: string; x: number; y: number; children: React.ReactNode; align?: 'left' | 'right' }) {
  return (
    <span aria-hidden {...{ [hook]: '' }} className={`absolute w-[236px] rounded-lg bg-ink px-3 py-2 text-[12px] font-medium leading-snug text-white shadow-[0_18px_40px_-16px_rgba(16,14,43,0.7)] ${align === 'right' ? '-translate-x-full' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
      {children}
    </span>
  );
}

export function ObserveScene() {
  return (
    <div className="relative w-[780px] pt-[150px]">
      <div className={frame}>
        <Bar title="Humely · Résultats de simulation" />
        <Capture asset="simulation-report" sizes="780px">
          <Zone hook="data-j-zone2" x={1.4} y={57.5} w={31.6} h={43} tone="rose" />
        </Capture>
      </div>
      {/* What was recorded for this one message: lays over the report it feeds. */}
      <div data-j-log className="absolute left-0 top-0 w-[330px] rounded-[14px] bg-white p-5 ring-1 ring-ink/10 shadow-[0_30px_60px_-24px_rgba(16,14,43,0.5)]">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Ce qui a été observé</p>
        <p className="mt-1 text-[14px] font-semibold text-ink">Alex · « Opportunité mise à jour »</p>
        <ol className="mt-3 space-y-2 text-[12.5px]">
          {EVENTS.map((e) => (
            <li key={e.label} data-j-event className="grid grid-cols-[42px_10px_1fr] items-center gap-2">
              <span className="font-mono text-[11px] text-slate-400">{e.t}</span>
              <span className={`h-2 w-2 rounded-full ${e.tone}`} />
              <span className={e.strong ? 'font-semibold text-ink' : 'text-slate-600'}>{e.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ---------------- 03 · Learning on the very message received ---------------- */

export function LearnScene() {
  return (
    <div className="relative w-[640px]">
      <div className={frame}>
        <Bar title="Humely · Après le clic, l’enquête guidée" />
        <Capture asset="hero-indices" sizes="640px">
          <Zone hook="data-j-zone3" x={58.6} y={46.2} w={35.6} h={8} />
          <Zone hook="data-j-zone3b" x={0.4} y={26.4} w={46.4} h={8.2} />
        </Capture>
      </div>
      <Note hook="data-j-note3" x={57} y={64}>Le domaine de l’expéditeur, expliqué sur le message qu’Alex vient de recevoir.</Note>
    </div>
  );
}

/* ---------------- 04 · Progress, seen by the company ---------------- */

export function TrackScene() {
  return (
    <div className="relative w-[820px]">
      <div className={frame}>
        <Bar title="Humely · Risque humain" />
        <Capture asset="risk-overview" sizes="820px">
          <Zone hook="data-j-zone4" x={73.4} y={30.6} w={25} h={9.6} tone="amber" />
          <Zone hook="data-j-zone4b" x={2} y={52.5} w={96} h={45} />
        </Capture>
      </div>
      <Note hook="data-j-note4" x={71} y={43} align="right">Le comportement à renforcer en priorité, pour toute l’équipe.</Note>
      <Note hook="data-j-note4b" x={6} y={58}>La maturité de l’organisation, mesure après mesure.</Note>
    </div>
  );
}
