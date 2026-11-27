import { escapeHtml, renderCourseInviteEmail, type CourseInviteData } from './course-invite-email';

const base: CourseInviteData = { orgName: 'Acme Corp', firstName: 'Alice', courseTitle: 'Charte informatique', category: 'Sécurité générale', description: 'Comprendre la charte.', durationMinutes: 10, difficulty: 'BEGINNER', questionCount: 5, url: 'https://app.humely.io/cours/abc_DEF-123' };

describe('renderCourseInviteEmail', () => {
  const mail = renderCourseInviteEmail(base);

  it('addresses the person, names the organization and the course, and carries the link as button AND as visible text', () => {
    expect(mail.subject).toBe('Acme Corp · Formation à suivre : « Charte informatique »');
    expect(mail.html).toContain('Bonjour Alice,');
    expect(mail.html).toContain('Acme Corp');
    expect(mail.html).toContain('Charte informatique');
    expect(mail.html).toContain('href="https://app.humely.io/cours/abc_DEF-123"');
    expect(mail.html.match(/https:\/\/app\.humely\.io\/cours\/abc_DEF-123/g)!.length).toBeGreaterThanOrEqual(3); // button, printed link, its label
    expect(mail.html).toContain('10 min  ·  Niveau débutant  ·  5 questions');
  });

  it('is beyond reproach for people trained against phishing: no image, no tracking pixel, no script, a "legitimate e-mail" box', () => {
    // The only image is Humely's logo, EMBEDDED in the message (cid:) — never a remote address a server could log.
    expect([...mail.html.matchAll(/<img[^>]*src="([^"]*)"/gi)].map((m) => m[1])).toEqual(['cid:humely-logo@humely']);
    expect(mail.html).not.toMatch(/<script/i);
    expect(mail.html).not.toMatch(/<iframe/i);
    expect(mail.html).toContain('Comment savoir que cet e-mail est légitime');
    expect(mail.html).toContain('Ne cliquez pas');
    expect(mail.html).toContain('Aucun suivi de lecture');
  });

  it('has a plain-text alternative with the same link and the same warning', () => {
    expect(mail.text).toContain('https://app.humely.io/cours/abc_DEF-123');
    expect(mail.text).toContain('Bonjour Alice,');
    expect(mail.text).toContain('Ne cliquez pas');
    expect(mail.text).not.toContain('<');
  });
});

describe('renderCourseInviteEmail — untrusted values', () => {
  it('escapes every inserted value (HTML injection through a course title, an organization or a first name)', () => {
    const evil = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const mail = renderCourseInviteEmail({ ...base, orgName: evil, firstName: evil, courseTitle: evil, category: evil, description: evil });
    expect(mail.html).not.toContain('<script>alert(1)');
    expect(mail.html).not.toMatch(/<img src=x/i);
    expect(mail.html).toContain('&lt;script&gt;');
  });

  it('cannot inject a header through the subject', () => {
    const mail = renderCourseInviteEmail({ ...base, courseTitle: 'Titre\r\nBcc: attaquant@evil.test' });
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });

  it('refuses a link that is not plain http(s) — no javascript:, no data:, no quote breaking out of the attribute', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'https://x.test/"onmouseover="alert(1)', 'ftp://x.test/a', '']) {
      expect(() => renderCourseInviteEmail({ ...base, url })).toThrow();
    }
  });

  it('truncates a very long description instead of blowing up the layout', () => {
    const mail = renderCourseInviteEmail({ ...base, description: 'mot '.repeat(500) });
    expect(mail.html).toContain('…');
    expect(mail.html.length).toBeLessThan(12_000);
  });
});

describe('renderCourseInviteEmail — optional parts', () => {
  it('degrades gracefully without a first name, category, description or meta', () => {
    const mail = renderCourseInviteEmail({ orgName: 'Acme', firstName: '', courseTitle: 'T', url: 'http://localhost:3000/cours/x' });
    expect(mail.html).toContain('Bonjour,');
    expect(mail.text).toContain('Bonjour,');
    expect(mail.text).not.toContain('Catégorie');
  });
  it('pluralizes questions', () => {
    expect(renderCourseInviteEmail({ ...base, questionCount: 1 }).html).toContain('1 question<');
  });

  it('says nothing about "Mon espace" when no portal link is given (no invented URL)', () => {
    const mail = renderCourseInviteEmail(base);
    expect(mail.html).not.toContain('espace personnel');
    expect(mail.text).not.toContain('espace personnel');
  });

  it('includes "Mon espace" as a secondary link, in both HTML and text, when a portal link is given', () => {
    const mail = renderCourseInviteEmail({ ...base, portalUrl: 'https://app.humely.io/mon-espace' });
    expect(mail.html).toContain('href="https://app.humely.io/mon-espace"');
    expect(mail.html).toContain('espace personnel');
    expect(mail.text).toContain('https://app.humely.io/mon-espace');
  });

  it('validates the portal link exactly like the course link — not a second, weaker check', () => {
    expect(() => renderCourseInviteEmail({ ...base, portalUrl: 'javascript:alert(1)' })).toThrow();
  });
});

describe('escapeHtml', () => {
  it('escapes the five dangerous characters', () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });
});

describe('renderCourseInviteEmail reminders', () => {
  const base = { orgName: 'Acme', firstName: 'Alex', courseTitle: 'Comprendre le MFA', url: 'https://app.example.com/cours/abc' };

  it('marks a reminder in its subject and preheader, with the same link', () => {
    const { subject, html, text } = renderCourseInviteEmail({ ...base, reminder: true });
    expect(subject.startsWith('Rappel')).toBe(true);
    expect(html).toContain('Rappel : votre formation');
    expect(text).toContain('https://app.example.com/cours/abc');
  });

  it('leaves a first invitation unchanged', () => {
    expect(renderCourseInviteEmail(base).subject.startsWith('Rappel')).toBe(false);
  });
});

describe('renderCourseInviteEmail — course e-mail customization (training/engine/settings.ts)', () => {
  it('uses the custom subject instead of the computed one, truncated the same way', () => {
    const mail = renderCourseInviteEmail({ ...base, customSubject: 'Inscription : Charte informatique' });
    expect(mail.subject).toBe('Inscription : Charte informatique');
  });

  it('replaces only the explanatory paragraph with the custom body, keeping the layout, button and security box', () => {
    const mail = renderCourseInviteEmail({ ...base, customBody: 'Un message personnalisé.\n\nUn second paragraphe.' });
    expect(mail.html).toContain('Un message personnalisé.');
    expect(mail.html).toContain('Un second paragraphe.');
    expect(mail.html).not.toContain('vous propose de suivre une formation de sensibilisation');
    expect(mail.html).toContain('Comment savoir que cet e-mail est légitime');
    expect(mail.html).toContain('Commencer la formation');
    expect(mail.text).toContain('Un message personnalisé.');
  });

  it('escapes a custom body exactly like every other untrusted field', () => {
    const mail = renderCourseInviteEmail({ ...base, customBody: '<script>alert(1)</script>' });
    expect(mail.html).not.toContain('<script>alert(1)');
    expect(mail.html).toContain('&lt;script&gt;');
  });

  it('falls back to the default subject/body when customSubject/customBody are null (the "default theme" case)', () => {
    const mail = renderCourseInviteEmail({ ...base, customSubject: null, customBody: null });
    expect(mail.subject).toBe(renderCourseInviteEmail(base).subject);
    expect(mail.html).toContain('vous propose de suivre une formation de sensibilisation');
  });
});
