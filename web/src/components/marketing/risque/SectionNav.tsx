'use client';

import { useEffect, useState } from 'react';

/**
 * In-page navigation of a long product page: sticks under the site header, lights the section being read
 * (aria-current), scrolls horizontally on a phone. Plain anchors, so it works without script too.
 */
export function SectionNav({ sections, bg = 'bg-[#fbf8f2]', border = 'border-amber-900/10', focus = 'focus-visible:ring-amber-600', ring = 'rgb(146 64 14 / 0.25)' }: {
  sections: { id: string; label: string }[];
  /** Page tone: background, border and focus ring classes, and the outline colour of the current item. */
  bg?: string; border?: string; focus?: string; ring?: string;
}) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(e.target.id); }),
      { rootMargin: '-40% 0px -55% 0px' },
    );
    sections.forEach((s) => { const el = document.getElementById(s.id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [sections]);

  return (
    <nav aria-label="Dans cette page" style={{ '--subnav-ring': ring } as React.CSSProperties} className={`sticky top-[60px] z-30 border-y ${border} ${bg}`}>
      <ul className="hm-subnav mx-auto flex max-w-[78rem] gap-1 overflow-x-auto px-5 py-2 sm:px-8">
        {sections.map((s) => (
          <li key={s.id} className="shrink-0">
            <a
              href={`#${s.id}`}
              aria-current={active === s.id ? 'true' : undefined}
              className={`inline-flex min-h-9 items-center rounded-full px-3.5 text-[13.5px] font-medium text-slate-600 outline-none transition-colors hover:text-ink focus-visible:ring-2 ${focus}`}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
