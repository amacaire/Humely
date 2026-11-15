"use client";

import { type KeyboardEvent, type ReactNode } from 'react';

type Item = { id: string; node: (selected: boolean) => ReactNode; className: (selected: boolean) => string };

/** Where a tab panel is: callers render `<div role="tabpanel" {...panelProps(base, value)}>` under the list. */
export const panelProps = (base: string, value: string) => ({ id: `${base}-panel`, 'aria-labelledby': `${base}-tab-${value}` });

/**
 * A WAI-ARIA tab list: one tab in the tab order (the selected one), arrow keys / Home / End move and select, so the whole choice
 * is reachable from the keyboard with a single Tab stop. Look and content of each tab are the caller's.
 */
export function TabList({ base, label, items, value, onChange, className }: { base: string; label: string; items: Item[]; value: string; onChange: (id: string) => void; className?: string }) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const index = items.findIndex((item) => item.id === value);
    let next = -1;
    if (event.key in keys) next = (index + keys[event.key] + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next < 0) return;
    event.preventDefault();
    onChange(items[next].id);
    document.getElementById(`${base}-tab-${items[next].id}`)?.focus();
  };

  return (
    <div role="tablist" aria-label={label} onKeyDown={move} className={className}>
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            id={`${base}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${base}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={`outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent) ${item.className(selected)}`}
          >
            {item.node(selected)}
          </button>
        );
      })}
    </div>
  );
}
