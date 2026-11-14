import { describe, expect, it } from 'vitest';
import type { KeyPointItem, SlideItem, SummaryItem } from './course-content';
import { convertTextStyle, htmlToLines, isTextItem, slideHasFormatting, styleOf, type TextItem } from './text-style';

const slide = (content: string, extra: Partial<SlideItem> = {}): SlideItem => ({ id: 's', type: 'SLIDE', title: 'Mon titre', content, ...extra });
const point = (body: string, tone?: 'warning'): KeyPointItem => ({ id: 'k', type: 'KEY_POINT', title: 'Idée', body, ...(tone ? { tone } : {}) });
const recap = (points: string[]): SummaryItem => ({ id: 'r', type: 'SUMMARY', title: 'Bilan', points });

describe('styleOf', () => {
  it('names the style of each underlying type, a warning key point being its own style', () => {
    expect(styleOf(slide('<p>x</p>'))).toBe('normal');
    expect(styleOf(point('x'))).toBe('retain');
    expect(styleOf(point('x', 'warning'))).toBe('attention');
    expect(styleOf({ id: 't', type: 'SECURITY_TIP', title: 'T', body: 'x' })).toBe('tip');
    expect(styleOf(recap(['a']))).toBe('recap');
  });

  it('knows which contents are texts', () => {
    expect(isTextItem(slide(''))).toBe(true);
    expect(isTextItem({ id: 'c', type: 'CHECKLIST', title: 'C', items: [] })).toBe(false);
    expect(isTextItem({ id: 'q', type: 'ENGAGEMENT', title: 'E', statement: 'x', checkboxLabel: '' } as never)).toBe(false);
  });
});

describe('htmlToLines', () => {
  it('gives one line per paragraph, list item and heading, without tags, with entities decoded', () => {
    expect(htmlToLines('<h2>Titre</h2><p>Un <b>texte</b> &amp; plus</p><ul><li>un</li><li>deux</li></ul><p>a<br>b</p>')).toEqual(['Titre', 'Un texte & plus', 'un', 'deux', 'a', 'b']);
  });
  it('ignores empty paragraphs', () => expect(htmlToLines('<p></p><p>  </p><p>x</p>')).toEqual(['x']));
});

describe('slideHasFormatting', () => {
  it('is true for what would be lost, false for plain paragraphs', () => {
    expect(slideHasFormatting('<p>simple</p><p>deux</p>')).toBe(false);
    for (const html of ['<p><b>gras</b></p>', '<ul><li>a</li></ul>', '<p><a href="https://x.fr">lien</a></p>', '<img src="x">', '<h2>t</h2>', '<blockquote data-callout="tip">x</blockquote>']) expect(slideHasFormatting(html)).toBe(true);
  });
});

describe('convertTextStyle', () => {
  it('does nothing when the style is already the current one', () => {
    const item = slide('<p>x</p>');
    expect(convertTextStyle(item, 'normal')).toEqual({ item, lossy: false });
  });

  it('keeps id and title, and turns the lines of a slide into the body of a key point', () => {
    const { item, lossy } = convertTextStyle(slide('<p>Première ligne.</p><p>Deuxième ligne.</p>'), 'retain');
    expect(item).toEqual({ id: 's', type: 'KEY_POINT', title: 'Mon titre', body: 'Première ligne.\nDeuxième ligne.' });
    expect(lossy).toBe(false);
  });

  it('flags the loss when a formatted slide becomes plain text', () => {
    expect(convertTextStyle(slide('<p><b>Important</b></p><ul><li>a</li></ul>'), 'tip').lossy).toBe(true);
  });

  it('switches between the key point styles without any loss, in both directions', () => {
    const attention = convertTextStyle(point('Ne cliquez pas.'), 'attention');
    expect(attention.item).toEqual({ id: 'k', type: 'KEY_POINT', title: 'Idée', body: 'Ne cliquez pas.', tone: 'warning' });
    expect(convertTextStyle(attention.item, 'retain').item).toEqual(point('Ne cliquez pas.'));
    expect(convertTextStyle(point('x'), 'tip').item).toMatchObject({ type: 'SECURITY_TIP', body: 'x' });
    expect(attention.lossy).toBe(false);
  });

  it('turns a body into the points of a recap, one per line, and back', () => {
    const toRecap = convertTextStyle(point('Un\nDeux\n\nTrois'), 'recap');
    expect(toRecap.item).toEqual({ id: 'k', type: 'SUMMARY', title: 'Idée', points: ['Un', 'Deux', 'Trois'] });
    expect(convertTextStyle(toRecap.item, 'retain').item).toMatchObject({ type: 'KEY_POINT', body: 'Un\nDeux\nTrois' });
  });

  it('turns a recap into a list on a slide, escaping what the author typed', () => {
    const { item } = convertTextStyle(recap(['a < b', 'c & d']), 'normal');
    expect(item).toEqual({ id: 'r', type: 'SLIDE', title: 'Bilan', content: '<ol><li>a &lt; b</li><li>c &amp; d</li></ol>' });
  });

  it('does not keep the reading time of a slide on a style that has none', () => {
    const { item } = convertTextStyle(slide('<p>x</p>', { minReadSeconds: 30 }), 'retain');
    expect('minReadSeconds' in item).toBe(false);
  });

  it('flags a recap that has to cut lines or points', () => {
    const many = point(Array.from({ length: 15 }, (_, i) => `ligne ${i}`).join('\n'));
    const { item, lossy } = convertTextStyle(many, 'recap');
    expect(item.type === 'SUMMARY' && item.points).toHaveLength(12);
    expect(lossy).toBe(true);
    expect(convertTextStyle(point('x'.repeat(2000)), 'recap').lossy).toBe(true);
  });

  it('keeps the text, the title and the id through a trip across every style (a recap becomes a numbered list on a slide)', () => {
    let current: TextItem = slide('<p>Vérifiez toujours l’expéditeur.</p>');
    for (const style of ['retain', 'tip', 'attention', 'recap', 'normal'] as const) current = convertTextStyle(current, style).item;
    expect(current).toMatchObject({ id: 's', type: 'SLIDE', title: 'Mon titre' });
    expect(current.type === 'SLIDE' && htmlToLines(current.content)).toEqual(['Vérifiez toujours l’expéditeur.']);
    expect(current.type === 'SLIDE' && current.content).toBe('<ol><li>Vérifiez toujours l’expéditeur.</li></ol>');
  });
});
