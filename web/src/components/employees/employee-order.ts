const KEY = 'humely:employees:order';

/** The list the person is browsing (ids in order + the list's own URL, filters included), kept for previous/next and "back to the list". */
export function saveEmployeeOrder(ids: string[], listUrl: string) {
  try { window.sessionStorage.setItem(KEY, JSON.stringify({ ids, listUrl })); } catch { /* private mode: previous/next simply stay hidden */ }
}

export function readEmployeeOrder(): { ids: string[]; listUrl: string } | null {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as { ids?: unknown; listUrl?: unknown } | null;
    if (!raw || !Array.isArray(raw.ids) || typeof raw.listUrl !== 'string' || !raw.listUrl.startsWith('/employees')) return null;
    return { ids: raw.ids.filter((i): i is string => typeof i === 'string'), listUrl: raw.listUrl };
  } catch {
    return null;
  }
}
