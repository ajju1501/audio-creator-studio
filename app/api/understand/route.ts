import { LONGEST_SCRIPT } from '../../../lib/parts';
import { readJson, route } from '../../../lib/server/http';
import { understandScript } from '../../../lib/server/understand';
import { asLanguage, asObject, asText } from '../../../lib/server/validate';

export const runtime = 'nodejs';
export const maxDuration = 300;

export const POST = route('understand', async (request, visitor) => {
  const body = asObject(await readJson(request, 400_000));
  return Response.json(await understandScript(asText(body.script, 'script', LONGEST_SCRIPT), asLanguage(body.language), visitor));
});
