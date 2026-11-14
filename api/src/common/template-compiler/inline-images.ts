// Pure module (Jest-testable). A message is delivered to a mailbox that cannot necessarily reach this API: the stored body points its
// images at the API's own origin (`…/social-assets/facebook.png`, `…/studio-assets/<id>`), which is a LAN or localhost address in
// development and may be unreachable from the recipient's mail client in any case. At send time those images are carried INSIDE the
// message instead: each one becomes an inline MIME part, referenced as `cid:` — the one way every mail client shows them without a
// network request. Anything else (an external https image typed by a person) is left exactly as written.

export type OwnImageRef = { kind: 'social'; name: string } | { kind: 'asset'; id: string };
export type LoadedImage = { contentType: string; content: Buffer };
export type InlineAttachment = { cid: string; filename: string; contentType: string; content: Buffer };

const SOCIAL = /(\ssrc=")https?:\/\/[^"\s]+\/social-assets\/([a-z]+)\.png(")/gi;
const ASSET = /(\ssrc=")https?:\/\/[^"\s]+\/studio-assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(")/gi;

export function refCid(ref: OwnImageRef): string {
  return ref.kind === 'social' ? `social-${ref.name.toLowerCase()}` : `asset-${ref.id.toLowerCase()}`;
}

/** Replaces every image of this API with a `cid:` reference, and returns the parts to attach. An image the loader cannot find keeps its
 * original address: the message is no worse than before for that one picture. */
export async function inlineOwnImages(
  html: string,
  load: (ref: OwnImageRef) => Promise<LoadedImage | null>,
): Promise<{ html: string; attachments: InlineAttachment[] }> {
  const refs = new Map<string, { ref: OwnImageRef; originalUrl: string }>();
  let out = html;

  // Each match is `src="<original URL>"`; the URL is kept so an unloadable image can be restored exactly.
  const rewrite = (re: RegExp, toRef: (match: RegExpMatchArray) => OwnImageRef) => {
    out = out.replace(re, (...parts: unknown[]) => {
      const groups = parts.slice(0, -2) as string[];
      const ref = toRef(groups as unknown as RegExpMatchArray);
      const cid = refCid(ref);
      refs.set(cid, { ref, originalUrl: groups[0].slice(groups[0].indexOf('http'), groups[0].length - 1) });
      return `${groups[1]}cid:${cid}${groups[3]}`;
    });
  };
  rewrite(SOCIAL, (m) => ({ kind: 'social', name: m[2] }));
  rewrite(ASSET, (m) => ({ kind: 'asset', id: m[2] }));

  const attachments: InlineAttachment[] = [];
  for (const [cid, { ref, originalUrl }] of refs) {
    const image = await load(ref);
    if (image) {
      const ext = image.contentType === 'image/jpeg' ? 'jpg' : image.contentType === 'image/webp' ? 'webp' : 'png';
      attachments.push({ cid, filename: `${cid}.${ext}`, contentType: image.contentType, content: image.content });
    } else {
      out = out.split(`src="cid:${cid}"`).join(`src="${originalUrl}"`);
    }
  }
  return { html: out, attachments };
}
