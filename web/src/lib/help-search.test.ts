import { describe, expect, it } from 'vitest';
import { highlightSegments, normalize, plainText, searchArticles, withHeadingAnchors } from './help-search';

const a = (id: string, title: string, summary: string, body: string) => ({ id, title, summary, body });
const articles = [
  a('smtp', 'Configurer le serveur d’envoi (SMTP)', 'Indispensable avant toute campagne.', '<p>Renseignez <strong>Hôte SMTP</strong> et le port.</p>'),
  a('roles', 'Comprendre les rôles et les permissions', 'Qui peut faire quoi.', '<p>Les trois rôles…</p>'),
  a('league', 'Activer la Cyber League', 'XP, niveaux, badges.', '<p>Le mode d’affichage est anonyme (« Sentinelle #3 » plutôt qu’un nom).</p>'),
  a('campagne', 'Créer et lancer votre première campagne', 'Les cinq étapes de l’assistant.', '<p>Campagnes → Nouvelle campagne.</p>'),
];

describe('help search', () => {
  it('ignores accents and case', () => {
    expect(normalize('Créer RÔLES  d’envoi')).toBe('creer roles d envoi');
    expect(searchArticles(articles, 'creer').map((h) => h.article.id)).toEqual(['campagne']);
    expect(searchArticles(articles, 'roles').map((h) => h.article.id)).toEqual(['roles']);
  });
  it('searches the body too, with an excerpt of where it was found', () => {
    const [hit] = searchArticles(articles, 'sentinelle');
    expect(hit.article.id).toBe('league');
    expect(hit.excerpt).toContain('Sentinelle #3');
  });
  it('requires every word, and ranks a title match above a body match', () => {
    expect(searchArticles(articles, 'smtp port').map((h) => h.article.id)).toEqual(['smtp']);
    expect(searchArticles(articles, 'smtp facture')).toEqual([]);
    const ranked = searchArticles([a('body', 'Autre sujet', 'x', '<p>campagne</p>'), articles[3]], 'campagne').map((h) => h.article.id);
    expect(ranked).toEqual(['campagne', 'body']);
  });
  it('ranks the exact phrase above words scattered in a summary, and quotes it', () => {
    const scattered = { id: 's', title: 'Assigner une formation', summary: 'Les cours, comment les suivre et les mesurer.', body: '<p>Rien.</p>' };
    const exact = { id: 'e', title: 'Lire le tableau de bord', summary: 'Ce que montre chaque chiffre.', body: '<h2>Pourquoi « Mesure en cours » ?</h2><p>Une campagne n’est comptée que 7 jours après.</p>' };
    const hits = searchArticles([scattered, exact], 'mesure en cours');
    expect(hits.map((h) => h.article.id)).toEqual(['e', 's']);
    expect(hits[0].excerpt).toContain('Mesure en cours');
  });
  it('quotes the excerpt as written (apostrophes, accents) and never starts or ends it mid-word', () => {
    const long = `<p>${'Introduction assez longue pour couper le début de ce texte. '.repeat(3)}C’est l’en-tête technique X-PhishAware-Report-Token qu’utilise le bouton « Signaler ». ${'Suite du texte ajoutée pour couper la fin aussi. '.repeat(4)}</p>`;
    const [hit] = searchArticles([{ id: 'x', title: 'Délivrabilité', summary: 'Autorisation.', body: long }], 'report token');
    expect(hit.excerpt).toContain('C’est l’en-tête technique X-PhishAware-Report-Token qu’utilise');
    expect(hit.excerpt).toMatch(/^…[A-ZÀ-Üa-zà-ü]/);
    expect(hit.excerpt!.split(' ')[0].length).toBeGreaterThan(1);
    expect(hit.excerpt).toMatch(/[a-zà-ü.]…$/);
  });
  it('highlights every query word, accents and case ignored, as plain text segments', () => {
    expect(highlightSegments('Sécuriser votre compte : sécurité', 'securite')).toEqual([
      { text: 'Sécuriser votre compte : ', match: false },
      { text: 'sécurité', match: true },
    ]);
    expect(highlightSegments('Le SMTP et le smtp', 'smtp').filter((s) => s.match).map((s) => s.text)).toEqual(['SMTP', 'smtp']);
    expect(highlightSegments('<b>x</b>', 'b')).toEqual([{ text: '<b>x</b>', match: false }]);
  });
  it('keeps punctuation against the word an inline tag closes, and separates blocks', () => {
    expect(plainText('<p>Voir <a href="/x">ce guide</a>. L’en-tête <code>X-Token</code>, puis</p><ul><li>un</li><li>deux</li></ul>')).toBe('Voir ce guide. L’en-tête X-Token, puis un deux');
  });
  it('returns nothing for an empty query', () => {
    expect(searchArticles(articles, '   ')).toEqual([]);
  });
  it('reads the text of an HTML body', () => {
    expect(plainText('<p>A&nbsp;&amp;&nbsp;B</p><ul><li>C</li></ul>')).toBe('A & B C');
  });
  it('anchors the sections for a table of contents, with unique ids', () => {
    const { html, headings } = withHeadingAnchors('<h2>Prérequis</h2><p>x</p><h2>Étapes</h2><h2>Étapes</h2>');
    expect(headings).toEqual([{ id: 'prerequis', text: 'Prérequis' }, { id: 'etapes', text: 'Étapes' }, { id: 'etapes-2', text: 'Étapes' }]);
    expect(html).toContain('<h2 id="prerequis">Prérequis</h2>');
  });
});
