import { AppError } from '../../../lib/server/errors';
import { readForm, route } from '../../../lib/server/http';
import { readPdf } from '../../../lib/server/pdf';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = route('pdf', async (request, visitor) => {
  const file = (await readForm(request, 4_400_000)).get('file'); // Just under the 4.5 MB some hosts allow.
  if (!(file instanceof Blob)) throw new AppError(400, 'Please attach a PDF.');
  return Response.json({ text: await readPdf(Buffer.from(await file.arrayBuffer()), visitor) });
});
