import { MAX_LIBRARY_ITEMS, cleanItems, courseImageRefs, resolveLink, rewriteCourseImages } from './library-rules';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SRC = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const file = (n: number, ext = 'png') => `${id(n)}.${ext}`;

describe('library push: the items asked for', () => {
  it('keeps known types and well-formed ids, once, dependencies first', () => {
    const { items } = cleanItems([
      { type: 'SCENARIO', id: id(1) }, { type: 'COURSE', id: id(2) }, { type: 'PAGE_TEMPLATE', id: id(3) }, { type: 'EMAIL_TEMPLATE', id: id(4) },
      { type: 'SCENARIO', id: id(1).toUpperCase() }, { type: 'WEIRD', id: id(5) }, { type: 'COURSE', id: 'not-a-uuid' }, null, 'x',
    ]);
    expect(items.map((i) => i.type)).toEqual(['PAGE_TEMPLATE', 'EMAIL_TEMPLATE', 'COURSE', 'SCENARIO']);
    expect(items).toHaveLength(4);
  });

  it('caps the number of items and says so', () => {
    const many = Array.from({ length: MAX_LIBRARY_ITEMS + 3 }, (_, i) => ({ type: 'PAGE_TEMPLATE', id: id(i + 1) }));
    const cleaned = cleanItems(many);
    expect(cleaned.items).toHaveLength(MAX_LIBRARY_ITEMS);
    expect(cleaned.tooMany).toBe(true);
    expect(cleanItems('nope')).toEqual({ items: [], tooMany: false });
  });
});

describe('library push: links never reach another organisation', () => {
  const copies = new Map([[id(7), id(70)]]);
  it('keeps a link to a platform item', () => expect(resolveLink(id(1), null, SRC, copies)).toEqual({ id: id(1), dropped: false }));
  it('re-points a link to a source item that travels with the push', () => expect(resolveLink(id(7), SRC, SRC, copies)).toEqual({ id: id(70), dropped: false }));
  it('drops a link to a source item that does not travel', () => expect(resolveLink(id(8), SRC, SRC, copies)).toEqual({ id: null, dropped: true }));
  it('drops a link to ANOTHER organisation, even one the copy map knows', () => expect(resolveLink(id(7), OTHER, SRC, copies)).toEqual({ id: null, dropped: true }));
  it('says nothing about an empty link', () => {
    expect(resolveLink(null, null, SRC, copies)).toEqual({ id: null, dropped: false });
    expect(resolveLink(undefined, SRC, SRC, copies)).toEqual({ id: null, dropped: false });
  });
});

describe('library push: course images', () => {
  const mine = `/uploads/course-images/${SRC}/${file(1)}`;
  const mine2 = `/uploads/course-images/${SRC}/${file(2, 'jpg')}`;
  const platform = `/uploads/course-images/platform/${file(3)}`;
  const foreign = `/uploads/course-images/${OTHER}/${file(4)}`;
  const content = { steps: [{ image: mine, html: `<img src="${mine2}"> and <img src="${mine}">`, nested: { list: [platform, foreign] } }], thumbnail: mine };

  it('finds each image of the SOURCE organisation once, wherever it sits, and nothing else', () => {
    expect(courseImageRefs(content, SRC).map((r) => r.url).sort()).toEqual([mine, mine2].sort());
    expect(courseImageRefs(content, SRC.toUpperCase()).length).toBe(2);
    expect(courseImageRefs('plain text', SRC)).toEqual([]);
  });

  it('keeps only the file name of a found image (what is copied is never a client-supplied path)', () => {
    expect(courseImageRefs(mine, SRC)).toEqual([{ url: mine, fileName: file(1) }]);
    expect(courseImageRefs(`/uploads/course-images/${SRC}/../../etc/passwd`, SRC)).toEqual([]);
    expect(courseImageRefs(`/uploads/course-images/${SRC}/${file(1, 'svg')}`, SRC)).toEqual([]);
  });

  it('rewrites those images — in titles, rich text and nested lists — and leaves the rest alone', () => {
    const target = `/uploads/course-images/${OTHER}/${file(9)}`;
    const out = rewriteCourseImages(content, new Map([[mine, target]])) as typeof content;
    expect(out.steps[0].image).toBe(target);
    expect(out.steps[0].html).toBe(`<img src="${mine2}"> and <img src="${target}">`);
    expect(out.steps[0].nested.list).toEqual([platform, foreign]);
    expect(out.thumbnail).toBe(target);
    // The source is untouched (a copy was made).
    expect(content.steps[0].image).toBe(mine);
  });
});
