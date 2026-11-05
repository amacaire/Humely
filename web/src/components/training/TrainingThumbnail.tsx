import { BookOpen, Database, Home, KeyRound, Mail, ShieldAlert, ShieldCheck, Smartphone, Users } from 'lucide-react';

type Theme = { icon: typeof BookOpen; gradient: string };

/** One quiet color family per theme of the (free-text) category — the same keyword-matching `CategoryIcon` already used, now also
 * choosing the banner's own color instead of every card defaulting to the same violet. Picked from Humely's existing palette
 * (the KPI cards, badges and charts elsewhere already use this exact set), not an arbitrary new one. */
function themeOf(category: string): Theme {
  const c = category.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (c.includes('phishing') || c.includes('fondament')) return { icon: ShieldAlert, gradient: 'from-rose-500 to-rose-700' };
  if (c.includes('mot') && c.includes('passe')) return { icon: KeyRound, gradient: 'from-amber-500 to-amber-700' };
  if (c.includes('mfa') || c.includes('authentification')) return { icon: Smartphone, gradient: 'from-blue-500 to-blue-700' };
  if (c.includes('ingenierie') || c.includes('sociale')) return { icon: Users, gradient: 'from-violet-500 to-violet-700' };
  if (c.includes('mail')) return { icon: Mail, gradient: 'from-indigo-500 to-indigo-700' };
  if (c.includes('teletravail') || c.includes('distance')) return { icon: Home, gradient: 'from-teal-500 to-teal-700' };
  if (c.includes('donnee')) return { icon: Database, gradient: 'from-slate-600 to-slate-800' };
  if (c.includes('generale') || c.includes('securite')) return { icon: ShieldCheck, gradient: 'from-emerald-500 to-emerald-700' };
  return { icon: BookOpen, gradient: 'from-violet-500 to-violet-700' };
}

/** A quiet, on-brand icon per theme of the (free-text) category — used when a course has no cover image. */
export function CategoryIcon({ category, size = 26 }: { category: string; size?: number }) {
  const Icon = themeOf(category).icon;
  return <Icon size={size} />;
}

/**
 * The course's cover. With an uploaded image: ALWAYS shown whole — contained (never cropped, whatever its proportions) on top of a
 * blurred, enlarged copy of itself that fills the rest of the frame, so a tall or wide image gets soft side/top bands of its own colors
 * instead of an awkward cut. Without a cover: a colored banner in the category's own theme (icon centered on a gradient, with a couple
 * of soft decorative blobs) rather than every single course looking the same — the one thing the plain icon-on-white version never gave
 * a library of dozens of cards: something to tell them apart from across the room.
 */
export function TrainingThumbnail({ url, category, className = '' }: { url: string | null; category: string; className?: string }) {
  const theme = themeOf(category);
  const Icon = theme.icon;
  return (
    <div aria-hidden className={`relative flex items-center justify-center overflow-hidden ${url ? 'bg-gradient-to-br from-violet-50 via-white to-indigo-50' : `bg-gradient-to-br ${theme.gradient}`} ${className}`}>
      {url ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- an arbitrary https cover chosen by the organization, not a known asset */}
          <img src={url} alt="" loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl" />
          {/* eslint-disable-next-line @next/next/no-img-element -- same image, in full */}
          <img src={url} alt="" loading="lazy" className="relative h-full w-full object-contain" />
        </>
      ) : (
        <>
          <span aria-hidden className="thumb-blob pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10 blur-xl" />
          <span aria-hidden className="thumb-blob pointer-events-none absolute -bottom-8 -left-6 h-28 w-28 rounded-full bg-white/10 blur-xl" />
          <span className="thumb-badge relative flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-inset ring-white/25 backdrop-blur-sm"><Icon size={26} /></span>
        </>
      )}
    </div>
  );
}
