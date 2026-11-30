'use client';

import { useId, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ExternalLink, Info } from 'lucide-react';
import { tx, useT } from '../../lib/i18n';
import { TENANT_ID_LENGTH, type DomainCheck, type TenantIdCheck } from '../../lib/directory-connect';
import type { DirectoryProvider } from './directory-providers';

const COPY: Record<DirectoryProvider, { label: string; hint: string; placeholder: string; findTitle: string; find: string[]; portalLabel: string; portalUrl: string; tip?: string }> = {
  microsoft: {
    label: tx('Identifiant de votre annuaire Microsoft'),
    hint: tx('L’identifiant unique de votre organisation chez Microsoft (tenant ID). Ce n’est ni une adresse e-mail, ni un mot de passe.'),
    placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    findTitle: tx('Où trouver cet identifiant ?'),
    find: [
      tx('Connectez-vous au centre d’administration Microsoft Entra avec un compte administrateur.'),
      tx('Ouvrez Identité, puis Vue d’ensemble.'),
      tx('Copiez la valeur « ID de locataire » (aussi appelée tenant ID ou ID de l’annuaire) et collez-la ici.'),
    ],
    portalLabel: tx('Ouvrir le centre d’administration Entra'),
    portalUrl: 'https://entra.microsoft.com',
  },
  google: {
    label: tx('Domaine principal de votre Google Workspace'),
    hint: tx('Le nom de domaine de votre entreprise, par exemple entreprise.fr. Ce n’est pas une adresse e-mail.'),
    placeholder: 'entreprise.fr',
    findTitle: tx('Où trouver ce domaine ?'),
    find: [
      tx('Ouvrez la console d’administration Google avec un compte administrateur.'),
      tx('Allez dans Compte, puis Domaines, puis Gérer les domaines.'),
      tx('Repérez le domaine principal : c’est celui de vos adresses e-mail professionnelles.'),
    ],
    portalLabel: tx('Ouvrir la console d’administration Google'),
    portalUrl: 'https://admin.google.com/ac/domains/manage',
    tip: tx('Sur la page Google, laissez cochée la case « Afficher les utilisateurs de votre domaine » : sans elle, Humely ne peut pas lire l’annuaire.'),
  },
};

/**
 * The field the whole journey hangs on, for the tenant id (Microsoft) or the primary domain (Google). It says what is asked and what it is not,
 * recognises a valid value at once (a check mark and a sentence), does not scold while the value is still being typed, names the usual confusions
 * (a mail address, a domain instead of the identifier) and explains where to find the value, on demand. The validity is always told in words,
 * never by colour alone, and read out by a screen reader.
 */
export function DirectoryIdentifierField({ provider, value, onChange, tenantCheck, domainCheck, showErrors, disabled, onSubmit, autoFocus, inputRef, onLeave, attempted }: {
  provider: DirectoryProvider;
  value: string;
  onChange: (value: string) => void;
  tenantCheck: TenantIdCheck;
  domainCheck: DomainCheck;
  /** The field was left, or the person tried to continue: only then is a wrong value called wrong. */
  showErrors: boolean;
  disabled?: boolean;
  onSubmit: () => void;
  autoFocus?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  onLeave?: () => void;
  /** « Continuer » was pressed: an empty field is then a missing answer, not a field not yet reached. */
  attempted?: boolean;
}) {
  const t = useT();
  const id = useId();
  const [helpOpen, setHelpOpen] = useState(false);
  const copy = COPY[provider];

  const check = provider === 'microsoft' ? tenantCheck : domainCheck;
  const valid = check.state === 'valid';
  const tooLong = provider === 'microsoft' && tenantCheck.state === 'invalid' && value.trim().length >= TENANT_ID_LENGTH;
  const missing = check.state === 'empty' && Boolean(attempted);
  const wrong = missing || !valid && check.state !== 'empty' && check.state !== 'partial' && (showErrors || tooLong || check.state === 'email');

  let message: string | null = null;
  let suggestion: string | null = null;
  if (missing) message = provider === 'microsoft' ? t('Collez l’identifiant de votre annuaire pour continuer.') : t('Indiquez le domaine de votre Google Workspace pour continuer.');
  else if (valid) message = provider === 'microsoft' ? t('Identifiant reconnu') : t('Domaine reconnu : {domain}', { domain: (check as { value: string }).value });
  else if (provider === 'microsoft' && tenantCheck.state === 'partial') message = t('{count} sur {total} caractères', { count: tenantCheck.length, total: TENANT_ID_LENGTH });
  else if (wrong) {
    if (check.state === 'email') message = provider === 'microsoft' ? t('Ceci ressemble à une adresse e-mail. Il faut l’identifiant de l’annuaire, une suite de lettres et de chiffres séparés par des tirets.') : t('Ceci ressemble à une adresse e-mail. Indiquez seulement le domaine, la partie après le @.');
    else if (check.state === 'domain') message = t('Ceci ressemble à un nom de domaine. Humely a besoin de l’identifiant de l’annuaire, une suite de lettres et de chiffres séparés par des tirets.');
    else message = provider === 'microsoft' ? t('Ce format n’est pas celui d’un identifiant Microsoft : 8-4-4-4-12 lettres et chiffres, par exemple 0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0.') : t('Saisissez un nom de domaine, par exemple entreprise.fr.');
    if (provider === 'google' && domainCheck.state === 'email') suggestion = domainCheck.suggestion;
  }
  const error = wrong && !valid;
  const statusId = `${id}-status`;

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t(copy.label)}</label>
      <p id={`${id}-hint`} className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t(copy.hint)}</p>
      <div className="relative mt-2.5">
        <input
          id={id}
          ref={inputRef}
          data-autofocus={autoFocus ? '' : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onLeave}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onSubmit(); } }}
          placeholder={copy.placeholder}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode={provider === 'google' ? 'url' : 'text'}
          aria-invalid={error}
          aria-describedby={`${id}-hint ${statusId}`}
          className={`h-12 w-full rounded-xl border bg-white pl-4 pr-11 font-mono text-sm text-slate-950 outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-slate-400 focus:ring-4 disabled:bg-slate-50 disabled:text-slate-500 motion-reduce:transition-none dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800 ${error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : valid ? 'border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500/15' : 'border-slate-300 focus:border-violet-500 focus:ring-violet-500/15 dark:border-slate-700'}`}
        />
        <span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2">
          {valid && <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />}
          {error && <AlertCircle size={18} className="text-rose-600 dark:text-rose-400" />}
        </span>
      </div>
      <p id={statusId} role={error ? 'alert' : 'status'} aria-live={error ? 'assertive' : 'polite'} className={`mt-2 min-h-5 text-[13px] leading-5 ${error ? 'font-medium text-rose-700 dark:text-rose-300' : valid ? 'font-medium text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}`}>
        {message}
        {suggestion && <> <button type="button" onClick={() => onChange(suggestion!)} className="font-semibold underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-rose-500">{t('Utiliser {domain}', { domain: suggestion })}</button></>}
      </p>

      {copy.tip && (
        <p className="mt-2 flex gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><Info size={15} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t(copy.tip)}</p>
      )}

      <div className="mt-3">
        <button type="button" aria-expanded={helpOpen} aria-controls={`${id}-help`} onClick={() => setHelpOpen((open) => !open)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[13px] font-semibold text-violet-700 outline-none hover:text-violet-900 sm:min-h-9 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:text-violet-200">
          {t(copy.findTitle)}
          <ChevronDown size={15} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${helpOpen ? 'rotate-180' : ''}`} />
        </button>
        {helpOpen && (
          <div id={`${id}-help`} className="pt-fade mt-1.5 border-l-2 border-violet-200 pl-4 dark:border-violet-500/40">
            <ol className="list-decimal space-y-1.5 pl-4 text-[13px] leading-5 text-slate-700 marker:font-semibold marker:text-slate-500 dark:text-slate-300">
              {copy.find.map((step) => <li key={step}>{t(step)}</li>)}
            </ol>
            <a href={copy.portalUrl} target="_blank" rel="noreferrer" className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
              {t(copy.portalLabel)} <ExternalLink size={13} aria-hidden /><span className="sr-only">{t('(s’ouvre dans un nouvel onglet)')}</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
