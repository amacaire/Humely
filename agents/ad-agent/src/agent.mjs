import { normalizeSnapshot, toChunks } from './normalize.mjs';
import { ApiError } from './client.mjs';

export const AGENT_VERSION = '1.2.2';

/**
 * One collection: open a run, collect, send, close. If anything fails after the run opened, Humely is told, so that the failure shows up as a failure and never as an absence of risk.
 * Logs carry counts and codes only: no account name, no secret.
 */
const codeOf = (error) => (error instanceof ApiError ? 'UPLOAD_REFUSED' : /^[A-Z_]{1,60}$/.test(error.code ?? '') ? error.code : 'COLLECTOR_FAILED');

/**
 * The directory is read BEFORE the run is opened (FUN-04): Humely times out a run that stays silent, and reading a large domain can take long. The run then
 * only covers the upload. A collection that fails still shows up as a failed run: one is opened just to say so.
 */
export async function runOnce({ client, collect, log = () => {} }) {
  await client.heartbeat({ agentVersion: AGENT_VERSION });
  let snapshot;
  let chunks;
  try {
    snapshot = normalizeSnapshot(await collect());
    chunks = toChunks(snapshot.users, snapshot.groups);
  } catch (error) {
    const code = codeOf(error);
    log(`collection failed before upload: ${code}${error.detail ? ` (${error.detail})` : ''}`);
    const opened = await client.startRun().catch(() => null);
    if (opened?.runId) await client.fail(opened.runId, code).catch(() => log('could not report the failure to Humely'));
    await client.heartbeat({ agentVersion: AGENT_VERSION, lastError: code }).catch(() => {});
    throw Object.assign(new Error(`collection failed: ${code}`), { code });
  }
  const { runId } = await client.startRun();
  log(`run ${runId} opened`);
  try {
    for (const chunk of chunks) await client.sendChunk(runId, chunk);
    await client.complete(runId, { domain: snapshot.domain, totals: { users: snapshot.users.length, groups: snapshot.groups.length, chunks: chunks.length }, complete: snapshot.complete });
    log(`run ${runId} sent: ${snapshot.users.length} users, ${snapshot.groups.length} groups, ${chunks.length} chunks, complete=${snapshot.complete.users && snapshot.complete.groups}, skipped=${snapshot.skipped.users + snapshot.skipped.groups}`);
    return { runId, users: snapshot.users.length, groups: snapshot.groups.length, chunks: chunks.length, complete: snapshot.complete };
  } catch (error) {
    const code = codeOf(error);
    log(`run ${runId} failed: ${code}`);
    await client.fail(runId, code).catch(() => log('could not report the failure to Humely; the run will time out there'));
    await client.heartbeat({ agentVersion: AGENT_VERSION, lastError: code }).catch(() => {});
    throw Object.assign(new Error(`collection failed: ${code}`), { code });
  }
}
