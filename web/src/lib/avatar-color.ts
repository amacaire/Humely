// Every pair keeps white text above 4.5:1 (WCAG AA) — the 500/600 shades of amber, emerald, cyan, orange and teal did not, and the initials are 10-14 px.
// A small fixed palette, one deterministic pick per organization (by id, not name — stable even if
// the org gets renamed) — the same visual trick Slack/Notion/Linear use so a workspace keeps a
// recognizable "color identity" throughout the product, and two organizations in the same switcher
// are distinguishable at a glance rather than all sharing one identical gray square.
const PALETTE = [
  { bg: 'bg-violet-600', text: 'text-white' },
  { bg: 'bg-blue-600', text: 'text-white' },
  { bg: 'bg-emerald-700', text: 'text-white' },
  { bg: 'bg-amber-700', text: 'text-white' },
  { bg: 'bg-rose-600', text: 'text-white' },
  { bg: 'bg-cyan-700', text: 'text-white' },
  { bg: 'bg-fuchsia-700', text: 'text-white' },
  { bg: 'bg-orange-700', text: 'text-white' },
  { bg: 'bg-teal-700', text: 'text-white' },
  { bg: 'bg-indigo-600', text: 'text-white' },
] as const;

export function getOrgColor(seed: string): { bg: string; text: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}
