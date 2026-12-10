import { describe, expect, it } from 'vitest';
import { NAV_GROUPS, visibleGroups, type ProductModule } from '../components/nav/nav-groups';
import { buildTourSteps, chaptersOf, estimateMinutes, MENU_ORDER, MENU_ORDER_SIDES, placeCard, placeInCorner, placeSheet, resolveStartIndex, scrollDeltaFor, Spring } from './product-tour';

const all = () => true;
const none = () => false;
const build = (can: (p: string) => boolean, locked: ReadonlySet<ProductModule> = new Set()) => buildTourSteps({ can, locked });
const ids = (can: (p: string) => boolean, locked: ReadonlySet<ProductModule> = new Set()) => build(can, locked).map((s) => s.id);

describe('the order of the tour is the order of the menu', () => {
  it('walks a member who can open everything from the first entry of the menu to the last, then the floating tools', () => {
    expect(ids(all)).toEqual(['welcome', 'dashboard', 'simulator', 'simulator-action', 'academy', 'risk', 'sentinel', 'people', 'people-action', 'insights', 'league', 'footer', 'quickstart', 'assistant']);
  });

  it('follows the menu model, not a list of its own: the products first, then what cuts across them', () => {
    const modules = build(all).filter((s) => s.kind === 'module' && NAV_GROUPS.some((g) => g.id === s.chapter)).map((s) => s.chapter);
    expect(modules).toEqual(MENU_ORDER);
    expect(MENU_ORDER).toEqual(['simulator', 'academy', 'risk', 'sentinel', 'people', 'insights', 'league']);
  });

  it('lists the pages of a module in the menu\'s own order, under the menu\'s own names', () => {
    for (const { group, leaves } of visibleGroups(all)) {
      const step = build(all).find((s) => s.id === group.id)!;
      const labels = leaves.map((l) => l.label);
      const rows = step.rows.map((r) => r.label);
      for (const row of rows) expect(labels, `${group.id}: « ${row} » is not a page of the menu`).toContain(row);
      expect(rows, group.id).toEqual(labels.filter((label) => rows.includes(label)));
      // A group that folds to a single link has nothing to list; any other group names at least its main pages.
      if (leaves.length > 1) expect(rows.length, group.id).toBeGreaterThanOrEqual(2);
      else expect(rows, group.id).toEqual([]);
    }
  });

  it('keeps the two gestures of the modules right after their module, in the same chapter', () => {
    const steps = build(all);
    for (const [module, action] of [['simulator', 'simulator-action'], ['people', 'people-action']] as const) {
      const at = steps.findIndex((s) => s.id === module);
      expect(steps[at + 1].id).toBe(action);
      expect(steps[at + 1].chapter).toBe(steps[at].chapter);
      expect(steps[at + 1].kind).toBe('action');
    }
  });

  it('puts the menu\'s pinned footer after the last module, and the floating tools after it', () => {
    const order = ids(all);
    expect(order.indexOf('footer')).toBeGreaterThan(order.indexOf('league'));
    expect(order.indexOf('quickstart')).toBeGreaterThan(order.indexOf('footer'));
  });
});

describe('what a member is shown', () => {
  it('never presents what the member cannot open', () => {
    const noRisk = (p: string) => !p.startsWith('risk.') && !p.startsWith('sentinel.') && p !== 'analytics.view' && p !== 'gamification.view' && p !== 'organization.settings.manage' && p !== 'campaigns.create' && p !== 'employees.create';
    const steps = ids(noRisk);
    for (const gone of ['risk', 'sentinel', 'dashboard', 'league', 'quickstart', 'simulator-action', 'people-action']) expect(steps).not.toContain(gone);
    expect(steps).toContain('simulator');
  });

  it('skips a product the organization has not bought instead of presenting something locked', () => {
    const steps = ids(all, new Set(['SENTINEL', 'RISK', 'TRAINING'] as const));
    for (const gone of ['sentinel', 'risk', 'academy']) expect(steps).not.toContain(gone);
    expect(steps).toContain('simulator');
    expect(steps).toContain('people');
  });

  it('keeps a welcome and the assistant for a member with nothing, and presents no area they cannot see', () => {
    const steps = ids(none);
    expect(steps[0]).toBe('welcome');
    for (const gone of ['people', 'simulator', 'quickstart']) expect(steps).not.toContain(gone);
    // The help needs no permission: the pinned footer is never empty.
    expect(build(none).find((s) => s.id === 'footer')!.rows.map((r) => r.label)).toEqual(['Aide']);
  });

  it('gives the footer step only the entries the member sees', () => {
    const onlyHelp = build((p) => p === 'analytics.view').find((s) => s.id === 'footer')!;
    expect(onlyHelp.rows.map((r) => r.label)).toEqual(['Aide']);
    expect(build(all).find((s) => s.id === 'footer')!.rows.map((r) => r.label)).toEqual(['Configuration', 'Aide']);
  });

  it('lights a group as a whole, and falls back to the plain link when the group has folded into one', () => {
    const steps = build(all);
    expect(steps.find((s) => s.id === 'simulator')!.targets).toEqual(['group:simulator', 'nav-simulator']);
    // « Rapports » and the league are single links in the menu: that link is what there is to light.
    expect(steps.find((s) => s.id === 'insights')!.targets).toEqual(['nav-insights']);
    // Without « Groupes », the Employés area is a plain link named after the area.
    const peopleOnly = build((p) => p === 'employees.view').find((s) => s.id === 'people')!;
    expect(peopleOnly.targets).toEqual(['nav-people']);
    expect(peopleOnly.rows).toEqual([]);
  });

  it('opens every module on a page of the menu, and says which region each step lives in', () => {
    for (const s of build(all)) {
      if (s.kind === 'module' && NAV_GROUPS.some((g) => g.id === s.chapter)) {
        expect(s.region, s.id).toBe('menu');
        expect(s.route, s.id).toBeTruthy();
        expect(s.focusGroup, s.id).toBe(s.chapter);
      }
      if (s.kind === 'action') { expect(s.region, s.id).toBe('page'); expect(s.targets.length, s.id).toBe(1); }
    }
  });
});

describe('the words of the tour', () => {
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  it('keeps each text short enough to be read at a glance', () => {
    for (const s of build(all)) {
      expect(words(s.title), s.id).toBeLessThanOrEqual(8);
      expect(words(s.body), s.id).toBeLessThanOrEqual(36);
      expect(s.rows.length, s.id).toBeLessThanOrEqual(5);
      for (const r of s.rows) expect(words(r.text), `${s.id}: ${r.text}`).toBeLessThanOrEqual(12);
    }
  });
  it('gives every step a title that is not just the name of its module (the module is already said above it)', () => {
    for (const s of build(all)) if (s.kind !== 'welcome') expect(s.title.toLowerCase(), s.id).not.toBe(s.chapterLabel.toLowerCase());
  });
  it('has an id the server accepts on every step, each one different', () => {
    const steps = build(all);
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    for (const s of steps) expect(s.id).toMatch(/^[a-z0-9-]{1,40}$/);
  });
  it('says how long it takes', () => {
    expect(estimateMinutes(13)).toBe(3);
    expect(estimateMinutes(2)).toBe(2);
  });
});

describe('progress', () => {
  const steps = build(all);
  it('makes one chapter of each module (its two steps together), and none of the welcome', () => {
    const at = steps.findIndex((s) => s.id === 'simulator-action');
    const chapters = chaptersOf(steps, at);
    expect(chapters.map((c) => c.id)).toEqual(['dashboard', 'simulator', 'academy', 'risk', 'sentinel', 'people', 'insights', 'league', 'footer', 'handy']);
    expect(chapters.find((c) => c.id === 'simulator')).toMatchObject({ count: 2, reached: 2, first: steps.findIndex((s) => s.id === 'simulator') });
    expect(chapters.find((c) => c.id === 'academy')?.reached).toBe(0);
    expect(chapters.find((c) => c.id === 'dashboard')?.reached).toBe(1);
  });
  it('counts a chapter as reached step by step', () => {
    const chapters = chaptersOf(steps, steps.findIndex((s) => s.id === 'simulator'));
    expect(chapters.find((c) => c.id === 'simulator')).toMatchObject({ count: 2, reached: 1 });
  });
});

describe('resolveStartIndex', () => {
  const steps = build(all);
  it('resumes on the step it stopped on', () => expect(resolveStartIndex(steps, 'academy')).toBe(steps.findIndex((s) => s.id === 'academy')));
  it('starts over when that step no longer exists for this member (or was named by an earlier version of the tour), or there is none', () => {
    expect(resolveStartIndex(steps, 'dash-score')).toBe(0);
    expect(resolveStartIndex(steps, 'gone')).toBe(0);
    expect(resolveStartIndex(steps, null)).toBe(0);
  });
});

describe('placeCard', () => {
  const viewport = { width: 1280, height: 800 };
  const card = { width: 384, height: 420 };

  it('puts the card to the right of a menu entry, level with it', () => {
    const p = placeCard({ top: 300, left: 12, width: 232, height: 40 }, card, viewport, { order: MENU_ORDER_SIDES })!;
    expect(p.side).toBe('right');
    expect(p.x).toBe(12 + 232 + 16);
    expect(p.y).toBe(320 - 210);
  });

  it('puts the card under an element of the page when it fits, centred on it', () => {
    const p = placeCard({ top: 90, left: 400, width: 200, height: 40 }, card, viewport, { order: ['bottom', 'top', 'right', 'left'] })!;
    expect(p).toMatchObject({ side: 'bottom', y: 90 + 40 + 16 });
    expect(p.x).toBe(500 - 192);
  });

  it('keeps the card on screen when the element sits at the very top or bottom', () => {
    const top = placeCard({ top: 0, left: 12, width: 232, height: 40 }, card, viewport, { order: MENU_ORDER_SIDES })!;
    expect(top.y).toBe(16);
    const bottom = placeCard({ top: 770, left: 12, width: 232, height: 20 }, card, viewport, { order: MENU_ORDER_SIDES })!;
    expect(bottom.y + card.height).toBeLessThanOrEqual(viewport.height - 16);
  });

  it('keeps the card inside the window sideways, however far right the element is', () => {
    const p = placeCard({ top: 90, left: 1180, width: 80, height: 40 }, card, viewport, { order: ['bottom'] })!;
    expect(p.x + card.width).toBeLessThanOrEqual(viewport.width - 16);
  });

  it('falls back to another side when the preferred one does not fit', () => {
    const p = placeCard({ top: 700, left: 400, width: 200, height: 60 }, card, viewport)!;
    expect(p.side).toBe('top');
  });

  it('stays on the side it had while that side still fits, so that it does not flip as the element moves', () => {
    const target = { top: 380, left: 400, width: 200, height: 40 };
    expect(placeCard(target, { width: 300, height: 200 }, viewport, { order: ['bottom', 'top'] })!.side).toBe('bottom');
    expect(placeCard(target, { width: 300, height: 200 }, viewport, { order: ['bottom', 'top'], prefer: 'top' })!.side).toBe('top');
  });

  it('gives up (null) for an element as big as the window, so the caller can move the card to a corner', () => {
    expect(placeCard({ top: 20, left: 20, width: 1240, height: 760 }, card, viewport)).toBeNull();
    expect(placeCard({ top: 300, left: 12, width: 232, height: 40 }, { width: 384, height: 900 }, viewport, { order: ['right', 'left'] })).toBeNull();
  });
});

describe('placeInCorner / placeSheet', () => {
  const viewport = { width: 1280, height: 800 };
  const card = { width: 384, height: 420 };
  it('puts the card in the corner farthest from the element', () => {
    expect(placeInCorner({ top: 20, left: 20, width: 900, height: 300 }, card, viewport)).toEqual({ x: 1280 - 384 - 24, y: 800 - 420 - 24 });
    expect(placeInCorner({ top: 500, left: 800, width: 400, height: 250 }, card, viewport)).toEqual({ x: 24, y: 24 });
  });
  it('puts a phone\'s panel at the bottom, and at the top when the element is in the lower half', () => {
    const phone = { width: 390, height: 844 };
    const panel = { width: 366, height: 260 };
    expect(placeSheet({ top: 120, left: 8, width: 300, height: 200 }, panel, phone)).toEqual({ at: 'bottom', x: 12, y: 844 - 260 - 12 });
    expect(placeSheet({ top: 600, left: 8, width: 300, height: 100 }, panel, phone)).toEqual({ at: 'top', x: 12, y: 12 });
  });
  it('keeps a panel off the element: it goes where the element is not, even when the element is in the upper half', () => {
    const phone = { width: 390, height: 844 };
    const panel = { width: 366, height: 266 };
    // An element from y 229 to 579 leaves 265 px below and 229 above: neither fits, the larger room wins.
    expect(placeSheet({ top: 229, left: 6, width: 278, height: 350 }, panel, phone).at).toBe('bottom');
    // From y 100 to 450 the bottom is clear.
    expect(placeSheet({ top: 100, left: 6, width: 278, height: 350 }, panel, phone).at).toBe('bottom');
    // From y 400 to 700 only the top is clear.
    expect(placeSheet({ top: 400, left: 6, width: 278, height: 300 }, panel, phone).at).toBe('top');
  });
});

describe('scrollDeltaFor', () => {
  const viewport = { width: 1280, height: 800 };
  const card = { width: 384, height: 300 };
  it('does not scroll when the element and its card are comfortably on screen', () => {
    expect(scrollDeltaFor({ top: 120, left: 300, width: 400, height: 80 }, card, viewport)).toBe(0);
  });
  it('brings an element from further down up, so that it and its card are centred together', () => {
    const delta = scrollDeltaFor({ top: 900, left: 300, width: 400, height: 80 }, card, viewport);
    const stack = 80 + 16 + 300;
    expect(900 - delta).toBe(Math.round((800 - stack) / 2));
  });
  it('puts an element taller than the window at the top', () => {
    expect(900 - scrollDeltaFor({ top: 900, left: 20, width: 1240, height: 900 }, card, viewport)).toBe(88);
  });
  it('brings an element hidden under the sticky top bar back down', () => {
    expect(scrollDeltaFor({ top: 10, left: 300, width: 400, height: 80 }, card, viewport)).toBeLessThan(0);
  });
});

describe('Spring', () => {
  it('reaches its target smoothly, without ever overshooting it', () => {
    const spring = new Spring(0, 15);
    let max = 0;
    let frames = 0;
    while (spring.step(100, 1 / 60) && frames < 600) { max = Math.max(max, spring.value); frames += 1; }
    expect(spring.value).toBe(100);
    expect(max).toBeLessThanOrEqual(100);
    // About a third of a second: the glide is quick, never a drag.
    expect(frames / 60).toBeGreaterThan(0.25);
    expect(frames / 60).toBeLessThan(0.8);
  });
  it('starts gently (no jump on the first frame) and covers most of the way by the middle', () => {
    const spring = new Spring(0, 15);
    spring.step(100, 1 / 60);
    expect(spring.value).toBeLessThan(5);
    for (let i = 0; i < 14; i += 1) spring.step(100, 1 / 60);
    expect(spring.value).toBeGreaterThan(50);
  });
  it('gives the same result whatever the frame rate', () => {
    const a = new Spring(0, 15);
    const b = new Spring(0, 15);
    for (let i = 0; i < 15; i += 1) a.step(100, 1 / 60);
    for (let i = 0; i < 30; i += 1) b.step(100, 1 / 120);
    expect(Math.abs(a.value - b.value)).toBeLessThan(0.01);
  });
  it('follows a target that moves while it travels, and can be snapped', () => {
    const spring = new Spring(0, 15);
    for (let i = 0; i < 10; i += 1) spring.step(100, 1 / 60);
    for (let i = 0; i < 400; i += 1) spring.step(40, 1 / 60);
    expect(spring.value).toBe(40);
    spring.snap(7);
    expect(spring.value).toBe(7);
    expect(spring.velocity).toBe(0);
  });
});
