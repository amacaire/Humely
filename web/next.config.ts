import type { NextConfig } from "next";
import path from "node:path";

// The password tester handles a secret in the page: give it a tight, explicit policy. `connect-src` lists ONLY this app and
// the Humely API (the site's anonymous page-view counter — never the password). No third party: the tester queries no leak
// database, so even a future mistake in the page could not send the input elsewhere. Never `connect-src *`.
const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001').origin;
  } catch {
    return 'http://localhost:3001';
  }
})();
// Where THIS server reaches the API for the server-side rewrite below. The browser's URL (NEXT_PUBLIC_API_URL) by default; a
// container sets API_INTERNAL_ORIGIN (e.g. http://host.docker.internal:3001), its own "localhost" being itself.
const apiInternalOrigin = (() => {
  try {
    return process.env.API_INTERNAL_ORIGIN ? new URL(process.env.API_INTERNAL_ORIGIN).origin : apiOrigin;
  } catch {
    return apiOrigin;
  }
})();
const extra = (process.env.PASSWORD_HEALTH_CSP_EXTRA_CONNECT ?? '').split(/\s+/).filter(Boolean);
const dev = process.env.NODE_ENV !== 'production';
const passwordHealthCsp = [
  "default-src 'self'",
  // Next injects inline bootstrap scripts (no nonce pipeline here); no third-party script host is allowed, and in dev only, eval for HMR.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin} ${extra.join(' ')}${dev ? ' ws: http://*:3001 http://localhost:* http://127.0.0.1:*' : ''}`.trim(),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// The employee pages reach only this app and the API; in dev the API is on the machine's own address, whichever it is.
const devApi = dev ? ' http://*:3001 ws:' : '';
const tokenPageCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  // https: because a simulated e-mail replayed on /s can carry the images of its own template.
  `img-src 'self' data: blob: https: ${apiOrigin}${devApi}`,
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin}${devApi}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// The reveal page (/s) embeds one explainer video, played only after the person presses play (click-to-play, nothing is requested from the video
// host before), from the privacy-enhanced YouTube domain: that frame host is the single addition to the narrow policy above.
const revealPageCsp = [tokenPageCsp, 'frame-src https://www.youtube-nocookie.com'].join('; ');

// The course player alone may also play videos: an uploaded file is streamed by the API, an external one is played by YouTube (privacy-enhanced
// domain) or Vimeo in an isolated frame. The other personal-link pages (simulations, portal, league…) keep the narrower policy above.
const coursePageCsp = [tokenPageCsp, `media-src 'self' blob: ${apiOrigin}${devApi}`, 'frame-src https://www.youtube-nocookie.com https://player.vimeo.com'].join('; ');

// The public guided tour (/demo/simulation), framed by the marketing page: the product's components with fictional data, built in advance
// (web/scripts/simulation-tour-data.ts). It needs nothing from the outside — so it is allowed nothing: `connect-src 'self'` keeps the API out
// of reach (no session, no data, no call, even by mistake), `form-action 'none'` keeps the simulated login forms inert even if the page's own
// interception failed, and only this site may frame it.
const tourCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? ' ws:' : ''}`,
  // The lesson's explainer video, played only when pressed, from the privacy-enhanced domain — as on the real /s page.
  "frame-src 'self' https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

const nextConfig: NextConfig = {
  // NEXT_OUTPUT=standalone only for the container images (web/Dockerfile): a self-contained server, traced from the monorepo
  // root (dependencies are hoisted there). Unset, `next dev` / `next build` behave exactly as before.
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? { output: 'standalone' as const, outputFileTracingRoot: path.join(__dirname, '..'), typescript: { tsconfigPath: 'tsconfig.image.json' } }
    : {}),
  allowedDevOrigins: ['192.168.1.195'],
  // Imported-template pages/e-mails reference their own re-hosted images with a path relative to
  // the API (`/imported-templates/assets/…`, served by the API's own useStaticAssets — see
  // api/src/main.ts). That path is correct when the API serves the template itself (a real
  // simulation page, /t/:token → /p/:token), but every PREVIEW of that same HTML runs inside an
  // `<iframe srcDoc>` embedded in a Next.js page — and a srcdoc document has no address of its own,
  // so its relative URLs resolve against the PARENT page's origin (this app, :3000), not the API's.
  // Without this rewrite, every imported template's own images 404 in any preview (modal, gallery
  // thumbnail, campaign picker) while looking correct once actually served — confusing, since it
  // looks fixable by editing the template when it isn't. Proxying instead of hardcoding an absolute
  // API URL into the stored HTML keeps that HTML portable across environments (dev/staging/prod).
  async rewrites() {
    return [{ source: '/imported-templates/:path*', destination: `${apiInternalOrigin}/imported-templates/:path*` }];
  },
  // The three product pages were renamed (Leurre/Parcours/Boussole → Simulation/Sensibilisation/
  // Risques Humains) after already being published — permanent redirects so any link or bookmark
  // to the old slug still lands on the right page instead of a 404.
  async redirects() {
    return [
      { source: '/produits/leurre', destination: '/produits/simulation', permanent: true },
      { source: '/produits/parcours', destination: '/produits/sensibilisation', permanent: true },
      { source: '/produits/boussole', destination: '/produits/risques-humains', permanent: true },
      // /offres renamed to /tarification, same reasoning.
      { source: '/offres', destination: '/tarification', permanent: true },
    ];
  },
  async headers() {
    return [
      // Every page opened by a personal link: the token sits in the URL, so it must not leak through a referrer, a cache or a frame.
      ...['/mon-espace/:path*', '/s/:path*', '/cours/:path*', '/league/:path*', '/recap/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'Content-Security-Policy', value: source.startsWith('/cours') ? coursePageCsp : source.startsWith('/s/') ? revealPageCsp : tokenPageCsp },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'X-Robots-Tag', value: 'noindex' },
        ],
      })),
      {
        source: '/demo/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: tourCsp },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      // The public password tester: a secret is typed in this page, so it gets the tight policy above. The page carries no secret itself
      // (the visitor's input never leaves the browser), so it stays cacheable and indexable.
      {
        source: '/ressources/testeur-de-mot-de-passe',
        headers: [
          { key: 'Content-Security-Policy', value: passwordHealthCsp },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
};

export default nextConfig;
