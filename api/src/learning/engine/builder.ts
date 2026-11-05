import { analyzeScenario, archetypeFor, senderDomain } from './analyzer';
import { dominantFlagType, prioritizeFlags } from './adapt';
import { applyMarks, parseBody } from './body';
import { CATALOGS, type Catalog } from './content';
import { requiredFlagsToExplore } from './completion';
import { curatedQuiz, curatedRedFlags } from './curated';
import type { Archetype, FlagsSource, MomentInput, QuizAnswerKey, QuizQuestionPublic, RedFlag, ReportingMethod, TeachableMoment } from './types';

function genericFlags(catalog: Catalog): RedFlag[] {
  const generic = (id: string, type: RedFlag['type'], key: keyof Catalog['flags'], severity: RedFlag['severity']): RedFlag => {
    const copy = catalog.flags[key];
    return { id, type, label: copy.label, description: '', explanation: copy.explanation, recommendedBehavior: copy.behavior, severity, target: { field: 'none' }, source: 'ANALYSIS' };
  };
  return [
    generic('sender-1', 'SENDER', 'SENDER', 'MEDIUM'),
    generic('domain-1', 'DOMAIN', 'DOMAIN_GENERIC', 'MEDIUM'),
    generic('link-1', 'LINK', 'LINK', 'MEDIUM'),
    generic('urgency-1', 'URGENCY', 'URGENCY', 'MEDIUM'),
    generic('request-1', 'REQUEST', 'REQUEST_VALIDATE', 'MEDIUM'),
    generic('context-1', 'CONTEXT', 'CONTEXT', 'LOW'),
  ];
}

function buildQuiz(catalog: Catalog, archetype: Archetype): { public: QuizQuestionPublic[]; keys: QuizAnswerKey[] } {
  const q = catalog.quiz;
  return {
    public: [
      { id: 'first-check', kind: 'single', stem: q.firstCheck.stem, options: q.firstCheck.options },
      { id: 'situation', kind: 'single', stem: q.situational[archetype], options: q.situationalOptions },
      { id: 'transfer', kind: 'multiple', stem: q.transfer.stem, options: q.transfer.options },
    ],
    keys: [
      { questionId: 'first-check', correct: [1], explanationCorrect: q.firstCheck.ok, explanationIncorrect: q.firstCheck.ko },
      { questionId: 'situation', correct: [1], explanationCorrect: q.situationalOk, explanationIncorrect: q.situationalKo },
      { questionId: 'transfer', correct: [0, 1, 2, 3], explanationCorrect: q.transfer.ok, explanationIncorrect: q.transfer.ko },
    ],
  };
}

function reportingStep(catalog: Catalog, method: ReportingMethod | null, contact: string | null): string {
  const base = catalog.actions.report[method ?? 'DEFAULT'];
  return contact ? `${base} (${contact})` : base;
}

/**
 * Pure: (real scenario data + what the person did + org settings + locale) → the whole learning experience.
 * Quiz answers are returned separately (`keys`) so the caller can keep them server-side.
 */
export function buildTeachableMoment(input: MomentInput): { moment: TeachableMoment; keys: QuizAnswerKey[] } {
  const catalog = CATALOGS[input.locale];
  const s = input.scenario;
  const settings = input.settings ?? {};
  const archetype = s.hasScenario ? archetypeFor(s.category) : 'GENERIC';

  const parsed = parseBody(s.bodyHtml, { firstName: input.firstName, lastName: input.lastName, companyName: input.organizationName, campaignName: input.campaignName, campaignDate: input.campaignDate, linkPlaceholder: catalog.linkPlaceholder });
  const hasMessage = Boolean(s.hasScenario && (s.subject?.trim() || parsed.text));
  const firstLink = parsed.paragraphs.flat().find((seg) => seg.kind === 'link');

  const curated = input.curated && input.curated.locale === input.locale ? input.curated : null;
  const flagsSource: FlagsSource = curated ? 'curated' : !hasMessage ? 'generic' : s.authorRedFlags?.some((f) => f.trim()) ? 'author' : 'detected';
  let flags: RedFlag[] = curated
    ? curatedRedFlags(curated)
    : hasMessage
    ? analyzeScenario(
        { senderName: s.senderName, senderEmail: s.senderEmail, subject: s.subject, bodyText: parsed.text, category: s.category, hasLink: parsed.hasLink, linkText: firstLink?.text ?? null, linkTextIsPlaceholder: firstLink?.text === catalog.linkPlaceholder, hasLandingPage: s.hasLandingPage, personalized: parsed.personalized, authorRedFlags: s.authorRedFlags },
        catalog,
      )
    : genericFlags(catalog);
  flags = prioritizeFlags(flags, input.previousDominantTypes).map((f) => (f.source === 'ANALYSIS' && !f.risk ? { ...f, risk: catalog.risks[f.type] } : f));

  // A hotspot must point at something real: body phrases are anchored, or the flag is un-anchored ("none").
  const bodyMarks = flags.filter((f) => f.target.field === 'body' && f.target.text).map((f) => ({ flagId: f.id, text: f.target.text! }));
  const marked = applyMarks(parsed.paragraphs, bodyMarks);
  flags = flags.map((f) => (f.target.field === 'body' && !marked.anchored.has(f.id) ? { ...f, target: { field: 'none' as const } } : f));
  const linkFlag = flags.find((f) => f.type === 'LINK' && f.target.field === 'link');
  const paragraphs = marked.paragraphs.map((p) => p.map((seg) => (seg.kind === 'link' && linkFlag ? { ...seg, flagId: linkFlag.id } : seg)));

  const analysisFlags = flags.filter((f) => f.source === 'ANALYSIS');
  const hasUrgency = analysisFlags.some((f) => f.type === 'URGENCY');
  const label = s.senderName?.trim() || s.name?.trim() || s.category?.trim() || null;
  const t = catalog.timeline;
  const opened = input.path === 'CLICKED' || input.path === 'CREDENTIAL';

  const timeline: Array<{ title: string }> = [{ title: t.receive }];
  if (hasMessage && label) timeline.push({ title: t.familiar(label) });
  if (input.path === 'DETECTED') {
    timeline.push({ title: t.detectedNotice }, { title: t.detectedReport });
  } else {
    if (hasMessage && hasUrgency) timeline.push({ title: t.urgency });
    if (opened) timeline.push({ title: t.open });
    if (opened && s.hasLandingPage) timeline.push({ title: t.loginPage });
    timeline.push({ title: t.reveal });
  }

  const quiz = curated ? curatedQuiz(curated) : buildQuiz(catalog, archetype);
  const top = analysisFlags.find((f) => f.type !== 'CONTEXT') ?? analysisFlags[0];
  const recurring = top ? (input.previousDominantTypes ?? []).includes(top.type) : false;
  const insight = input.path === 'DETECTED' ? catalog.insight.detected : top && hasMessage ? (recurring ? catalog.insight.recurring(top.label) : catalog.insight.focus(top.label)) : catalog.insight.none;

  const behaviors = [...new Set(analysisFlags.filter((f) => f.type !== 'CONTEXT' && f.type !== 'DESTINATION').map((f) => f.recommendedBehavior))];
  const learned = curated ? curated.takeaways.slice(0, 3) : [...behaviors.slice(0, 3), ...catalog.learnedFallback].slice(0, 3);

  const reporting = { method: settings.reportingMethod ?? null, contact: input.securityContact || settings.securityTeamContact || null, instructions: settings.reportInstructions ?? null };
  const path = catalog.paths[input.path];

  const moment: TeachableMoment = {
    contentVersion: curated ? `PHISHING_${curated.key}_V${curated.version}` : `PHISHING_${hasMessage ? archetype : 'GENERIC'}_V1`,
    locale: input.locale,
    archetype,
    path: input.path,
    brand: { organizationName: input.organizationName, primaryColor: settings.primaryColor ?? null },
    reveal: { title: catalog.reveal.title, body: catalog.reveal.body(input.organizationName), reassurance: catalog.kept[input.strength ?? 'none'], transition: catalog.reveal.transition, lead: catalog.reveal.lead, cta: catalog.reveal.cta },
    pathMessage: { title: path.title, lead: path.lead, notice: path.notice, followUp: input.reportedAfterFailure && input.path !== 'DETECTED' ? catalog.reportedAfter : null },
    returning: input.returning === true,
    flagsSource,
    transparencyNote: settings.transparencyNote?.trim() || catalog.transparency(input.organizationName),
    scenario: {
      present: hasMessage,
      senderName: hasMessage ? s.senderName?.trim() || null : null,
      senderEmail: hasMessage ? s.senderEmail?.trim() || null : null,
      senderDomain: hasMessage ? senderDomain(s.senderEmail) : null,
      subject: hasMessage ? s.subject?.trim() || null : null,
      body: hasMessage ? paragraphs : [],
      category: s.category ?? null,
      difficulty: s.difficulty ?? null,
      hasLandingPage: s.hasLandingPage,
    },
    timeline,
    learningObjectives: curated ? curated.learningObjectives : catalog.objectives[archetype],
    redFlags: flags,
    minFlagsToExplore: requiredFlagsToExplore(flags.length),
    attackerGoal: curated?.attackerGoal ?? catalog.attackerGoal,
    fiveQuestions: catalog.fiveQuestions,
    reflex: catalog.reflex,
    quiz: quiz.public,
    actions: { title: catalog.actions.title, steps: [...(curated ? curated.correctBehavior : catalog.actions.base), reportingStep(catalog, reporting.method, reporting.contact)], reporting },
    insight,
    learned,
    deepDive: catalog.deepDive,
    glossary: catalog.glossary,
    completionMessage: catalog.completion,
    retestMessage: catalog.retest,
    ...(curated ? { recommendation: curated.recommendation } : {}),
  };
  return { moment, keys: quiz.keys };
}

export { dominantFlagType };
