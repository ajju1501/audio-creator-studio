// Every paid call to Sarvam goes through here: spending cap, cache, concurrency, timeouts and retries.
import { buildRequest, estimateRupees } from '../sarvam.mjs';
import { deliver } from '../directions';
import type { DubProgress, DubVoice, Emotion, Language, SubtitleLanguage, Voice } from '../types';
import { cacheKey, readCache, writeCache } from './cache';
import { AppError } from './errors';
import { shared } from './shared';
import { reserveSpend } from './usage';

export const settings = { retries: 3, retryMs: 1000, maxWaitMs: 10_000, concurrency: 8, maxQueue: 200, pdfPollMs: 1000, pdfWaitMs: 90_000 };

const baseUrl = () => process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai';
const STT_RUPEES_PER_SECOND = 0.49 / 60;
const PDF_RUPEES_PER_PAGE = 0.5;
const DICTATE_RUPEES_PER_SECOND = 0.5 / 60;
const TRANSLATE_RUPEES_PER_CHAR = 2 / 1000;
const PRISM_RUPEES_PER_TOKEN = 4 / 1e6;
const CHAT_MODELS = {
  'sarvam-105b': { input: 10 / 1e6, output: 25 / 1e6, reasoning: null },
  gemma4: { input: 35 / 1e6, output: 90 / 1e6, reasoning: 'none' }, // Through Sarvam's Token Factory.
} as const;
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const BUSY = 'The voice service is busy right now. Please try again in a minute.';

export const countChars = (text: string) => [...text].length;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---- Concurrency
const slots = shared('slots', () => ({ active: 0, waiting: [] as (() => void)[] }));
async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (slots.active >= settings.concurrency) {
    if (slots.waiting.length >= settings.maxQueue) throw new AppError(503, BUSY, 60);
    await new Promise<void>((resolve) => slots.waiting.push(resolve)); // The finishing call hands over its slot.
  } else slots.active++;
  try {
    return await work();
  } finally {
    const next = slots.waiting.shift();
    if (next) next();
    else slots.active--;
  }
}

// ---- One HTTP call with retries
/** Thrown when Sarvam may have done the work, so the money set aside is not given back. */
class MaybeBilled extends AppError {}

/** Without a body it is a GET. */
interface Call { path: string; body?: () => BodyInit; json: boolean; timeoutMs: number; refused?: string }

async function request(call: Call): Promise<unknown> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new AppError(503, 'The voice service is not set up yet. The site owner needs to add a Sarvam key.');
  for (let attempt = 0; ; attempt++) {
    let status = 0;
    let retryAfter = 0;
    try {
      const response = await fetch(`${baseUrl()}${call.path}`, {
        method: call.body ? 'POST' : 'GET',
        headers: { 'api-subscription-key': key, ...(call.json ? { 'content-type': 'application/json' } : {}) },
        body: call.body?.(),
        signal: AbortSignal.timeout(call.timeoutMs),
        redirect: 'error', // Never carry the key to another address.
      });
      if (response.ok) return await response.json();
      status = response.status;
      retryAfter = Number(response.headers.get('retry-after')) * 1000 || 0;
      await response.body?.cancel();
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        console.error(`[sarvam] ${call.path} timed out`);
        throw new MaybeBilled(504, 'The voice service took too long to answer. Please try again.');
      }
      if (error instanceof SyntaxError) throw new MaybeBilled(502, 'The voice service sent an answer we could not read. Please try again.');
    }
    if ((status === 0 || RETRYABLE.has(status)) && attempt < settings.retries && retryAfter <= settings.maxWaitMs) {
      const backoff = settings.retryMs * 2 ** attempt * (0.75 + Math.random() / 2);
      await sleep(Math.min(settings.maxWaitMs, Math.max(backoff, retryAfter)));
      continue;
    }
    console.error(`[sarvam] ${call.path} failed with status ${status || 'no connection'}`); // Never the key, script or reply.
    if (status === 402) throw new AppError(503, 'The site has run out of voice credits. The owner needs to top them up.');
    if (status === 401 || status === 403) throw new AppError(503, 'The voice service refused our key. The site owner needs to check it.');
    if (status === 0 || RETRYABLE.has(status)) throw new AppError(503, BUSY, 60);
    throw new AppError(502, call.refused ?? 'The voice service could not handle this text. Try rewording it.');
  }
}

// ---- Cache, sharing of identical calls, and spending
const inFlight = shared('in-flight', () => new Map<string, Promise<Buffer>>());

async function paid(
  key: string,
  visitor: string,
  estimate: number,
  work: () => Promise<{ data: Buffer; rupees: number }>,
  keep = true,
  dubbing = false,
): Promise<Buffer> {
  const cached = keep ? await readCache(key) : null;
  if (cached) return cached;
  const running = inFlight.get(key);
  if (running) return running;
  const job = (async () => {
    const settle = await reserveSpend(visitor, estimate, dubbing);
    try {
      const { data, rupees } = await withSlot(work);
      await settle(rupees);
      if (keep) await writeCache(key, data);
      return data;
    } catch (error) {
      if (!(error instanceof MaybeBilled)) await settle(0);
      throw error;
    }
  })();
  inFlight.set(key, job);
  try {
    return await job;
  } finally {
    inFlight.delete(key);
  }
}

const field = (value: unknown, name: string) =>
  value && typeof value === 'object' ? (value as Record<string, unknown>)[name] : undefined;
const unreadable = () => new MaybeBilled(502, 'The voice service sent an answer we could not read. Please try again.');

// ---- The services
export async function synthesize(text: string, language: Language, voice: Voice, visitor: string, take = 0, emotion?: Emotion): Promise<Buffer> {
  const payload = buildRequest({ text, language, speaker: voice.speaker, ...deliver(voice, emotion) });
  // Only text with numbers needs Sarvam's number reading; other lines sound exactly as in the voice test.
  const body = JSON.stringify(/\p{Nd}/u.test(text) ? { ...payload, enable_preprocessing: true } : payload);
  const rupees = estimateRupees(countChars(text));
  return paid(cacheKey('tts', body, ...(take ? [String(take)] : [])), visitor, rupees, async () => {
    const reply = await request({ path: '/text-to-speech', body: () => body, json: true, timeoutMs: 60_000 });
    const audios = field(reply, 'audios');
    const audio = Buffer.from(Array.isArray(audios) && typeof audios[0] === 'string' ? audios[0] : '', 'base64');
    if (audio.length <= 44 || audio.toString('latin1', 0, 4) !== 'RIFF') throw unreadable();
    return { data: audio, rupees };
  });
}

export async function transcribe(wav: Buffer, seconds: number, language: Language, visitor: string): Promise<string> {
  const rupees = Math.ceil(seconds) * STT_RUPEES_PER_SECOND;
  const data = await paid(cacheKey('stt', language, wav), visitor, rupees, async () => {
    const reply = await request({
      path: '/speech-to-text',
      json: false,
      timeoutMs: 60_000,
      body: () => {
        const form = new FormData();
        form.set('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'line.wav');
        form.set('model', 'saaras:v4');
        form.set('language_code', language);
        form.set('mode', 'transcribe');
        return form;
      },
    });
    const transcript = field(reply, 'transcript');
    if (typeof transcript !== 'string') throw unreadable();
    return { data: Buffer.from(transcript), rupees };
  });
  return data.toString();
}

/** Writes down a story told aloud with Dictate: finished sentences, without the ums and false starts. At most 30 seconds. */
export async function dictate(wav: Buffer, seconds: number, language: Language, visitor: string): Promise<string> {
  const rupees = seconds * DICTATE_RUPEES_PER_SECOND;
  const data = await paid(cacheKey('dictate', language, wav), visitor, rupees, async () => {
    const reply = await request({
      path: '/v2/dictate',
      json: false,
      timeoutMs: 60_000,
      refused: 'This recording could not be read. Try recording it again.',
      body: () => {
        const form = new FormData();
        form.set('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'story.wav');
        form.set('language_code', language === 'od-IN' ? 'or-IN' : language); // Dictate has its own code for Odia.
        return form;
      },
    });
    const text = field(reply, 'text');
    if (typeof text !== 'string') throw unreadable();
    return { data: Buffer.from(text), rupees };
  });
  return data.toString();
}

/** Translates up to 2,000 characters with Sarvam Translate, which also writes languages that have no voices yet. */
export async function translateText(text: string, from: Language, to: SubtitleLanguage, visitor: string): Promise<string> {
  const body = JSON.stringify({ input: text, source_language_code: from, target_language_code: to, model: 'sarvam-translate:v1' });
  const rupees = countChars(text) * TRANSLATE_RUPEES_PER_CHAR;
  const data = await paid(cacheKey('subtitle', body), visitor, rupees, async () => {
    const translated = field(await request({ path: '/translate', body: () => body, json: true, timeoutMs: 30_000 }), 'translated_text');
    if (typeof translated !== 'string' || !translated.trim()) throw unreadable();
    return { data: Buffer.from(translated.trim()), rupees };
  });
  return data.toString();
}

export interface Choice { instructions: string; criteria: Record<string, string> }

/** Asks Sarvam Prism to pick one option per question. It answers with a probability for each option, so unsure answers can be ignored. */
export async function decide(state: string, questions: Record<string, Choice>, visitor: string): Promise<Record<string, { choice: string; probability: number }>> {
  const typed = Object.fromEntries(Object.entries(questions).map(([id, question]) => [id, { type: 'choice', ...question }]));
  const body = JSON.stringify({ model: 'sarvam-prism', state, questions: typed });
  const estimate = countChars(body) * PRISM_RUPEES_PER_TOKEN;
  const data = await paid(cacheKey('prism', body), visitor, estimate, async () => {
    const reply = await request({ path: '/v2/systemone', body: () => body, json: true, timeoutMs: 60_000 });
    const answers = field(reply, 'answers');
    if (!answers || typeof answers !== 'object') throw unreadable();
    const tokens = Number(field(field(reply, 'usage'), 'prompt_tokens') ?? field(field(reply, 'usage'), 'input_tokens'));
    const picked = Object.fromEntries(Object.entries(answers).map(([id, answer]) => {
      const choice = String(field(answer, 'choice') ?? '');
      return [id, { choice, probability: Number(field(field(answer, 'probabilities'), choice)) || 0 }];
    }));
    return { data: Buffer.from(JSON.stringify(picked)), rupees: tokens > 0 ? tokens * PRISM_RUPEES_PER_TOKEN : estimate };
  });
  return JSON.parse(data.toString()) as Record<string, { choice: string; probability: number }>;
}

/** Asks a chat model for JSON in a fixed shape. The text can stop early if it reaches maxTokens. */
export async function askForJson(
  messages: { role: 'system' | 'user'; content: string }[],
  schema: object,
  maxTokens: number,
  temperature: number,
  visitor: string,
  model: keyof typeof CHAT_MODELS = 'sarvam-105b',
): Promise<string> {
  const rates = CHAT_MODELS[model];
  const body = JSON.stringify({
    model,
    messages,
    temperature,
    reasoning_effort: rates.reasoning, // Off: this is copying, sorting and translating, and reasoning is billed as output.
    max_tokens: maxTokens,
    response_format: { type: 'json_schema', json_schema: { name: 'episode', strict: true, schema } },
  });
  // Indian scripts can take about one token per character, so this errs high. The real use replaces it.
  const cost = (input: number, output: number) => input * rates.input + output * rates.output;
  const estimate = cost(countChars(body), maxTokens);
  const data = await paid(cacheKey('chat', body), visitor, estimate, async () => {
    const reply = await request({ path: '/v2/chat/completions', body: () => body, json: true, timeoutMs: 120_000 });
    const choices = field(reply, 'choices');
    const choice = Array.isArray(choices) ? choices[0] : undefined;
    const used = field(reply, 'usage');
    const input = Number(field(used, 'prompt_tokens'));
    const output = Number(field(used, 'completion_tokens'));
    const rupees = input >= 0 && output >= 0 ? cost(input, output) : estimate;
    const content = field(field(choice, 'message'), 'content');
    return { data: Buffer.from(typeof content === 'string' ? content : ''), rupees };
  }, false); // Not kept: a poor answer should not be repeated. The checked episode is kept instead.
  return data.toString();
}

export interface Block { tag: string; text: string }

/** Reads the pages of a PDF with Document AI, in reading order. Sarvam does this as a job that we wait for. */
export async function readPdfBlocks(pdf: Buffer, pages: number, visitor: string): Promise<Block[]> {
  const refused = 'This PDF could not be read. If it has a password, save a copy without one.';
  const data = await paid(cacheKey('pdf', pdf), visitor, pages * PDF_RUPEES_PER_PAGE, async () => {
    const started = await request({
      path: '/doc-ai/v1/job/parse',
      json: false,
      timeoutMs: 30_000,
      refused,
      body: () => {
        const form = new FormData(); // No language: Sarvam then reads any Indian script, and English.
        form.set('file', new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'script.pdf'); // The visitor's file name stays here.
        form.set('output_format', 'md');
        return form;
      },
    });
    const id = field(started, 'job_id');
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) throw unreadable();
    try {
      const ask = (what: string) => request({ path: `/doc-ai/v1/job/${id}/${what}`, json: false, timeoutMs: 15_000 });
      const deadline = Date.now() + settings.pdfWaitMs;
      let job: unknown;
      for (;;) {
        await sleep(settings.pdfPollMs);
        job = await ask('status');
        const status = field(job, 'status');
        if (status === 'completed' || status === 'partially_completed') break;
        if (status === 'failed' || status === 'rejected') throw new AppError(422, refused);
        if (Date.now() > deadline) throw new MaybeBilled(504, 'Reading this PDF took too long. Please try again.');
      }
      const documents = field(await ask('results'), 'documents');
      const list = (value: unknown) => (Array.isArray(value) ? value : []) as unknown[];
      const blocks = list(documents).flatMap((d) => list(field(d, 'pages'))).flatMap((page) =>
        list(field(page, 'blocks'))
          .sort((a, b) => Number(field(a, 'reading_order')) - Number(field(b, 'reading_order')))
          .map((block) => ({ tag: String(field(block, 'layout_tag') ?? ''), text: String(field(block, 'text') ?? '') })));
      const read = Number(field(field(job, 'usage'), 'pages_total'));
      return { data: Buffer.from(JSON.stringify(blocks)), rupees: (read > 0 ? read : pages) * PDF_RUPEES_PER_PAGE };
    } catch (error) {
      if (error instanceof AppError && error.status !== 422 && !(error instanceof MaybeBilled)) throw new MaybeBilled(error.status, error.message, error.retryAfter);
      throw error;
    }
  });
  return JSON.parse(data.toString()) as Block[];
}

// ---- Dubbing, the service behind Sarvam's Content Studio
const DUB_RUPEES_PER_SECOND = 40 / 60;
const DUB_PATH = '/dubbing/jobs';
const dubCode = (language: Language) => (language === 'od-IN' ? 'or-IN' : language); // Dubbing has its own code for Odia.
const jobIdOf = (value: unknown) => (typeof value === 'string' && /^[\w-]{1,100}$/.test(value) ? value : null);

export interface DubOrder { from: Language | 'auto'; to: Language; voice: DubVoice }

/** Starts dubbing and returns the job's id. The money is set aside by the measured length, never by what the visitor says. */
export async function startDub(wav: Buffer, seconds: number, { from, to, voice }: DubOrder, visitor: string): Promise<string> {
  const rupees = Math.ceil(seconds) * DUB_RUPEES_PER_SECOND;
  const id = await paid(cacheKey('dub', wav, from, to, voice), visitor, rupees, async () => {
    const order = JSON.stringify({
      src_lang: from === 'auto' ? from : dubCode(from), target_langs: [dubCode(to)], export_options: ['audio', 'srt'],
      voice_cloning: false, voice_id: voice, num_speakers: 1, // Never a copy of the speaker's own voice.
      editor_flow: false, job_name: 'clip',
    });
    const data = field(await request({ path: DUB_PATH, body: () => order, json: true, timeoutMs: 30_000, refused: 'This clip could not be dubbed. Try another language or voice.' }), 'data');
    const job = jobIdOf(field(data, 'job_id'));
    const address = field(data, 'upload_url');
    if (!job || typeof address !== 'string') throw new AppError(502, 'The dubbing service sent an answer we could not read. Please try again.');
    const sent = await fetch(address, { // A signed address for this one file. Our key must not go there.
      method: 'PUT', headers: { 'content-type': 'audio/wav', 'x-ms-blob-type': 'BlockBlob' }, body: new Uint8Array(wav), signal: AbortSignal.timeout(60_000), redirect: 'error',
    }).catch(() => null);
    await sent?.body?.cancel();
    if (!sent?.ok) throw new AppError(502, 'The sound could not be sent for dubbing. Please try again.'); // Not started, so not billed.
    try {
      await request({ path: `${DUB_PATH}/${job}/start`, body: () => '{}', json: true, timeoutMs: 30_000 });
    } catch (error) {
      if (error instanceof AppError && error.status !== 502 && !(error instanceof MaybeBilled)) throw new MaybeBilled(error.status, error.message, error.retryAfter); // It may have started.
      throw error;
    }
    return { data: Buffer.from(job), rupees };
  }, true, true);
  return id.toString();
}

const exportsOf = async (job: string) => {
  const list = field(field(await request({ path: `${DUB_PATH}/${job}/export-status?limit=20`, json: false, timeoutMs: 15_000 }), 'data'), 'exports');
  return (Array.isArray(list) ? list : []) as unknown[];
};

export async function dubStatus(job: string): Promise<DubProgress> {
  const data = field(await request({ path: `${DUB_PATH}/${job}/live-status`, json: false, timeoutMs: 15_000 }), 'data');
  const status = field(data, 'status');
  if (status === 'failed' || status === 'deleted') throw new AppError(422, 'This clip could not be dubbed. It works best when one person speaks clearly.');
  const progress = Math.max(0, Math.min(100, Number(field(data, 'progress')) || 0));
  if (status !== 'completed' && status !== 'partial_failure') return { ready: false, progress };
  const audio = (await exportsOf(job)).filter((item) => field(item, 'export_type') === 'audio').map((item) => field(item, 'status'));
  if (audio.includes('failed') && !audio.includes('completed')) throw new AppError(422, 'The dubbed sound could not be made. Please try another voice.');
  return { ready: audio.includes('completed'), progress };
}

/** The finished sound or subtitles, passed on as it arrives because hosts limit the size of a reply that is sent whole. */
export async function dubResult(job: string, kind: 'audio' | 'srt'): Promise<ReadableStream<Uint8Array>> {
  const done = (await exportsOf(job)).find((item) => field(item, 'export_type') === kind && field(item, 'status') === 'completed');
  const address = field(done, 'download_url');
  if (typeof address !== 'string') throw new AppError(404, kind === 'srt' ? 'The subtitles are not ready yet. Try again in a moment.' : 'The dubbed sound is not ready yet. Try again in a moment.');
  const file = await fetch(address, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!file?.ok || !file.body) throw new AppError(502, 'The dubbed file could not be fetched. Please try again.');
  return file.body;
}
