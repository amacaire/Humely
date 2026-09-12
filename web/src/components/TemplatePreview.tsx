"use client";

import { Laptop, Smartphone } from 'lucide-react';
import { useState } from 'react';

/**
 * Renders arbitrary template HTML inside a sandboxed iframe: `sandbox="allow-same-origin"` only —
 * no `allow-scripts`, so even if something slipped past server-side sanitization it cannot execute,
 * and no `allow-top-navigation`, so a stray link can't escape the preview into the Humely app.
 */
export function TemplatePreview({ html, subject }: { html: string; subject?: string }) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        {subject !== undefined ? (
          <div className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Sujet</span>
            <p className="truncate font-medium text-slate-800">{subject || '(sans objet)'}</p>
          </div>
        ) : <span />}
        <div className="ml-3 flex gap-1 rounded-lg border border-slate-200 p-1">
          <button type="button" onClick={() => setDevice('desktop')} title="Aperçu bureau" className={`rounded-md p-1.5 ${device === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-400'}`}><Laptop size={14} /></button>
          <button type="button" onClick={() => setDevice('mobile')} title="Aperçu mobile" className={`rounded-md p-1.5 ${device === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-400'}`}><Smartphone size={14} /></button>
        </div>
      </div>
      <div className="flex justify-center overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4">
        <iframe
          title="Prévisualisation du template"
          srcDoc={html}
          sandbox="allow-same-origin"
          style={{ width: device === 'mobile' ? 375 : '100%', height: 480, maxWidth: '100%' }}
          className="rounded-lg border border-slate-200 bg-white"
        />
      </div>
    </div>
  );
}
