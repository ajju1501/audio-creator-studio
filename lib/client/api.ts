// The only place in the browser that talks to the server.
import type { AnalyzeRequest, CheckResult, Dictated, DubProgress, DubRequest, Episode, Language, ShapeRequest, SpeakRequest, SubtitlesRequest, TranslateRequest, UnderstandRequest, Understood } from '../types';
import type { Pack } from '../samples';
import { isEpisode } from './project';

const OFFLINE = 'Could not reach the server. Check your internet connection and try again.';
const UNEXPECTED = 'The server sent a reply this page could not read. Try again.';

async function send(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { method: 'POST', ...init });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new Error(OFFLINE);
  }
  if (response.ok) return response;
  const body: unknown = await response.json().catch(() => null);
  const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : '';
  throw new Error(message || `Something went wrong on the server (error ${response.status}). Try again.`);
}

const asJson = (body: unknown, signal?: AbortSignal): RequestInit =>
  ({ headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });

async function episodeFrom(response: Response): Promise<Episode> {
  const body: unknown = await response.json().catch(() => null);
  if (!isEpisode(body)) throw new Error(UNEXPECTED);
  return body;
}

export async function understand(request: UnderstandRequest, signal?: AbortSignal): Promise<Understood> {
  const body = (await (await send('/api/understand', asJson(request, signal))).json().catch(() => null)) as Understood | null;
  if (typeof body?.script !== 'string' || !body.script || typeof body.leftOut !== 'number') throw new Error(UNEXPECTED);
  return body;
}

export const analyze = async (request: AnalyzeRequest, signal?: AbortSignal) =>
  episodeFrom(await send('/api/analyze', asJson(request, signal)));

/** The ready-made voices and translations of a sample story. These are plain files, so they cost nothing. */
export async function samplePack(id: string, signal?: AbortSignal): Promise<Pack> {
  const response = await fetch(`/samples/${id}.json`, { signal });
  if (!response.ok) throw new Error(UNEXPECTED);
  return (await response.json()) as Pack;
}

export async function sampleClip(file: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(`/samples/${file}`, { signal });
  if (!response.ok) throw new Error(UNEXPECTED);
  return response.arrayBuffer();
}

export const translate = async (request: TranslateRequest, signal?: AbortSignal) =>
  episodeFrom(await send('/api/translate', asJson(request, signal)));

export async function speak(request: SpeakRequest, signal?: AbortSignal): Promise<ArrayBuffer> {
  const audio = await (await send('/api/speak', asJson(request, signal))).arrayBuffer();
  if (audio.byteLength < 100) throw new Error('The voice came back empty. Try this line again.');
  return audio;
}

/** The text of a PDF, read from its pages by Sarvam Document AI. */
export async function readPdf(file: Blob, signal?: AbortSignal): Promise<string> {
  const form = new FormData();
  form.set('file', file, 'script.pdf');
  const body: unknown = await (await send('/api/pdf', { body: form, signal })).json().catch(() => null);
  if (!body || typeof body !== 'object' || !('text' in body) || typeof body.text !== 'string') throw new Error(UNEXPECTED);
  return body.text;
}

export async function check(audio: ArrayBuffer, text: string, language: Language, signal?: AbortSignal): Promise<CheckResult> {
  const form = new FormData();
  form.set('audio', new Blob([audio], { type: 'audio/wav' }), 'line.wav');
  form.set('text', text);
  form.set('language', language);
  const body = (await (await send('/api/check', { body: form, signal })).json().catch(() => null)) as CheckResult | null;
  if (typeof body?.ok !== 'boolean' || typeof body.transcript !== 'string' || !Array.isArray(body.missing)) throw new Error(UNEXPECTED);
  return body;
}

/** The words told in one piece of a recording, written down by Sarvam Dictate. */
export async function dictate(piece: Blob, language: Language, signal?: AbortSignal): Promise<string> {
  const form = new FormData();
  form.set('audio', piece, 'story.wav');
  form.set('language', language);
  const body = (await (await send('/api/dictate', { body: form, signal })).json().catch(() => null)) as Dictated | null;
  if (typeof body?.text !== 'string') throw new Error(UNEXPECTED);
  return body.text;
}

export async function shape(request: ShapeRequest, signal?: AbortSignal): Promise<string> {
  const body = (await (await send('/api/shape', asJson(request, signal))).json().catch(() => null)) as { script?: unknown } | null;
  if (typeof body?.script !== 'string' || !body.script) throw new Error(UNEXPECTED);
  return body.script;
}

export async function subtitles(request: SubtitlesRequest, signal?: AbortSignal): Promise<string[]> {
  const body = (await (await send('/api/subtitles', asJson(request, signal))).json().catch(() => null)) as { lines?: unknown } | null;
  if (!Array.isArray(body?.lines) || body.lines.length !== request.lines.length) throw new Error(UNEXPECTED);
  return body.lines as string[];
}

export async function startDub({ audio, ...rest }: DubRequest, signal?: AbortSignal): Promise<string> {
  const form = new FormData();
  form.set('audio', audio, 'clip.wav');
  for (const [name, value] of Object.entries(rest)) form.set(name, value);
  const body = (await (await send('/api/dub', { body: form, signal })).json().catch(() => null)) as { ticket?: unknown } | null;
  if (typeof body?.ticket !== 'string') throw new Error(UNEXPECTED);
  return body.ticket;
}

export async function dubStatus(ticket: string, signal?: AbortSignal): Promise<DubProgress> {
  const body = (await (await send('/api/dub/status', asJson({ ticket }, signal))).json().catch(() => null)) as DubProgress | null;
  if (typeof body?.ready !== 'boolean' || typeof body.progress !== 'number') throw new Error(UNEXPECTED);
  return body;
}

export const dubResult = (ticket: string, kind: 'audio' | 'srt', signal?: AbortSignal) => send('/api/dub/result', asJson({ ticket, kind }, signal));
