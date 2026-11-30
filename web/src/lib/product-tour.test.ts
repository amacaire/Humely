import { describe, expect, it } from 'vitest';
import { ACCENTS, buildTourSteps, chaptersOf, computeDock, computePlacement, nextChapterStart, resolveStartIndex } from './product-tour';

const all = () => true;
const none = () => false;
const ids = (can: (p: string) => boolean, locked: ReadonlySet<'SIMULATOR' | 'TRAINING' | 'RISK' | 'SENTINEL'> = new Set()) => buildTourSteps({ can, locked }).map((s) => s.id);

describe('buildTourSteps', () => {
  it('walks a member who can open everything through the product, in the order of the product', () => {
    expect(ids(all)).toEqual(['welcome', 'dash-score', 'dash-todo', 'quickstart', 'people', 'campaigns', 'library', 'automation', 'signalements', 'courses', 'programs', 'risk', 'sentinel', 'reports', 'league', 'assistant', 'settings']);
  });

  it('never presents what the member cannot open', () => {
    const noRisk = (p: string) => !p.startsWith('risk.') && !p.startsWith('sentinel.') && p !== 'analytics.view' && p !== 'gamification.view' && p !== 'organization.settings.manage';
    const steps = ids(noRisk);
    for (const gone of ['risk', 'sentinel', 'dash-score', 'dash-todo', 'league', 'quickstart']) expect(steps).not.toContain(gone);
  });

  it('skips a product the organization has not bought instead of presenting something locked', () => {
    const steps = ids(all, new Set(['SENTINEL', 'RISK', 'TRAINING'] as const));
    for (const gone of ['sentinel', 'risk', 'courses', 'programs']) expect(steps).not.toContain(gone);
    expect(steps).toContain('campaigns');
  });

  it('keeps a welcome and the help for a member with nothing, and presents no area they cannot see', () => {
    const steps = ids(none);
    expect(steps[0]).toBe('welcome');
    expect(steps).not.toContain('people');
    expect(steps[steps.length - 1]).toBe('help');
    expect(steps).not.toContain('settings');
  });

  it('gives every step an id the server accepts, and chapters that are contiguous', () => {
    const steps = buildTourSteps({ can: all });
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    for (const s of steps) expect(s.id).toMatch(/^[a-z0-9-]{1,40}$/);
    const order = steps.map((s) => s.chapter).filter((c, i, a) => a.indexOf(c) === i);
    expect(order).toEqual(['start', 'people', 'simulate', 'train', 'measure', 'manage']);
    expect(steps.map((s) => s.chapter).join()).toBe([...steps].sort((a, b) => order.indexOf(a.chapter) - order.indexOf(b.chapter)).map((s) => s.chapter).join());
  });

  it('answers the three questions on every step: what it is for, what you can do, why it is worth it', () => {
    for (const s of buildTourSteps({ can: all }).filter((x) => x.id !== 'welcome')) {
      expect(s.purpose.length, s.id).toBeGreaterThan(40);
      expect(s.points.length, s.id).toBeGreaterThanOrEqual(2);
      expect(s.points.length, s.id).toBeLessThanOrEqual(3);
      expect(s.benefit.length, s.id).toBeGreaterThan(30);
      expect(s.targets.length, s.id).toBeGreaterThan(0);
    }
  });

  it('keeps each text readable at a glance', () => {
    const words = (t: string) => t.split(/\s+/).length;
    for (const s of buildTourSteps({ can: all })) {
      expect(words(s.title), s.id).toBeLessThanOrEqual(6);
      expect(words(s.purpose), s.id).toBeLessThanOrEqual(34);
      expect(words(s.benefit), s.id).toBeLessThanOrEqual(36);
      for (const p of s.points) expect(words(p), `${s.id}: ${p}`).toBeLessThanOrEqual(26);
    }
  });

  it('only opens pages that are in the menu, and holds their group open so the entry can be lit', () => {
    for (const s of buildTourSteps({ can: all })) if (s.targets.some((t) => t.startsWith('leaf:'))) expect(s.focusGroup ?? 'league', s.id).toBeTruthy();
  });

  it('lights the menu entry of a step, never the header of its group, when the group shows several entries', () => {
    const steps = buildTourSteps({ can: all });
    const library = steps.find((s) => s.id === 'library')!;
    expect(library.targets).toEqual(['leaf:/campaigns/library']);
    // « Rapports » is a single entry now (its periodic reports are a section of the page): its header IS the link, so it may stand in.
    for (const s of steps.filter((x) => x.focusGroup && x.focusGroup !== 'insights')) expect(s.targets.includes(`nav-${s.focusGroup}`), s.id).toBe(false);
  });

  it('falls back to the group link when the group has collapsed to a single entry', () => {
    // Without "Groupes", the Employés area has one page: the menu then shows a plain link named after the area, and that is what to light.
    const peopleOnly = (p: string) => p === 'employees.view';
    expect(buildTourSteps({ can: peopleOnly }).find((s) => s.id === 'people')?.targets).toContain('nav-people');
    expect(buildTourSteps({ can: all }).find((s) => s.id === 'people')?.targets).not.toContain('nav-people');
  });

  it('uses a defined colour for every step', () => {
    for (const s of buildTourSteps({ can: all })) expect(ACCENTS[s.accent], s.id).toBeDefined();
  });
});

describe('chapters', () => {
  const steps = buildTourSteps({ can: all });
  it('counts the steps of each chapter and how far the tour has gone through it', () => {
    const at = steps.findIndex((s) => s.id === 'library');
    const chapters = chaptersOf(steps, at);
    expect(chapters.map((c) => c.id)).toEqual(['start', 'people', 'simulate', 'train', 'measure', 'manage']);
    expect(chapters.find((c) => c.id === 'simulate')).toMatchObject({ count: 4, reached: 2, first: steps.findIndex((s) => s.id === 'campaigns') });
    expect(chapters.find((c) => c.id === 'train')?.reached).toBe(0);
    expect(chapters.find((c) => c.id === 'start')?.reached).toBe(chapters.find((c) => c.id === 'start')?.count);
  });
  it('finds where the next chapter starts, and none after the last', () => {
    expect(steps[nextChapterStart(steps, steps.findIndex((s) => s.id === 'library'))!].id).toBe('courses');
    expect(nextChapterStart(steps, steps.length - 1)).toBeNull();
  });
});

describe('resolveStartIndex', () => {
  const steps = buildTourSteps({ can: all });
  it('resumes on the step it stopped on', () => expect(resolveStartIndex(steps, 'courses')).toBe(steps.findIndex((s) => s.id === 'courses')));
  it('starts over when that step no longer exists for this member, or there is none', () => {
    expect(resolveStartIndex(steps, 'gone')).toBe(0);
    expect(resolveStartIndex(steps, null)).toBe(0);
  });
});

describe('computePlacement', () => {
  const viewport = { width: 1280, height: 800 };
  const card = { width: 420, height: 440 };

  it('puts the card to the right of a menu entry, level with it', () => {
    const p = computePlacement({ top: 300, left: 12, width: 226, height: 40 }, card, viewport)!;
    expect(p.side).toBe('right');
    expect(p.left).toBe(12 + 226 + 18);
    expect(p.top).toBe(320 - 220);
  });

  it('keeps the card on screen when the element sits at the very top or bottom', () => {
    const top = computePlacement({ top: 0, left: 12, width: 226, height: 40 }, card, viewport)!;
    expect(top.top).toBe(12);
    const bottom = computePlacement({ top: 770, left: 12, width: 226, height: 20 }, card, viewport)!;
    expect(bottom.top + card.height).toBeLessThanOrEqual(viewport.height - 12);
    expect(bottom.pointer).toBeGreaterThanOrEqual(24);
    expect(bottom.pointer).toBeLessThanOrEqual(card.height - 24);
  });

  it('falls back to another side when the preferred one does not fit', () => {
    const p = computePlacement({ top: 100, left: 1100, width: 150, height: 40 }, { width: 420, height: 300 }, viewport)!;
    expect(p.side).toBe('bottom');
    expect(p.left + 420).toBeLessThanOrEqual(viewport.width - 12);
  });

  it('gives up (null) for a wide element or a card taller than the screen, so the caller can dock it', () => {
    expect(computePlacement({ top: 100, left: 20, width: 1240, height: 560 }, card, viewport)).toBeNull();
    expect(computePlacement({ top: 300, left: 12, width: 226, height: 40 }, { width: 420, height: 900 }, viewport, { order: ['right', 'left'] })).toBeNull();
  });
});

describe('computeDock', () => {
  const viewport = { width: 1280, height: 900 };
  it('puts the wide card just below the element when it fits', () => {
    expect(computeDock({ top: 90, left: 270, width: 1140, height: 226 }, 340, viewport)).toEqual({ top: 90 + 226 + 16, clear: true });
  });
  it('puts it above when there is no room below', () => {
    expect(computeDock({ top: 560, left: 270, width: 1140, height: 200 }, 340, viewport)).toEqual({ top: 560 - 16 - 340, clear: true });
  });
  it('docks it at the bottom of the screen when it fits on neither side, or when nothing is lit', () => {
    expect(computeDock({ top: 120, left: 270, width: 1140, height: 640 }, 420, viewport)).toEqual({ top: 900 - 420 - 16, clear: false });
    expect(computeDock(null, 300, viewport)).toEqual({ top: 900 - 300 - 16, clear: true });
  });
});
