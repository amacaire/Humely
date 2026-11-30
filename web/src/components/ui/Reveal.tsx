"use client";

/**
 * A region that opens and closes in height (a CSS grid track going from 0fr to 1fr: no measuring, no JavaScript animation). Closed, it is `inert`:
 * nothing in it can be focused or read out. The motion is dropped for people who ask for less of it.
 */
export function Reveal({ open, id, children }: { open: boolean; id?: string; children: React.ReactNode }) {
  return (
    <div id={id} className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
      <div className="min-h-0 overflow-hidden" inert={!open}>{children}</div>
    </div>
  );
}
