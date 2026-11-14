"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { HttpError } from '../../lib/api';
import { generateCourse, type GeneratedCourse, type GenerationInput, type GenerationStep } from '../../lib/ai-assistant';

export type GenerationState =
  | { phase: 'idle' }
  /** `steps`: the stages the server has announced so far, in order — nothing is shown that has not really started. */
  | { phase: 'running'; steps: GenerationStep[] }
  | { phase: 'done'; result: GeneratedCourse }
  | { phase: 'error'; message: string };

export function generationErrorMessage(cause: unknown): string {
  if (cause instanceof HttpError) return cause.message;
  return 'La génération a échoué. Réessayez dans un instant.';
}

/**
 * One AI generation at a time: a second `start` while one runs is ignored (a double click never pays twice), leaving the page cancels the request, and an
 * error leaves the author's inputs untouched in the caller (they only press the button again).
 */
export function useCourseGeneration() {
  const [state, setState] = useState<GenerationState>({ phase: 'idle' });
  const running = useRef(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const start = useCallback(async (input: GenerationInput, document?: File) => {
    if (running.current) return;
    running.current = true;
    const abort = new AbortController();
    controller.current = abort;
    setState({ phase: 'running', steps: [] });
    try {
      const result = await generateCourse(input, document, {
        signal: abort.signal,
        onStep: (step) => setState((current) => (current.phase === 'running' ? { phase: 'running', steps: [...current.steps, step] } : current)),
      });
      setState({ phase: 'done', result });
    } catch (cause) {
      if (abort.signal.aborted) setState({ phase: 'idle' });
      else setState({ phase: 'error', message: generationErrorMessage(cause) });
    } finally {
      running.current = false;
    }
  }, []);

  const cancel = useCallback(() => controller.current?.abort(), []);
  const reset = useCallback(() => setState({ phase: 'idle' }), []);
  return { state, start, cancel, reset };
}
