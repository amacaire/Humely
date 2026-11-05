"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api';
import { analyzeLocal, analyzePassword } from './password-health.service';
import { trackPasswordHealth, type PasswordHealthEvent } from './password-health-analytics';
import type { PasswordHealthResult, PasswordHealthStatus } from './password-health.types';
import type { PasswordStrength } from './strength/password-strength.types';

const COOLDOWN_MS = 1500;
const send = (path: string, body: Record<string, string>) => apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
const track = (event: PasswordHealthEvent) => trackPasswordHealth(event, send);

/**
 * State machine of the page. It deliberately NEVER holds the password: the field is an uncontrolled input; the value is
 * read from the DOM only at the moment of analysis and passed straight to the engine. State only ever contains
 * password-free results.
 */
export function usePasswordHealth(options: { hibpEnabled: boolean; analyticsEnabled: boolean }) {
  const [status, setStatus] = useState<PasswordHealthStatus>('idle');
  const [live, setLive] = useState<PasswordStrength | null>(null);
  const [result, setResult] = useState<PasswordHealthResult | null>(null);
  const [localOnly, setLocalOnly] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const lastRun = useRef(0);
  const liveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emit = useCallback((event: PasswordHealthEvent) => { if (options.analyticsEnabled) track(event); }, [options.analyticsEnabled]);

  const cancel = useCallback(() => { controller.current?.abort(); controller.current = null; }, []);
  useEffect(() => () => { cancel(); if (liveTimer.current) clearTimeout(liveTimer.current); }, [cancel]);

  /** Local, offline live feedback while typing. NO network request is ever made from here. */
  const onInput = useCallback((value: string) => {
    if (liveTimer.current) clearTimeout(liveTimer.current);
    setResult(null);
    setStatus((s) => (s === 'analyzing' || s === 'checking' ? s : 'idle'));
    if (!value) { setLive(null); return; }
    liveTimer.current = setTimeout(() => { void analyzeLocal(value).then(setLive).catch(() => setLive(null)); }, 150);
  }, []);

  const analyze = useCallback(async (password: string) => {
    if (!password) return;
    if (status === 'analyzing' || status === 'checking') return; // one active analysis at most
    if (Date.now() - lastRun.current < COOLDOWN_MS) return; // short UX cooldown
    lastRun.current = Date.now();
    cancel();
    const abort = new AbortController();
    controller.current = abort;
    setResult(null);
    setStatus('analyzing');
    emit({ type: 'password_health_analysis_started' });
    try {
      const checkExposure = options.hibpEnabled && !localOnly;
      const next = await analyzePassword(password, { checkExposure, signal: abort.signal, onPhase: (p) => setStatus(p) });
      if (abort.signal.aborted) return;
      setResult(next);
      setStatus(next.exposure.status === 'UNAVAILABLE' ? 'hibp_unavailable' : 'success');
      emit({ type: 'password_health_analysis_completed', strengthLevel: next.strength.level, exposure: next.exposure.status });
    } catch {
      if (abort.signal.aborted) return;
      setStatus('error');
      emit({ type: 'password_health_analysis_failed' });
    } finally {
      if (controller.current === abort) controller.current = null;
    }
  }, [status, options.hibpEnabled, localOnly, cancel, emit]);

  /** Clears the result, aborts a pending request and resets the machine. (The input field itself is cleared by the caller.) */
  const reset = useCallback(() => {
    cancel();
    if (liveTimer.current) clearTimeout(liveTimer.current);
    setResult(null); setLive(null); setStatus('idle');
  }, [cancel]);

  return { status, live, result, localOnly, setLocalOnly, onInput, analyze, reset, emit };
}
