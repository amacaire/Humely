/** The heading of a section of a settings page, outside its panel: what it is and, in one sentence, what it is for. */
export function SectionHead({ id, title, description }: { id: string; title: string; description?: string }) {
  return (
    <div className="mb-4">
      <h2 id={id} className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
      {description && <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>}
    </div>
  );
}
