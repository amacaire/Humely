import { inlineOwnImages, refCid } from './inline-images';

const PNG = Buffer.from('89504e47', 'hex');
const loadAll = async () => ({ contentType: 'image/png', content: PNG });

describe('inlineOwnImages', () => {
  it('turns the API\'s own social logos into inline parts, each attached once', async () => {
    const html = '<a href="x"><img src="http://192.168.1.195:3001/social-assets/facebook.png" width="22"/></a><a href="y"><img src="http://192.168.1.195:3001/social-assets/facebook.png" width="22"/></a>';
    const r = await inlineOwnImages(html, loadAll);
    expect(r.html).toContain('src="cid:social-facebook"');
    expect(r.html).not.toContain('192.168.1.195');
    expect(r.attachments).toHaveLength(1);
    expect(r.attachments[0]).toMatchObject({ cid: 'social-facebook', contentType: 'image/png' });
    expect(r.attachments[0].content.equals(PNG)).toBe(true);
  });

  it('does the same for an image of the studio library, referenced by its id', async () => {
    const id = '11111111-2222-4333-8444-555555555555';
    const r = await inlineOwnImages(`<img src="https://api.example.fr/studio-assets/${id}" alt="x"/>`, loadAll);
    expect(r.html).toContain(`src="cid:${refCid({ kind: 'asset', id })}"`);
    expect(r.attachments[0].cid).toBe(`asset-${id}`);
  });

  it('never touches an external image typed by a person', async () => {
    const html = '<img src="https://cdn.exemple.fr/logo.png"/>';
    const r = await inlineOwnImages(html, loadAll);
    expect(r.html).toBe(html);
    expect(r.attachments).toHaveLength(0);
  });

  it('keeps the original address when the image cannot be found, rather than leaving a dangling cid', async () => {
    const url = 'http://192.168.1.195:3001/social-assets/facebook.png';
    const r = await inlineOwnImages(`<img src="${url}"/>`, async () => null);
    expect(r.html).toBe(`<img src="${url}"/>`);
    expect(r.attachments).toHaveLength(0);
  });

  it('does not invent anything when there is no image', async () => {
    const html = '<p>Bonjour</p>';
    expect(await inlineOwnImages(html, loadAll)).toEqual({ html, attachments: [] });
  });
});
