// The document loaded ONCE in the Studio's preview frame, and the script that lets the editor talk to it.
//
// The frame is sandboxed with `allow-scripts` only (no `allow-same-origin`): the previewed page — whose HTML came from the
// server's sanitiser — runs with an opaque origin, can read nothing of the app (no cookies, no storage, no parent DOM) and
// can only talk through postMessage. The editor sends the rendered HTML in; the frame sends back what was clicked and the
// measured rectangle of every block (used for selection outlines and drop targets). Field values are never read, posted or
// logged by this script — it does not look at `value` anywhere.

export const BRIDGE_SOURCE = `
(function () {
  var root = document.getElementById('studio-root');
  var mode = 'edit';
  var hidden = [];
  function post(m) { m.studio = true; parent.postMessage(m, '*'); }
  function blocks() { return root.querySelectorAll('[id^="b-"],[id^="bc-"]'); }
  function apply() {
    document.body.className = 'studio-' + mode;
    var els = blocks();
    for (var i = 0; i < els.length; i++) {
      if (hidden.indexOf(els[i].id) >= 0) els[i].setAttribute('data-studio-hidden', '1'); else els[i].removeAttribute('data-studio-hidden');
    }
  }
  function setBackground(c) { document.body.style.backgroundColor = typeof c === 'string' && /^(#[0-9a-fA-F]{3,8}|rgba?\\([0-9.,%\\s]+\\)|[a-zA-Z]+)$/.test(c) ? c : ''; }
  var pending = false;
  function measureSoon() { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; measure(); }); }
  function measure() {
    var rects = {}, els = blocks();
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      rects[els[i].id] = [r.left + window.scrollX, r.top + window.scrollY, r.width, r.height];
    }
    var de = document.documentElement;
    post({ type: 'rects', rects: rects, contentHeight: de.scrollHeight, overflowX: Math.max(0, de.scrollWidth - de.clientWidth), scrollTop: window.scrollY });
  }
  window.addEventListener('message', function (e) {
    if (e.source !== parent) return;
    var m = e.data;
    if (!m || m.studio !== true) return;
    if (m.type === 'render') { root.innerHTML = m.html; mode = m.mode; hidden = m.hidden || []; setBackground(m.background); apply(); measureSoon(); }
    else if (m.type === 'state') { mode = m.mode; hidden = m.hidden || []; setBackground(m.background); apply(); measureSoon(); }
    else if (m.type === 'scrollTo') { window.scrollTo(0, m.top); }
  });
  function wrapperOf(target) { return target && target.closest ? target.closest('[id^="b-"]') : null; }
  document.addEventListener('click', function (e) {
    if (mode === 'edit') {
      e.preventDefault();
      var w = wrapperOf(e.target);
      post({ type: 'select', id: w ? w.id : null });
    } else {
      var a = e.target && e.target.closest ? e.target.closest('a,button') : null;
      if (a) { e.preventDefault(); var b = wrapperOf(a); post({ type: 'activate', id: b ? b.id : null }); }
    }
  }, true);
  document.addEventListener('dblclick', function (e) { if (mode !== 'edit') return; var w = wrapperOf(e.target); if (w) post({ type: 'edit', id: w.id }); }, true);
  document.addEventListener('submit', function (e) { e.preventDefault(); }, true);
  var lastHover = null;
  document.addEventListener('mouseover', function (e) {
    if (mode !== 'edit') return;
    var w = wrapperOf(e.target); var id = w ? w.id : null;
    if (id !== lastHover) { lastHover = id; post({ type: 'hover', id: id }); }
  });
  document.addEventListener('mouseleave', function () { if (lastHover !== null) { lastHover = null; post({ type: 'hover', id: null }); } });
  document.addEventListener('keydown', function (e) {
    var t = e.target; var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
    if (typing && mode === 'test') return;
    post({ type: 'key', key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey });
    if (e.key === 'Tab' && mode === 'edit') e.preventDefault();
  });
  window.addEventListener('scroll', function () { post({ type: 'scroll', top: window.scrollY }); }, { passive: true });
  window.addEventListener('resize', measureSoon);
  if (window.ResizeObserver) new ResizeObserver(measureSoon).observe(root);
  window.addEventListener('load', measureSoon);
  post({ type: 'ready' });
})();
`;

/** A device's CSS viewport as the preview frame shows it: the frame IS this wide, so media queries answer exactly as on that device. */
export function buildFrameDocument(): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
html,body{margin:0;padding:0}
body{min-height:100vh;-webkit-font-smoothing:antialiased}
.studio-edit a,.studio-edit button,.studio-edit input,.studio-edit select,.studio-edit textarea{pointer-events:none}
.studio-edit [id^="b-"]{cursor:default}
[data-studio-hidden]{display:none !important}
.studio-skeleton{position:fixed;inset:0;background:linear-gradient(110deg,#f1f5f9 30%,#e2e8f0 50%,#f1f5f9 70%);background-size:200% 100%;animation:s 1.4s linear infinite}
@keyframes s{to{background-position:-200% 0}}
@media (prefers-reduced-motion:reduce){.studio-skeleton{animation:none}}
</style></head><body class="studio-edit"><div id="studio-root"></div><script>${BRIDGE_SOURCE}</script></body></html>`;
}

export type FrameMessage =
  | { studio: true; type: 'ready' }
  | { studio: true; type: 'rects'; rects: Record<string, [number, number, number, number]>; contentHeight: number; overflowX: number; scrollTop: number }
  | { studio: true; type: 'select'; id: string | null }
  | { studio: true; type: 'hover'; id: string | null }
  | { studio: true; type: 'edit'; id: string }
  | { studio: true; type: 'activate'; id: string | null }
  | { studio: true; type: 'scroll'; top: number }
  | { studio: true; type: 'key'; key: string; ctrl: boolean; meta: boolean; shift: boolean; alt: boolean };
