"use client";

import { Check, Circle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadEngine, MAX_ANALYSED_LENGTH, toEstimate, type Zxcvbn } from '../../lib/password-health/strength/password-strength.service';
import type { PasswordStrengthLevel } from '../../lib/password-health/strength/password-strength.types';
import { analyzePassword } from '../../lib/password-simulator/analysis';
import { useT } from '../../lib/i18n';

const TONE: Record<PasswordStrengthLevel, string> = { VERY_WEAK: 'text-red-700 dark:text-red-300', WEAK: 'text-orange-700 dark:text-orange-300', FAIR: 'text-amber-700 dark:text-amber-300', STRONG: 'text-green-700 dark:text-green-300', VERY_STRONG: 'text-emerald-700 dark:text-emerald-300' };
const BARS: Record<PasswordStrengthLevel, number> = { VERY_WEAK: 1, WEAK: 2, FAIR: 3, STRONG: 4, VERY_STRONG: 5 };
const BAR_COLOR: Record<PasswordStrengthLevel, string> = { VERY_WEAK: 'bg-red-500', WEAK: 'bg-orange-500', FAIR: 'bg-amber-500', STRONG: 'bg-green-600', VERY_STRONG: 'bg-emerald-700' };

/**
 * Under the sign-up password: first the ONE rule the API enforces (SignupDto: at least `min` characters), checked as it is typed; then, separately and
 * labelled as such, an indicative estimate from the same local engine as the public password tester (zxcvbn-ts, lib/password-simulator). The estimate
 * never blocks the form and never calls a password « secure »: it says how fast it could be guessed. The engine is loaded only once the field is used,
 * and runs in the browser — the password goes nowhere.
 */
export function PasswordGuidance({ password, min, active }: { password: string; min: number; active: boolean }) {
  const t = useT();
  const [engine, setEngine] = useState<Zxcvbn | null>(null);
  const [estimate, setEstimate] = useState<{ level: PasswordStrengthLevel; common: boolean } | null>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (!active || asked.current) return;
    asked.current = true;
    loadEngine('interactive').then((e) => setEngine(() => e), () => undefined);
  }, [active]);

  useEffect(() => {
    if (!engine || password.length < min) return;
    const timer = window.setTimeout(() => {
      try {
        const value = password.normalize('NFC');
        const a = analyzePassword(value, toEstimate(engine(value.slice(0, MAX_ANALYSED_LENGTH))));
        setEstimate({ level: a.level, common: a.findings.commonPassword || a.findings.knownExpression });
      } catch { setEstimate(null); }
    }, 160);
    return () => window.clearTimeout(timer);
  }, [engine, password, min]);

  const met = password.length >= min;
  const shown = met && estimate;
  const label: Record<PasswordStrengthLevel, string> = { VERY_WEAK: t('très faible'), WEAK: t('faible'), FAIR: t('moyenne'), STRONG: t('forte'), VERY_STRONG: t('très forte') };
  const advice: Record<PasswordStrengthLevel, string> = {
    VERY_WEAK: t('Il se devinerait presque aussitôt : allongez-le, ou assemblez quelques mots sans lien.'),
    WEAK: t('Il se devinerait vite : allongez-le, ou assemblez quelques mots sans lien.'),
    FAIR: t('Correct, mais plus long, il serait nettement plus difficile à deviner.'),
    STRONG: t('Difficile à deviner. Utilisez-le pour Humely seulement.'),
    VERY_STRONG: t('Très difficile à deviner. Utilisez-le pour Humely seulement.'),
  };

  return (
    <div className="space-y-2">
      <p className={`flex items-center gap-2 transition-colors ${met ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
        {met ? <Check size={15} strokeWidth={2.5} aria-hidden /> : <Circle size={13} aria-hidden className="text-slate-400" />}
        {t('Au moins {min} caractères', { min })}<span className="sr-only">{met ? t(' : respecté') : t(' : pas encore')}</span>
      </p>
      {shown && (
        <div className="motion-safe:animate-[login-in_220ms_ease-out_both]">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid w-24 shrink-0 grid-cols-5 gap-[3px]">
              {[1, 2, 3, 4, 5].map((i) => <span key={i} className={`h-1.5 rounded-full ${i <= BARS[estimate.level] ? BAR_COLOR[estimate.level] : 'bg-ink/10 dark:bg-white/15'}`} />)}
            </span>
            <span>{t('Robustesse estimée :')} <span className={`font-semibold ${TONE[estimate.level]}`}>{label[estimate.level]}</span></span>
          </div>
          <p className="mt-1 text-slate-500 dark:text-slate-400">{estimate.common ? t('Il figure parmi les mots de passe les plus utilisés : choisissez-en un autre.') : advice[estimate.level]} {t('Simple conseil, calculé dans votre navigateur.')}</p>
        </div>
      )}
    </div>
  );
}
