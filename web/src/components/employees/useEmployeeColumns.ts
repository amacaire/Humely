"use client";

import { useCallback, useEffect, useState } from 'react';
import { tx } from '../../lib/i18n';

/** Columns the person can show or hide. The defaults keep the table about the work (who, where, training); the rest is one click away. */
export type OptionalColumn = 'groups' | 'jobTitle' | 'company' | 'password' | 'badges' | 'added';
export const COLUMN_LABELS: Record<OptionalColumn, string> = { groups: tx('Groupes'), jobTitle: tx('Fonction'), company: tx('Entreprise'), password: tx('Mot de passe saisi'), badges: tx('Badges'), added: tx('Date d’ajout') };
export const DEFAULT_COLUMNS: Record<OptionalColumn, boolean> = { groups: true, jobTitle: false, company: false, password: false, badges: false, added: false };
const KEY = 'humely:employees:columns';

/** A saved choice, read defensively: anything unexpected falls back to the defaults. */
export function readColumns(raw: string | null): Record<OptionalColumn, boolean> {
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_COLUMNS;
    return Object.fromEntries((Object.keys(DEFAULT_COLUMNS) as OptionalColumn[]).map((k) => [k, typeof parsed[k] === 'boolean' ? parsed[k] : DEFAULT_COLUMNS[k]])) as Record<OptionalColumn, boolean>;
  } catch {
    return DEFAULT_COLUMNS;
  }
}

export function useEmployeeColumns() {
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);
  useEffect(() => {
    const id = requestAnimationFrame(() => { try { setColumns(readColumns(window.localStorage.getItem(KEY))); } catch { /* storage unavailable: defaults */ } });
    return () => cancelAnimationFrame(id);
  }, []);
  const toggle = useCallback((column: OptionalColumn) => {
    setColumns((current) => {
      const next = { ...current, [column]: !current[column] };
      try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable: kept for this visit only */ }
      return next;
    });
  }, []);
  return { columns, toggle };
}
