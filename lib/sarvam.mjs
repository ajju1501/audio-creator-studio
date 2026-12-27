// Server-side Sarvam text-to-speech client. Never import this in browser code.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MODEL = 'bulbul:v4-flash';
export const RUPEES_PER_1000_CHARS = 2; // Pay-as-you-go price before GST, December 2026.
const MAX_CHARS = 2500;
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

export const estimateRupees = (chars) => (chars / 1000) * RUPEES_PER_1000_CHARS;

export function buildRequest({ text, language, speaker, pace = 1, pitch = 0, temperature = 0.6, loudness = 0 }) {
  if (!text?.trim()) throw new Error('A line has no text.');
  if ([...text].length > MAX_CHARS) throw new Error(`A line is over ${MAX_CHARS} characters.`);
  if (pace < 0.5 || pace > 2) throw new Error('pace must be between 0.5 and 2.');
  if (pitch < -0.5 || pitch > 0.5) throw new Error('pitch must be between -0.5 and 0.5.');
  return {
    model: MODEL,
    text,
    language_code: language,
    speaker,
    pace,
    pitch,
    temperature,
    ...(loudness ? { loudness } : {}),
    speech_sample_rate: 24000,
    output_audio_codec: 'wav',
  };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Returns { audio, cached }. An identical request is only paid for once. */
export async function speak(line, options = {}) {
  const {
    apiKey = process.env.SARVAM_API_KEY,
    baseUrl = 'https://api.sarvam.ai',
    cacheDir = '.cache/tts',
    retries = 3,
    retryMs = 1000,
  } = options;
  const body = JSON.stringify(buildRequest(line));
  const file = join(cacheDir, `${createHash('sha256').update(body).digest('hex')}.wav`);
  try {
    return { audio: await readFile(file), cached: true };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (!apiKey) throw new Error('SARVAM_API_KEY is missing. Add it to the .env file.');

  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${baseUrl}/text-to-speech`, {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey, 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(60_000),
    });
    if (response.ok) {
      const { audios } = await response.json();
      if (!audios?.[0]) throw new Error('Sarvam returned no audio.');
      const audio = Buffer.from(audios[0], 'base64');
      await mkdir(cacheDir, { recursive: true });
      await writeFile(file, audio);
      return { audio, cached: false };
    }
    const detail = (await response.text()).slice(0, 400);
    if (!RETRYABLE.has(response.status) || attempt >= retries) {
      throw new Error(`Sarvam error ${response.status}: ${detail}`);
    }
    await wait(retryMs * 2 ** attempt);
  }
}
