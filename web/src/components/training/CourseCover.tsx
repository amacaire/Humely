"use client";

import { useState } from 'react';
import { TrainingThumbnail } from './TrainingThumbnail';

/**
 * A course's own cover for the pages a learner sees: the image the organisation chose, in its natural 16:9 (cropped, never stretched), or — without
 * a cover, or if it cannot be loaded — the category banner every course list of the product uses, so a course never shows a broken image. The size
 * comes from the parent (`className`); the ratio is always 16:9.
 */
export function CourseCover({ url, category, className = '' }: { url: string | null; category: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <TrainingThumbnail url={null} category={category ?? ''} className={`aspect-video ${className}`} />;
  return (
    <div className={`aspect-video overflow-hidden bg-slate-100 ring-1 ring-slate-950/5 dark:bg-slate-800 dark:ring-white/10 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the cover chosen by the organisation for this course, served by the API or any https host */}
      <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover" />
    </div>
  );
}
