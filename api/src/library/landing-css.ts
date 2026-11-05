/**
 * Humely simulation pages: one trusted stylesheet, scoped to `.hx-page`. The platform sanitizer removes <style> and
 * most CSS from stored templates, so the layouts of the library are written with these classes and the stylesheet is
 * injected when the page is served (or previewed). Nothing here touches pages that do not carry `.hx-page`, so existing
 * templates render exactly as before.
 */
export const LANDING_BASE_CSS = `
body:has(.hx-page){margin:0}
.hx-page{font-family:"Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#1f2328;min-height:100vh;line-height:1.5;background:var(--hx-bg,#f3f4f6);-webkit-font-smoothing:antialiased}
.hx-page *,.hx-page *::before,.hx-page *::after{box-sizing:border-box}
.hx-page h1,.hx-page h2,.hx-page h3,.hx-page h4,.hx-page p{margin:0}
.hx-page a{color:inherit}
.hx-center{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}
.hx-card{width:100%;max-width:440px;background:#fff;border-radius:8px;padding:40px 44px 32px;box-shadow:0 2px 6px rgba(0,0,0,.14),0 14px 34px rgba(0,0,0,.08)}
.hx-title{font-size:24px;font-weight:600;line-height:1.25;margin:16px 0 4px}
.hx-sub{font-size:15px;color:#4b5563;margin-bottom:22px}
.hx-form{display:block;margin:0}
.hx-field{display:block;margin-bottom:16px}
.hx-field>span{display:block;font-size:13px;font-weight:600;color:#374151;margin-bottom:6px}
.hx-field input{width:100%;height:44px;border:1px solid #7b8190;border-radius:4px;padding:0 12px;font:inherit;font-size:15px;background:#fff;color:#111827}
.hx-field input::placeholder{color:#6b7280}
.hx-field input:focus{outline:2px solid var(--hx-accent);outline-offset:1px;border-color:var(--hx-accent)}
.hx-btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 26px;border:0;border-radius:4px;background:var(--hx-accent);color:#fff;font:inherit;font-weight:600;font-size:15px;cursor:pointer;transition:filter .15s}
.hx-btn:hover{filter:brightness(.92)}
.hx-btn:focus-visible{outline:3px solid #111827;outline-offset:2px}
.hx-btn-block{width:100%}
.hx-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.hx-row.hx-start{justify-content:flex-start}
.hx-link{color:var(--hx-accent);font-size:13px;text-decoration:none}
.hx-muted{color:#5b6472;font-size:13px}
.hx-foot{display:flex;flex-wrap:wrap;gap:6px 18px;justify-content:center;margin-top:22px;font-size:12px;color:#5b6472}
.hx-brand{display:flex;align-items:center;gap:10px;font-weight:700;letter-spacing:-.01em;font-size:18px}
.hx-mark4{display:inline-grid;grid-template-columns:1fr 1fr;gap:2px;width:26px;height:26px}
.hx-mark4 i{display:block;border-radius:1px}
.hx-mark4 i:nth-child(1){background:#0b5cad}.hx-mark4 i:nth-child(2){background:#3aa0e6}.hx-mark4 i:nth-child(3){background:#1f7a8c}.hx-mark4 i:nth-child(4){background:#7bc6cc}
.hx-mark4.msft i:nth-child(1){background:#f25022}.hx-mark4.msft i:nth-child(2){background:#7fba00}.hx-mark4.msft i:nth-child(3){background:#00a4ef}.hx-mark4.msft i:nth-child(4){background:#ffb900}
.hx-dot{display:inline-block;width:28px;height:28px;border-radius:8px;background:var(--hx-accent);flex:none}
.hx-avatar{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#e5e7eb;color:#374151;font-weight:700;font-size:14px;flex:none}
.hx-pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#e8f0fe;color:#1d4ed8}
.hx-pill-warn{background:#fff4d6;color:#8a5a00}
.hx-topbar{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:56px;padding:0 24px;background:#fff;border-bottom:1px solid #e5e7eb}
.hx-paper{background:#fff;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,.18),0 12px 30px rgba(0,0,0,.08);padding:44px 52px}
.hx-line{height:10px;border-radius:5px;background:#e5e7eb;margin:12px 0}
.hx-line.w60{width:60%}.hx-line.w80{width:80%}.hx-line.w40{width:40%}.hx-line.w90{width:90%}
.hx-panel{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:24px}
.hx-kv{display:grid;grid-template-columns:auto 1fr;gap:8px 20px;font-size:14px}
.hx-kv>span{color:#5b6472}.hx-kv>b{font-weight:600;color:#111827}
.hx-check{display:flex;align-items:flex-start;gap:10px;font-size:13px;color:#374151;margin:4px 0 16px}
.hx-check input{width:18px;height:18px;margin-top:2px;accent-color:var(--hx-accent)}
.hx-hr{border:0;border-top:1px solid #e5e7eb;margin:20px 0}
.hx-small{font-size:12px;color:#5b6472}
/* 1 — cloud identity */
.hx-t-cloud{--hx-accent:#0f6cbd;--hx-bg:linear-gradient(135deg,#e6eef8 0%,#f7f9fc 55%,#eef3fa 100%)}
.hx-t-cloud .hx-card{border-radius:6px}
/* 2 — shared document viewer */
.hx-t-docs{--hx-accent:#3367d6;--hx-bg:#eef1f5}
.hx-t-docs .hx-stage{position:relative;overflow:hidden;min-height:calc(100vh - 56px);padding:32px 16px}
.hx-t-docs .hx-doc{max-width:760px;margin:0 auto;filter:blur(3px);opacity:.85;pointer-events:none;user-select:none}
.hx-t-docs .hx-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(238,241,245,.62)}
.hx-t-docs .hx-card{max-width:420px;border-radius:14px;padding:32px}
.hx-doc-icon{display:inline-flex;width:30px;height:38px;border-radius:4px;background:var(--hx-accent);align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:700}
/* 3 — e-signature */
.hx-t-sign{--hx-accent:#f2b705;--hx-bg:#f1f3f7}
.hx-t-sign .hx-topbar{background:#12294a;border-bottom:0;color:#fff}
.hx-t-sign .hx-btn{color:#12294a}
.hx-t-sign .hx-main{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:28px;max-width:1120px;margin:0 auto;padding:32px 20px}
.hx-sign-box{display:flex;align-items:center;justify-content:center;height:64px;margin-top:28px;border:2px dashed #f2b705;background:#fff9e3;color:#7a5b00;font-weight:600;font-size:13px;border-radius:6px}
/* 4 — file sharing */
.hx-t-files{--hx-accent:#0a5bd6;--hx-bg:#f4f6fa}
.hx-t-files .hx-main{display:grid;grid-template-columns:minmax(0,1.15fr) 400px;gap:28px;max-width:1080px;margin:0 auto;padding:36px 20px;align-items:start}
.hx-file{display:flex;align-items:center;gap:12px;padding:12px 4px;border-bottom:1px solid #eef0f4;font-size:14px}
.hx-file:last-child{border-bottom:0}
.hx-ftype{width:30px;height:30px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:800;flex:none}
/* 5 — HR portal */
.hx-t-hr{--hx-accent:#0f766e;--hx-bg:#f6f4f0}
.hx-t-hr .hx-topbar{background:linear-gradient(90deg,#0f3d3a,#0f766e);border-bottom:0;color:#fff}
.hx-t-hr .hx-main{max-width:760px;margin:0 auto;padding:32px 20px;display:grid;gap:18px}
.hx-banner{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:10px;background:#e6f4f1;color:#0b4f49;font-size:14px}
/* 6 — supplier invoice portal */
.hx-t-invoice{--hx-accent:#0d7a5f;--hx-bg:#f3f5f7}
.hx-t-invoice .hx-topbar{background:#1c2733;border-bottom:0;color:#fff}
.hx-t-invoice .hx-main{display:grid;grid-template-columns:minmax(0,1.2fr) 380px;gap:24px;max-width:1080px;margin:0 auto;padding:32px 20px;align-items:start}
.hx-tbl{width:100%;border-collapse:collapse;font-size:14px}
.hx-tbl th{text-align:left;color:#5b6472;font-weight:600;font-size:12px;padding:8px 10px;border-bottom:1px solid #e5e7eb}
.hx-tbl td{padding:10px;border-bottom:1px solid #f0f2f5}
.hx-tbl td.r,.hx-tbl th.r{text-align:right}
/* 7 — parcel tracking */
.hx-t-track{--hx-accent:#d9480f;--hx-bg:#f7f5f2}
.hx-t-track .hx-topbar{background:#ffcc00;border-bottom:0;color:#1f2328}
.hx-t-track .hx-main{max-width:920px;margin:0 auto;padding:28px 20px;display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:24px;align-items:start}
.hx-steps{list-style:none;margin:0;padding:0}
.hx-steps li{position:relative;padding:0 0 22px 30px;font-size:14px}
.hx-steps li::before{content:"";position:absolute;left:0;top:4px;width:14px;height:14px;border-radius:50%;background:#c9ced6}
.hx-steps li::after{content:"";position:absolute;left:6px;top:20px;bottom:0;width:2px;background:#e1e4e9}
.hx-steps li:last-child::after{display:none}
.hx-steps li.done::before{background:#2f9e44}
.hx-steps li.now::before{background:var(--hx-accent);box-shadow:0 0 0 5px rgba(217,72,15,.18)}
.hx-steps b{display:block;font-weight:600}
/* 8 — IT portal (split) */
.hx-t-it{--hx-accent:#0e7490;--hx-bg:#fff}
.hx-t-it .hx-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:100vh}
.hx-t-it .hx-side{background:#0f172a;color:#e2e8f0;padding:56px 48px;display:flex;flex-direction:column;gap:22px;justify-content:center}
.hx-t-it .hx-side li{margin:0 0 10px;font-size:15px;color:#cbd5e1}
.hx-t-it .hx-form-wrap{display:flex;align-items:center;justify-content:center;padding:32px}
.hx-t-it .hx-form-wrap .hx-card{box-shadow:none;border:1px solid #e5e7eb}
/* 9 — meeting pre-join */
.hx-t-meet{--hx-accent:#5b5fc7;--hx-bg:#1e1f26;color:#f3f4f6}
.hx-t-meet .hx-main{display:grid;grid-template-columns:minmax(0,1.2fr) 380px;gap:32px;max-width:1040px;margin:0 auto;padding:40px 20px;align-items:center;min-height:100vh}
.hx-cam{position:relative;aspect-ratio:16/10;border-radius:14px;background:radial-gradient(circle at 50% 40%,#3a3d52,#22232d);display:flex;align-items:center;justify-content:center;overflow:hidden}
.hx-cam .hx-avatar{width:96px;height:96px;font-size:34px;background:#5b5fc7;color:#fff}
.hx-cam-bar{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:10px}
.hx-cam-bar span{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.14);display:inline-flex;align-items:center;justify-content:center;font-size:12px}
.hx-t-meet .hx-panel{background:#2a2b35;border-color:#3b3d4a;color:#f3f4f6}
.hx-t-meet .hx-field>span{color:#d1d5db}
.hx-t-meet .hx-muted,.hx-t-meet .hx-small{color:#aab0bd}
.hx-t-meet .hx-field input{background:#1e1f26;border-color:#5a5d70;color:#f3f4f6}
.hx-t-meet .hx-link{color:#aab3ff}
/* 10 — CRM app shell */
.hx-t-crm{--hx-accent:#4b3fd8;--hx-bg:#f4f5fb}
.hx-t-crm .hx-app{display:grid;grid-template-columns:72px minmax(0,1fr);min-height:100vh}
.hx-t-crm .hx-nav{background:#1a1a3a;display:flex;flex-direction:column;align-items:center;gap:14px;padding:18px 0}
.hx-t-crm .hx-nav span{width:36px;height:36px;border-radius:10px;background:rgba(255,255,255,.1)}
.hx-t-crm .hx-nav span:first-child{background:var(--hx-accent)}
.hx-t-crm .hx-content{position:relative;padding:24px;overflow:hidden}
.hx-t-crm .hx-bgcards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;filter:blur(2.5px);opacity:.8;pointer-events:none;user-select:none}
.hx-t-crm .hx-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(244,245,251,.55)}
.hx-t-crm .hx-card{max-width:430px;border-radius:12px}
/* 11 — Microsoft 365 sign-in look-alike */
.hx-t-msft{--hx-accent:#0067b6;--hx-bg:#f3f3f3}
.hx-t-msft .hx-shell{display:flex;min-height:100vh;flex-direction:column;justify-content:space-between}
.hx-t-msft .hx-center{min-height:0;flex:1;padding:48px 16px}
.hx-t-msft .hx-card{max-width:440px;border-radius:0;box-shadow:0 1px 3px rgba(0,0,0,.18),0 24px 60px rgba(0,0,0,.12);padding:44px 44px 36px}
.hx-t-msft .hx-wordmark{font-size:21px;font-weight:600;color:#5e5e5e;letter-spacing:-.01em}
.hx-t-msft .hx-title{font-size:24px;font-weight:600;color:#1b1b1b;margin:20px 0 6px}
.hx-t-msft .hx-sub{font-size:15px;color:#1b1b1b;margin-bottom:22px}
.hx-t-msft .hx-field input{height:34px;border-radius:0;border-color:#666666}
.hx-t-msft .hx-field input:focus{outline:1px solid #666666;outline-offset:1px;border-color:#666666}
.hx-t-msft .hx-btn{border-radius:0;background:var(--hx-accent);min-height:44px;padding:0 24px}
.hx-t-msft .hx-link{color:var(--hx-accent);font-weight:600}
.hx-t-msft .hx-foot{justify-content:center;gap:10px 22px;padding:20px 16px;margin-top:0;font-size:13px;color:#606060}
.hx-t-msft .hx-foot a{color:#606060}
/* responsive: tablet then mobile */
@media (max-width:960px){
  .hx-t-sign .hx-main,.hx-t-files .hx-main,.hx-t-invoice .hx-main,.hx-t-track .hx-main,.hx-t-meet .hx-main{grid-template-columns:minmax(0,1fr)}
  .hx-t-it .hx-split{grid-template-columns:minmax(0,1fr)}
  .hx-t-it .hx-side{padding:32px 24px}
  .hx-t-meet .hx-main{min-height:0;padding:24px 16px}
  .hx-t-crm .hx-bgcards{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:600px){
  .hx-card{padding:28px 22px 24px;box-shadow:none;border-radius:0}
  .hx-center{padding:0;align-items:stretch}
  .hx-t-docs .hx-card,.hx-t-crm .hx-card{border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18)}
  .hx-paper{padding:26px 20px}
  .hx-topbar{padding:0 14px}
  .hx-t-crm .hx-app{grid-template-columns:minmax(0,1fr)}
  .hx-t-crm .hx-nav{display:none}
  .hx-t-crm .hx-content{padding:14px}
  .hx-t-it .hx-form-wrap{padding:0}
  .hx-t-it .hx-form-wrap .hx-card{border:0}
}
@media (prefers-reduced-motion:reduce){.hx-btn{transition:none}}
`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * A full HTML document around already-sanitised page markup; the Humely stylesheet is added only for `.hx-page`
 * designs. A page template can also BE a complete document already (an imported design with its own `<head>`,
 * `<style>` and `<html>` — see library/imported/): detected by its own `<html` tag, it is served as-is (the footer,
 * when there is one, inserted just before its own `</body>`) instead of being nested inside a second document.
 */
export function wrapLandingDocument(options: { title: string; body: string; lang?: string; footer?: string }): string {
  const trimmed = options.body.trimStart();
  if (/^(<!doctype[^>]*>\s*)?<html[\s>]/i.test(trimmed)) {
    if (!options.footer) return trimmed;
    return /<\/body>/i.test(trimmed) ? trimmed.replace(/<\/body>/i, `${options.footer}</body>`) : `${trimmed}${options.footer}`;
  }
  // Unconditional, regardless of .hx-page: the default browser body margin/height is never an intentional part of
  // ANY of these designs (the block-editor's own full-page background relies on this — without it, a page shorter
  // than the viewport shows plain white below/around its content instead of the chosen color/image reaching every
  // edge). Harmless for .hx-page content too — LANDING_BASE_CSS's own `body:has(.hx-page){margin:0}` already did
  // the same thing there; this just also covers every OTHER body fragment reaching this branch (block-editor
  // output, HTML-mode custom pages, imported `<table>`-fragment designs). A full `<html>`-starting imported
  // document never reaches this branch at all (served as-is, above) so its own styling is never touched.
  const baseReset = `<style>html,body{margin:0;padding:0;min-height:100%}</style>`;
  const styles = options.body.includes('hx-page') ? `<style>${LANDING_BASE_CSS}</style>` : '';
  return `<!doctype html><html lang="${esc(options.lang ?? 'fr')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(options.title)}</title>${baseReset}${styles}</head><body>${options.body}${options.footer ?? ''}</body></html>`;
}
