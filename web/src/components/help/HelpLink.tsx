import Link from 'next/link';
import { CircleHelp } from 'lucide-react';

/** A contextual link to the help centre article that explains the screen it sits on (/help/<slug>). The slugs are those of
 * api/src/knowledge-base/help-center/content.ts — a content test fails if an article a screen points to disappears. */
export function HelpLink({ slug, label = 'Aide' }: { slug: string; label?: string }) {
  return (
    <Link href={`/help/${slug}`} className="inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-400">
      <CircleHelp size={14} aria-hidden />{label}
    </Link>
  );
}
