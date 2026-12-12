import { describe, expect, it } from 'vitest';
import { DEMO_BRAND_PLACEHOLDER, DEMO_RENDERS } from './studio-demo-renders';
import { BLOCK_SETTINGS, clean, fitScale, personalize, personalizeText, signupHref } from './studio-demo';

const p = { company: 'Acme', firstName: 'Lou', color: '#047857', date: '19 décembre 2026' };

describe('studio demonstration', () => {
  it('each e-mail is a real render: one row per block, the brand placeholder and the product variables in it', () => {
    expect(DEMO_RENDERS.length).toBeGreaterThanOrEqual(3);
    for (const r of DEMO_RENDERS) {
      for (const b of r.blocks) expect(r.html).toContain(`id="${b.domId}"`);
      expect(r.html).toContain(DEMO_BRAND_PLACEHOLDER);
      expect(r.html).toMatch(/\{\{company_name\}\}/);
    }
  });

  it('every kind of block shown says what the full editor sets on it', () => {
    for (const r of DEMO_RENDERS) for (const b of r.blocks) expect(BLOCK_SETTINGS[b.type]).toBeTruthy();
  });

  it('puts the visitor’s values in, the colour everywhere, and leaves no variable or placeholder behind', () => {
    for (const r of DEMO_RENDERS) {
      const html = personalize(r.html, p);
      expect(html).not.toMatch(/\{\{/);
      expect(html).not.toContain(DEMO_BRAND_PLACEHOLDER);
      expect(html).toContain('#047857');
      expect(html).toContain('Acme');
      expect(html).not.toMatch(/href="(?!#")/);
    }
  });

  it('never lets what is typed become markup', () => {
    const html = personalize('<p>{{company_name}} · {{first_name}}</p>', { ...p, company: '<img src=x onerror=alert(1)>', firstName: '"><script>x</script>' });
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('tidies and bounds what is typed, with a value when empty', () => {
    expect(clean('   Acme    Corp  ', 40, 'X')).toBe('Acme Corp');
    expect(clean('   ', 40, 'Votre entreprise')).toBe('Votre entreprise');
    expect(clean('x'.repeat(60), 40, 'X')).toHaveLength(40);
  });

  it('fits the e-mail into its room without ever enlarging it', () => {
    expect(fitScale(320, 640)).toBe(0.5);
    expect(fitScale(1200, 640)).toBe(1);
    expect(fitScale(0, 640)).toBe(1);
  });

  it('carries the company to the sign-up form, encoded', () => {
    expect(signupHref('')).toBe('/signup');
    expect(signupHref('  ')).toBe('/signup');
    expect(signupHref('Dupont & Fils')).toBe('/signup?organisation=Dupont%20%26%20Fils');
  });

  it('personalises the subject line', () => {
    expect(personalizeText('{{first_name}}, un document vous a été partagé', p)).toBe('Lou, un document vous a été partagé');
  });
});
