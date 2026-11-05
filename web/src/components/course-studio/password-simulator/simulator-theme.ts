import type { PasswordStrengthLevel } from '../../../lib/password-health/strength/password-strength.types';
import type { RiskLevel } from '../../../lib/password-simulator/time';

/** The colours of the five strength levels (red → green) and of the four risk levels. Never the only signal: each is paired with its wording. */
export const LEVEL_THEME: Record<PasswordStrengthLevel, { bar: string; text: string; chip: string }> = {
  VERY_WEAK: { bar: 'bg-red-500', text: 'text-red-600 dark:text-red-400', chip: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30' },
  WEAK: { bar: 'bg-orange-500', text: 'text-orange-600 dark:text-orange-400', chip: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30' },
  FAIR: { bar: 'bg-yellow-400', text: 'text-yellow-700 dark:text-yellow-300', chip: 'bg-yellow-50 text-yellow-800 ring-yellow-200 dark:bg-yellow-500/15 dark:text-yellow-200 dark:ring-yellow-500/30' },
  STRONG: { bar: 'bg-lime-500', text: 'text-lime-700 dark:text-lime-400', chip: 'bg-lime-50 text-lime-800 ring-lime-200 dark:bg-lime-500/15 dark:text-lime-300 dark:ring-lime-500/30' },
  VERY_STRONG: { bar: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400', chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' },
};

export const RISK_THEME: Record<RiskLevel, { text: string; chip: string }> = {
  critical: { text: 'text-red-600 dark:text-red-400', chip: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30' },
  high: { text: 'text-orange-600 dark:text-orange-400', chip: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30' },
  moderate: { text: 'text-yellow-700 dark:text-yellow-300', chip: 'bg-yellow-50 text-yellow-800 ring-yellow-200 dark:bg-yellow-500/15 dark:text-yellow-200 dark:ring-yellow-500/30' },
  low: { text: 'text-emerald-700 dark:text-emerald-400', chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' },
};
