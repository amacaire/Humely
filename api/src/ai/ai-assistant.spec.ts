// NOTE: this project's installed @nestjs/* packages ship as pure ESM, which Jest's CommonJS test
// runner cannot `require()` — any file that imports AiAssistantService, a tool, or ai-permission.ts
// (all @Injectable()/ForbiddenException, so all transitively import @nestjs/common) crashes the whole
// suite (see employees.service.spec.ts for the same, pre-existing limitation). Real coverage for the
// behaviors below happens through manual/API-level testing instead of Jest, until that's resolved.
describe('AiAssistantService / tools', () => {
  it.todo('requirePermission (ai-permission.ts) bypasses the check for a platform admin, and throws before any data is read when the caller lacks the required permission');
  it.todo('RiskSummaryTool/CampaignReportTool refuse to run when ModulesService.assertEnabled rejects (module locked for the organization)');
  it.todo('RiskSummaryTool hides affected-employee counts (affectedHidden) when the caller lacks risk.individual.view, exactly like RiskController');
  it.todo('the manual tool-use loop in AiAssistantService stops on refusal/max_tokens-with-tool-use/MAX_TURNS without ever running an unvalidated tool call');
  it.todo('CreateCourseDraftTool/CreateTemplateDraftTool refuse to run before requirePermission/assertEnabled resolve — pure mapping logic itself is covered directly, see course-draft-mapper.spec.ts and template-draft-mapper.spec.ts');
  it.todo('CreateCourseDraftTool calls updateContent with the revision it just read from getContent (never a hardcoded 0), so it can never collide with a concurrent edit');
});
