import { normalizeSnapshot, toChunks } from './normalize.mjs';
import { ApiError } from './client.mjs';

export const AGENT_VERSION = '1.0.0';

/**
 * One collection: open a run, collect, send, close. If anything fails after the run opened, Humely is told, so that the failure shows up as a failure and never as an absence of risk.
 * Logs carry counts and codes only: no account name, no secret.
 */
export async function runOnce({ client, collect, log = () => {} }) {
  await client.heartbeat({ agentVersion: AGENT_VERSION });
  const { runId } = await client.startRun();
  log(`run ${runId} opened`);
  try {
    const raw = await collect();
    const snapshot = normalizeSnapshot(raw);
    const chunks = toChunks(snapshot.users, snapshot.groups);
    for (const chunk of chunks) await client.sendChunk(runId, chunk);
    await client.complete(runId, { domain: snapshot.domain, totals: { users: snapshot.users.length, groups: snapshot.groups.length, chunks: chunks.length }, complete: snapshot.complete });
    log(`run ${runId} sent: ${snapshot.users.length} users, ${snapshot.groups.length} groups, ${chunks.length} chunks, complete=${snapshot.complete.users && snapshot.complete.groups}, skipped=${snapshot.skipped.users + snapshot.skipped.groups}`);
    return { runId, users: snapshot.users.length, groups: snapshot.groups.length, chunks: chunks.length, complete: snapshot.complete };
  } catch (error) {
    const code = error instanceof ApiError ? 'UPLOAD_REFUSED' : /^[A-Z_]{1,60}$/.test(error.code ?? '') ? error.code : 'COLLECTOR_FAILED';
    log(`run ${runId} failed: ${code}`);
    await client.fail(runId, code).catch(() => log('could not report the failure to Humely; the run will time out there'));
    await client.heartbeat({ agentVersion: AGENT_VERSION, lastError: code }).catch(() => {});
    throw Object.assign(new Error(`collection failed: ${code}`), { code });
  }
}
