import { currentLocale, getLanguage } from './i18n';

const formatters = new Map<string, Intl.DateTimeFormat>();

/** A date in the current interface language (French by default), from cached `Intl` formatters. */
export function formatDateIn(date: Date | number, options: Intl.DateTimeFormatOptions, locale: string = currentLocale()): string {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, formatter);
  }
  return formatter.format(date);
}

/** "64 %" in French, "64%" in English: a number already formatted, followed by the percent sign the language writes. */
export function withPercent(value: string | number): string {
  return getLanguage() === 'en' ? `${value}%` : `${value} %`;
}

/** "12,3" in French, "12.3" in English. */
export function decimal(value: number, digits = 1): string {
  const text = value.toFixed(digits);
  return getLanguage() === 'en' ? text : text.replace('.', ',');
}
