import { checkLine } from '../../../lib/server/check';
import { AppError } from '../../../lib/server/errors';
import { readForm, route } from '../../../lib/server/http';
import { asLanguage, asSpokenText } from '../../../lib/server/validate';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = route('check', async (request, visitor) => {
  const form = await readForm(request, 4_400_000); // Just under the 4.5 MB some hosts allow.
  const audio = form.get('audio');
  if (!(audio instanceof Blob)) throw new AppError(400, 'Please attach the audio to check.');
  const text = asSpokenText(form.get('text'));
  const language = asLanguage(form.get('language'));
  return Response.json(await checkLine(Buffer.from(await audio.arrayBuffer()), text, language, visitor));
});
