// Links from the Risk module (« Créer un programme de formation », « Inclure dans un programme ») open the existing training-programme dialog
// pre-filled: /programs?create=1&preset=<behaviour>[&employee=<id> | &group=<id>&group=<id>…]. Nothing is created here — the person still reviews and saves. Pure, so it is tested alone.

export type ProgramPreset = { name: string; description: string; riskFocus: boolean; employeeIds: string[]; /** The audience is these groups (every member), not « people at risk ». */ groupIds: string[] };

/** More groups than this in a link is a link someone made by hand: the audience stays editable in the dialog anyway. */
export const MAX_PRESET_GROUPS = 50;

const BEHAVIOR_PRESETS: Record<string, { name: string; description: string }> = {
  recognize: { name: 'Accompagnement : reconnaître les leurres', description: 'Formations pour apprendre à repérer les messages de phishing avant de cliquer.' },
  credentials: { name: 'Accompagnement : protéger ses identifiants', description: 'Formations pour ne jamais saisir ses identifiants sur une page douteuse.' },
  report: { name: 'Accompagnement : signaler les menaces', description: 'Formations pour prendre le réflexe de signaler un message suspect.' },
};

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Null when the link carries no known preset. A person's id is only kept when it has the shape of an id; the audience is then that one person, not « people at risk ».
 * Groups work the same way: ids of the right shape only, each once, and the audience is those groups — a collective action on a team, so no « people at risk » filter.
 * A person wins over groups when a link carries both (it is the narrower audience).
 */
export function presetFromQuery(params: { get(name: string): string | null; getAll?(name: string): string[] }): ProgramPreset | null {
  const preset = BEHAVIOR_PRESETS[params.get('preset') ?? ''];
  if (!preset) return null;
  const employee = params.get('employee');
  const employeeIds = employee && ID_PATTERN.test(employee) ? [employee] : [];
  const groupIds = employeeIds.length ? [] : [...new Set((params.getAll?.('group') ?? []).filter((id) => ID_PATTERN.test(id)))].slice(0, MAX_PRESET_GROUPS);
  return { ...preset, riskFocus: employeeIds.length === 0 && groupIds.length === 0, employeeIds, groupIds };
}
