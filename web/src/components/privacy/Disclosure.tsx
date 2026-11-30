'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Reveal } from '../ui/Reveal';
import { focusRing } from '../ui/button-styles';

/** A detail that opens in place: the short version is always read, the full one is one click away (and says whether it is open). */
export function Disclosure({ label, children, defaultOpen = false }: { label: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focusRing}`}>
        {label}<ChevronDown size={15} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      <Reveal open={open} id={id}><div className="pt-2">{children}</div></Reveal>
    </div>
  );
}
