import { escapeHtml } from './html-sanitizer';

export type TemplateVariables = {
  first_name?: string;
  last_name?: string;
  company_name?: string;
  campaign_name?: string;
};

export const SAMPLE_TEMPLATE_VARIABLES: Required<TemplateVariables> = {
  first_name: 'Alice',
  last_name: 'Martin',
  company_name: 'Votre entreprise',
  campaign_name: "Campagne d'exemple",
};

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;

/**
 * Replaces {{variable}} placeholders with HTML-escaped values. Any variable not present in the
 * provided set (never real secrets — only display names sourced from our own database) is left
 * untouched rather than throwing, so a template referencing an unknown variable degrades gracefully.
 */
export function renderTemplate(content: string, variables: TemplateVariables): string {
  return content.replace(VARIABLE_PATTERN, (match, name: string) => {
    const value = (variables as Record<string, string | undefined>)[name];
    return value !== undefined ? escapeHtml(value) : match;
  });
}
