import { AppError } from '../../../lib/server/errors';
import { readForm, route } from '../../../lib/server/http';
import { dictate } from '../../../lib/server/sarvam';
import { asLanguage } from '../../../lib/server/validate';
import { readWav } from '../../../lib/server/wav';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = route('dictate', async (request, visitor) => {
  const form = await readForm(request, 4_400_000); // Just under the 4.5 MB some hosts allow.
  const audio = form.get('audio');
  if (!(audio instanceof Blob)) throw new AppError(400, 'Please attach a recording.');
  const language = asLanguage(form.get('language'));
  const wav = Buffer.from(await audio.arrayBuffer());
  const { seconds } = readWav(wav);
  if (seconds > 30) throw new AppError(413, 'This piece of the recording is too long. The limit is 30 seconds.');
  return Response.json({ text: await dictate(wav, seconds, language, visitor) });
});
