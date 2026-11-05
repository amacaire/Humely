import { parseBody } from './body';

const vars = { linkPlaceholder: 'Voir le lien' };

describe('parseBody — a <br> (or similar) inside an <a> must never leak a control character', () => {
  it('collapses a two-line button label into one link segment, not two broken lines', () => {
    const html = '<p>Bonjour.</p><a href="#">Vérifier<br>et signer</a><p>Merci.</p>';
    const { paragraphs, text } = parseBody(html, vars);
    const linkSegments = paragraphs.flat().filter((s) => s.kind === 'link');
    expect(linkSegments).toHaveLength(1);
    expect(linkSegments[0]).toMatchObject({ kind: 'link', text: 'Vérifier et signer' });
    // No private-use marker (U+0001/U+0002) ever reaches the rendered text.
    // eslint-disable-next-line no-control-regex -- deliberately asserting the exact bug (a leaked OPEN/CLOSE marker) never recurs.
    const marker = /[\u0001\u0002]/;
    expect(text).not.toMatch(marker);
    paragraphs.flat().forEach((segment) => expect(segment.text).not.toMatch(marker));
  });

  it('still works for the common case: a single-line link', () => {
    const html = '<p>Bonjour.</p><a href="#">Cliquez ici</a>';
    const { paragraphs } = parseBody(html, vars);
    const linkSegments = paragraphs.flat().filter((s) => s.kind === 'link');
    expect(linkSegments).toEqual([{ kind: 'link', text: 'Cliquez ici' }]);
  });

  it('handles a link whose label is split across more than two lines', () => {
    const html = '<a href="#">Ligne un<br>Ligne deux<br>Ligne trois</a>';
    const { paragraphs } = parseBody(html, vars);
    const linkSegments = paragraphs.flat().filter((s) => s.kind === 'link');
    expect(linkSegments).toEqual([{ kind: 'link', text: 'Ligne un Ligne deux Ligne trois' }]);
  });
});

describe('parseBody — table cells', () => {
  it('keeps the cells of a row apart, on one line', () => {
    const { paragraphs } = parseBody('<table><tr><td>Montant</td><td>+ 18 500 €</td></tr><tr><td>Étape</td><td>Négociation</td></tr></table>', vars);
    expect(paragraphs.map((p) => p.map((s) => s.text).join(''))).toEqual(['Montant + 18 500 €', 'Étape Négociation']);
  });
});
