'use client';

import { AlertTriangle } from 'lucide-react';
import { useRef, useState } from 'react';
import { BODY_MAX, EMAIL_TOKENS, insertAtCaret, SUBJECT_MAX, unknownTokens } from '../../lib/course-email';
import { useT } from '../../lib/i18n';
import type { CourseEmailSettings, CourseEmailVariant } from '../../lib/training-settings';
import { focusRing, textButton } from '../ui/button-styles';
import { inputClass } from '../ui/FormField';

type FieldName = 'subject' | 'body';
const KEYS = {
  invitation: { subject: 'invitationSubject', body: 'invitationBody' },
  reminder: { subject: 'reminderSubject', body: 'reminderBody' },
} as const;

/** Discreet count of what is left, amber near the limit (the words say it too). */
function Counter({ id, length, max }: { id: string; length: number; max: number }) {
  const t = useT();
  const near = length >= max - Math.max(10, Math.round(max * 0.08));
  return <span id={id} aria-live={near ? 'polite' : 'off'} className={`shrink-0 whitespace-nowrap text-xs tabular-nums ${near ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}`}>{length >= max ? t('{count} / {max} : limite atteinte', { count: length, max }) : `${length} / ${max}`}</span>;
}

/**
 * The two texts of one e-mail — its subject and its message — with the variables the server knows, as buttons that drop them where the caret is (in whichever of the two
 * fields was used last). An empty field means Humely's own text, and says so. A `{{marker}}` the server would not replace is pointed out, not silently left in.
 */
export function MessageFields({ variant, settings, onChange, disabled, errors }: {
  variant: CourseEmailVariant;
  settings: CourseEmailSettings;
  onChange: (patch: Partial<CourseEmailSettings>) => void;
  disabled?: boolean;
  errors: Partial<Record<'subject' | 'body', string>>;
}) {
  const t = useT();
  const keys = KEYS[variant];
  const subject = settings[keys.subject] ?? '';
  const body = settings[keys.body] ?? '';
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [last, setLast] = useState<FieldName>('body');
  const [note, setNote] = useState('');

  const placeholders = variant === 'invitation'
    ? { subject: t('Inscription au cours : « {{course_name}} »'), body: t('Bonjour {{first_name}},\n\n{{company_name}} vous invite à suivre la formation « {{course_name}} ».') }
    : { subject: t('Rappel : formation « {{course_name}} » à terminer'), body: t('Bonjour {{first_name}},\n\nVotre formation « {{course_name}} » est toujours à terminer.') };

  const insert = (token: string, label: string) => {
    const field = last;
    const el = field === 'subject' ? subjectRef.current : bodyRef.current;
    const value = field === 'subject' ? subject : body;
    const max = field === 'subject' ? SUBJECT_MAX : BODY_MAX;
    const result = insertAtCaret(value, el?.selectionStart ?? value.length, el?.selectionEnd ?? value.length, token, max);
    if (!result) { setNote(t('Limite de caractères atteinte : la variable n’a pas été ajoutée.')); return; }
    setNote(t('Variable « {label} » ajoutée {where}.', { label, where: field === 'subject' ? t('à l’objet') : t('au message') }));
    onChange({ [keys[field]]: result.value } as Partial<CourseEmailSettings>);
    window.requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(result.caret, result.caret); });
  };

  const unknown = { subject: unknownTokens(subject), body: unknownTokens(body) };
  const unknownNote = (list: string[]) => list.length > 0 && (
    <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium leading-5 text-amber-800 dark:text-amber-300"><AlertTriangle size={13} aria-hidden className="mt-0.5 shrink-0" />{t('{count, plural, one {« {list} » n’est pas une variable connue : elle serait envoyée telle quelle.} other {« {list} » ne sont pas des variables connues : elles seraient envoyées telles quelles.}}', { count: list.length, list: list.join(', ') })}</p>
  );
  const reset = (field: FieldName) => !disabled && (field === 'subject' ? subject : body) !== '' && (
    <button type="button" onClick={() => onChange({ [keys[field]]: null } as Partial<CourseEmailSettings>)} className={`${textButton} min-h-8 -mr-2 py-0 text-xs`}>{t('Utiliser le texte Humely')}</button>
  );

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor={`msg-${variant}-subject`} className="text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Objet')}</label>
          {reset('subject')}
        </div>
        <input
          ref={subjectRef}
          id={`msg-${variant}-subject`}
          type="text"
          value={subject}
          disabled={disabled}
          maxLength={SUBJECT_MAX + 50}
          onFocus={() => setLast('subject')}
          onChange={(e) => onChange({ [keys.subject]: e.target.value || null } as Partial<CourseEmailSettings>)}
          placeholder={placeholders.subject}
          aria-invalid={Boolean(errors.subject)}
          aria-describedby={`msg-${variant}-subject-hint`}
          className={inputClass({ invalid: Boolean(errors.subject) })}
        />
        <div id={`msg-${variant}-subject-hint`} className="mt-1.5 flex items-start justify-between gap-3">
          <p className={`text-xs leading-5 ${errors.subject ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'}`} role={errors.subject ? 'alert' : undefined}>{errors.subject ?? t('Laissé vide, l’objet Humely est utilisé.')}</p>
          <Counter id={`msg-${variant}-subject-count`} length={subject.length} max={SUBJECT_MAX} />
        </div>
        {unknownNote(unknown.subject)}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor={`msg-${variant}-body`} className="text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Message')}</label>
          {reset('body')}
        </div>
        <textarea
          ref={bodyRef}
          id={`msg-${variant}-body`}
          rows={8}
          value={body}
          disabled={disabled}
          onFocus={() => setLast('body')}
          onChange={(e) => onChange({ [keys.body]: e.target.value || null } as Partial<CourseEmailSettings>)}
          placeholder={placeholders.body}
          aria-invalid={Boolean(errors.body)}
          aria-describedby={`msg-${variant}-body-hint`}
          className={`${inputClass({ invalid: Boolean(errors.body) })} h-auto min-h-48 resize-y py-2.5 leading-6`}
        />
        <div id={`msg-${variant}-body-hint`} className="mt-1.5 flex items-start justify-between gap-3">
          <p className={`text-xs leading-5 ${errors.body ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'}`} role={errors.body ? 'alert' : undefined}>{errors.body ?? t('Laissé vide, le message Humely est utilisé. Le texte s’ajoute à la mise en page Humely : bouton, logo et lien restent en place.')}</p>
          <Counter id={`msg-${variant}-body-count`} length={body.length} max={BODY_MAX} />
        </div>
        {unknownNote(unknown.body)}
      </div>

      <div role="group" aria-label={t('Variables')}>
        <p className="mb-2 text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Insérer une variable')} <span className="font-normal text-slate-600 dark:text-slate-400">· {last === 'subject' ? t('dans l’objet') : t('dans le message')}</span></p>
        <div className="flex flex-wrap gap-2">
          {EMAIL_TOKENS.map((item) => (
            <button
              key={item.token}
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(item.token, t(item.label))}
              title={item.example ? t('Remplacée par exemple par « {example} »', { example: item.example }) : t('Remplacée par le nom de votre organisation')}
              className={`inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 hover:border-violet-300 hover:bg-violet-50/50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-violet-500/10 ${focusRing}`}
            >
              <span className="font-medium">{t(item.label)}</span>
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">{item.token}</code>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Utilisables dans l’objet comme dans le message. Seules ces trois variables sont remplacées.')}</p>
        <span role="status" aria-live="polite" className="sr-only">{note}</span>
      </div>
    </div>
  );
}
