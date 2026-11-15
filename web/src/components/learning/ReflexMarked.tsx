import type { Part } from '../../lib/learning-reflexes';

/** Text where some characters are emphasised: bold + underlined as well as tinted, so the difference never relies on colour alone. */
export function Marked({ parts }: { parts: Part[] }) {
  return (
    <>
      {parts.map((part, index) =>
        typeof part === 'string' ? (
          <span key={index}>{part}</span>
        ) : (
          <mark key={index} className="rounded-sm bg-amber-200 px-px font-bold text-slate-950 underline decoration-2 underline-offset-4 dark:bg-amber-300">{part.mark}</mark>
        ),
      )}
    </>
  );
}
