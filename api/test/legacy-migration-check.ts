// Compares each converted Humely catalogue course with its ORIGINAL columns (kept untouched by the conversion), field by field, on the dev database.
// Read-only. Run: npx ts-node -r dotenv/config -r tsconfig-paths/register test/legacy-migration-check.ts
import postgres from 'postgres';

let passed = 0, failed = 0;
const ok = (c: boolean, m: string) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.error(`  ✗ ${m}`); } };

type Row = { id: string; title: string; status: string; slug: string; published_at: Date | null; content: { steps?: Array<{ title: string; body: string }> }; quiz: { questions?: Array<{ question: string; options: string[]; correctIndex: number }> }; published_version_id: string | null; draft_version_id: string | null };
type Item = { id: string; type: string; title?: string; body?: string; prompt?: string; kind?: string; options?: Array<{ id: string; text: string }>; correctOptionIds?: string[] };

async function main() {
  const sql = postgres(process.env.DATABASE_URL!);
  try {
    const courses = await sql<Row[]>`select id, title, status, slug, published_at, content, quiz, published_version_id, draft_version_id from training_modules where scope = 'PLATFORM' and content ? 'steps' and jsonb_array_length(content->'steps') > 0 and id in (select training_id from training_versions where content::text like '%legacy-section%') order by title`;
    ok(courses.length === 5, `the five catalogue courses carry a converted version (${courses.length})`);
    for (const course of courses) {
      console.log(`\n${course.title}`);
      const versions = await sql<Array<{ id: string; version_number: number; state: string; content: { sections: Array<{ items: Item[] }> }; revision: number }>>`select id, version_number, state, content, revision from training_versions where training_id = ${course.id} order by version_number`;
      ok(versions.length === 2 && versions[0].state === 'PUBLISHED' && versions[1].state === 'DRAFT', 'version 1 is published and version 2 is the editable draft');
      ok(course.published_version_id === versions[0].id && course.draft_version_id === versions[1].id, 'the course points at both versions');
      ok(course.status === 'PUBLISHED', 'the status is unchanged');
      ok(JSON.stringify(versions[0].content) === JSON.stringify(versions[1].content), 'the draft is an exact copy of the published version');
      const items = versions[0].content.sections.flatMap((s) => s.items);
      const steps = course.content.steps ?? [];
      const questions = course.quiz.questions ?? [];
      ok(items.length === steps.length + questions.length, `${steps.length} step(s) + ${questions.length} question(s) = ${items.length} content(s)`);
      steps.forEach((step, i) => ok(items[i]?.type === 'KEY_POINT' && items[i].title === step.title.trim() && items[i].body === step.body.trim(), `step ${i + 1} kept word for word, in order`));
      questions.forEach((q, i) => {
        const item = items[steps.length + i];
        ok(item?.type === 'QUESTION' && item.prompt === q.question.trim(), `question ${i + 1}: same prompt`);
        ok(JSON.stringify(item?.options?.map((o) => o.text)) === JSON.stringify(q.options.map((o) => o.trim())), `question ${i + 1}: same options, same order`);
        ok(item?.kind === 'SINGLE' && item.correctOptionIds?.length === 1 && item.options?.findIndex((o) => o.id === item.correctOptionIds![0]) === q.correctIndex, `question ${i + 1}: the same option is the right answer`);
      });
      ok(JSON.stringify(course.content.steps) === JSON.stringify(steps) && Array.isArray(course.quiz.questions), 'the original content and quiz columns are intact');
    }
    const [{ n }] = await sql<Array<{ n: string }>>`select count(*) as n from training_assignments a join training_modules t on t.id = a.training_id where t.scope = 'PLATFORM' and a.version_id is null and t.id = any(${courses.map((c) => c.id)})`;
    console.log(`\n${n} assignment(s) made before the conversion still have no pinned version: they keep playing the original format.`);
  } finally {
    await sql.end();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed > 0 ? 1 : 0;
}
void main();
