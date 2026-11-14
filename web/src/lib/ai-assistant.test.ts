import { beforeEach, describe, expect, it, vi } from 'vitest';

const stream = vi.hoisted(() => ({ events: [] as unknown[], lastOptions: undefined as RequestInit | undefined }));
vi.mock('./api', async () => {
  class HttpError extends Error {
    constructor(message: string, public status: number) { super(message); }
  }
  return {
    HttpError,
    apiFetch: vi.fn(),
    apiUpload: vi.fn(),
    apiStream: async function* (_path: string, options: RequestInit) { stream.lastOptions = options; for (const event of stream.events) yield event; },
  };
});

import { generateCourse, type GeneratedCourse } from './ai-assistant';

const course = { title: 'T', description: '', objectives: [], sections: [], sources: {}, ambiguities: [], itemCount: 0 } as GeneratedCourse;
const input = { topic: 'Les faux RIB', audience: 'les comptables', level: 'INTERMEDIATE' as const, minutes: 15 };

describe('generateCourse', () => {
  beforeEach(() => { stream.events = []; stream.lastOptions = undefined; });

  it('reports each stage as the server announces it, then returns the proposal', async () => {
    stream.events = [{ type: 'step', step: 'writing' }, { type: 'step', step: 'checking' }, { type: 'result', result: course }];
    const steps: string[] = [];
    await expect(generateCourse(input, undefined, { onStep: (s) => steps.push(s) })).resolves.toBe(course);
    expect(steps).toEqual(['writing', 'checking']);
  });

  it('sends the subject, public, level and duration — and the document when there is one — as one multipart body', async () => {
    stream.events = [{ type: 'result', result: course }];
    const file = new File(['%PDF-1.4'], 'politique.pdf', { type: 'application/pdf' });
    await generateCourse(input, file);
    const body = stream.lastOptions?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('topic')).toBe('Les faux RIB');
    expect(body.get('audience')).toBe('les comptables');
    expect(body.get('level')).toBe('INTERMEDIATE');
    expect(body.get('minutes')).toBe('15');
    expect((body.get('document') as File).name).toBe('politique.pdf');
  });

  it('sends no document field when there is none', async () => {
    stream.events = [{ type: 'result', result: course }];
    await generateCourse(input, undefined);
    expect((stream.lastOptions?.body as FormData).has('document')).toBe(false);
  });

  it('rejects with the server\'s own message and status when the stream carries an error', async () => {
    stream.events = [{ type: 'step', step: 'writing' }, { type: 'error', status: 503, message: 'L’assistant est momentanément indisponible.' }];
    await expect(generateCourse(input, undefined)).rejects.toMatchObject({ message: 'L’assistant est momentanément indisponible.', status: 503 });
  });

  it('rejects when the stream ends without any result', async () => {
    stream.events = [{ type: 'step', step: 'writing' }];
    await expect(generateCourse(input, undefined)).rejects.toThrow(/interrompue/);
  });
});
