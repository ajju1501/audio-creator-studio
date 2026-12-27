import { ticketFor } from '../../../lib/server/dub';
import { AppError } from '../../../lib/server/errors';
import { readForm, route } from '../../../lib/server/http';
import { startDub } from '../../../lib/server/sarvam';
import { asLanguage } from '../../../lib/server/validate';
import { readWav, writeWav } from '../../../lib/server/wav';
import { DUB_SECONDS, DUB_VOICES } from '../../../lib/types';
import type { DubVoice } from '../../../lib/types';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = route('dub', async (request, visitor) => {
  const form = await readForm(request, 4_400_000); // Just under the 4.5 MB some hosts allow.
  const audio = form.get('audio');
  if (!(audio instanceof Blob)) throw new AppError(400, 'Please attach the sound of your video.');
  const to = asLanguage(form.get('to'));
  const from = form.get('from') === 'auto' ? 'auto' : asLanguage(form.get('from'));
  if (from === to) throw new AppError(400, 'The video is already in this language. Please choose another one.');
  const voice = form.get('voice');
  if (typeof voice !== 'string' || !Object.hasOwn(DUB_VOICES, voice)) throw new AppError(400, 'Please choose one of the voices.');
  const wav = readWav(Buffer.from(await audio.arrayBuffer()));
  if (wav.seconds < 1) throw new AppError(400, 'This clip is too short to dub.');
  if (wav.seconds > DUB_SECONDS + 0.05) throw new AppError(413, `This clip is too long. The limit is ${DUB_SECONDS} seconds.`);
  // Written again from the samples we measured, so nothing hidden in the file can make it longer.
  const job = await startDub(writeWav(wav, wav.pcm), wav.seconds, { from, to, voice: voice as DubVoice }, visitor);
  return Response.json({ ticket: ticketFor(job) });
});
