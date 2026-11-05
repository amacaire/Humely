"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { getApiOrigin } from '../../lib/api';
import { locateInTexts } from '../../lib/replay-locate';

/** The anchor the server gives the simulation's own link (api/src/learning/engine/replay.ts): the one the clue about the link is about. */
const SIMULATED_ANCHOR = '#lx-simulated-link';

export type ClientRect = { top: number; left: number; right: number; bottom: number };

/**
 * The whole document of a replayed message. The server has already compiled, personalised, sanitised and neutralised the HTML (replay-html.ts);
 * this wrapper is the second wall: a content-security policy that allows no script, no frame, no form and no connection (only images and
 * inline styles, as in a mail client), a default look for a message that sets none, and nothing of the page's own styles. The frame
 * is also sandboxed (see below), so the message can neither run code nor navigate.
 */
export function replayDocument(html: string): string {
  const api = getApiOrigin();
  const csp = `default-src 'none'; img-src data: https: ${api}; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="color-scheme" content="light"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html{font-family:"Segoe UI",system-ui,-apple-system,Arial,sans-serif;font-size:14px;line-height:1.4;color:#242424;-webkit-text-size-adjust:100%}body{margin:0}</style></head><body>${html}</body></html>`;
}

function textNodes(doc: Document): Text[] {
  const out: Text[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = (node as Text).parentElement;
    if (!parent || /^(STYLE|SCRIPT|TITLE|HEAD)$/.test(parent.tagName)) continue;
    // Hidden text (a preheader) is never part of what the person saw.
    if (parent.getClientRects().length === 0) continue;
    out.push(node as Text);
  }
  return out;
}

/** The boxes, in the page's own coordinates, of what a clue points at inside the replayed message. */
export function messageRects(frame: HTMLIFrameElement | null, target: { text?: string; link?: boolean }): ClientRect[] {
  const doc = frame?.contentDocument;
  if (!frame || !doc?.body) return [];
  const box = frame.getBoundingClientRect();
  // The frame may be scaled to fit a narrow screen: its layout width is untouched by the transform, its box is not.
  const scale = frame.offsetWidth > 0 ? box.width / frame.offsetWidth : 1;
  const toPage = (r: DOMRect): ClientRect => ({ top: box.top + r.top * scale, bottom: box.top + r.bottom * scale, left: box.left + r.left * scale, right: box.left + r.right * scale });
  const rects: ClientRect[] = [];
  if (target.link) {
    const anchors = [...doc.querySelectorAll(`a[href="${SIMULATED_ANCHOR}"]`)];
    const found = anchors.length > 0 ? anchors : [...doc.querySelectorAll('a')].slice(0, 1);
    for (const anchor of found) for (const r of Array.from(anchor.getClientRects())) rects.push(toPage(r));
    // A plain-text message has no button: its link is the address itself, printed in the text (shown as `…/t/…`, minus its personal part).
    if (rects.length === 0) {
      for (const node of textNodes(doc)) {
        const match = /https?:\/\/\S*\/t\/…/.exec(node.data);
        if (!match) continue;
        const range = doc.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        for (const r of Array.from(range.getClientRects())) if (r.width > 0 && r.height > 0) rects.push(toPage(r));
        break;
      }
    }
  }
  if (target.text) {
    const nodes = textNodes(doc);
    const span = locateInTexts(nodes.map((n) => n.data), target.text);
    if (span) {
      const range = doc.createRange();
      range.setStart(nodes[span.start.node], span.start.offset);
      range.setEnd(nodes[span.end.node], span.end.offset);
      for (const r of Array.from(range.getClientRects())) if (r.width > 0 && r.height > 0) rects.push(toPage(r));
    }
  }
  return rects;
}

type Box = { natural: number; height: number; scale: number };

/**
 * The message in its own isolated document, at its real layout. It is as tall as its content (the reading pane scrolls, not the
 * message), and when the message is built for a width that does not fit (a 600 px table on a phone) it is shown reduced as a whole,
 * the way a phone's mail app does, instead of being cut or scrolled sideways. A message that adapts to small screens is left alone.
 */
export function MailDocument({ html, title, frameRef, onLayout }: { html: string; title: string; frameRef: RefObject<HTMLIFrameElement | null>; onLayout: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const pending = useRef<number | null>(null);
  // Held in a ref: a new callback from the parent on every render must not rebuild the observers or cancel a pending fit.
  const layout = useRef(onLayout);
  useEffect(() => { layout.current = onLayout; });

  const fit = useCallback(() => {
    const frame = frameRef.current;
    const holder = wrap.current;
    const doc = frame?.contentDocument;
    if (!frame || !holder || !doc?.documentElement || !doc.body) return;
    const available = holder.clientWidth;
    if (!available) return;
    // Lay the message out at the available width, see whether it fits, then take its height.
    frame.style.width = `${available}px`;
    const content = Math.max(doc.documentElement.scrollWidth, doc.body.scrollWidth);
    const natural = content > available + 1 ? content : available;
    frame.style.width = `${natural}px`;
    frame.style.height = '0px';
    const height = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
    frame.style.height = `${height}px`;
    setBox((previous) => (previous && previous.natural === natural && previous.height === height ? previous : { natural, height, scale: available / natural }));
    layout.current();
  }, [frameRef]);

  const schedule = useCallback(() => {
    if (pending.current !== null) return;
    pending.current = window.requestAnimationFrame(() => {
      pending.current = null;
      fit();
    });
  }, [fit]);

  const onLoad = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    // A link of a replayed message leads nowhere (the server already removed its destination); this also stops the jump to "#".
    doc.addEventListener('click', (event) => {
      if ((event.target as Element | null)?.closest?.('a')) event.preventDefault();
    });
    schedule();
    void doc.fonts?.ready.then(schedule);
    for (const image of Array.from(doc.images)) if (!image.complete) image.addEventListener('load', schedule, { once: true });
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(schedule);
      observer.observe(doc.documentElement);
      observer.observe(doc.body);
      frameRef.current?.addEventListener('unload', () => observer.disconnect(), { once: true });
    }
  }, [frameRef, schedule]);

  useEffect(() => {
    const holder = wrap.current;
    if (!holder || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(schedule);
    observer.observe(holder);
    return () => {
      observer.disconnect();
      if (pending.current !== null) window.cancelAnimationFrame(pending.current);
      pending.current = null;
    };
  }, [schedule]);

  return (
    <div ref={wrap} className="overflow-hidden rounded-b-lg border border-(--hm-line) bg-white" style={{ height: box ? box.height * box.scale : 320 }}>
      <iframe
        ref={frameRef}
        title={title}
        // Same-origin so that the page can place its frame around a clue; no `allow-scripts`, so nothing in the message can ever run.
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        srcDoc={replayDocument(html)}
        onLoad={onLoad}
        style={{ display: 'block', border: 0, background: '#fff', width: box ? box.natural : '100%', height: box ? box.height : 320, transform: box && box.scale !== 1 ? `scale(${box.scale})` : undefined, transformOrigin: '0 0' }}
      />
    </div>
  );
}
