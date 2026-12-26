import { readJson, route } from '../../../lib/server/http';
import { translateEpisode } from '../../../lib/server/translate';
import { asEpisode, asLanguage, asObject } from '../../../lib/server/validate';

export const runtime = 'nodejs';
export const maxDuration = 300;

export const POST = route('translate', async (request, visitor) => {
  const body = asObject(await readJson(request, 512_000));
  return Response.json(await translateEpisode(asEpisode(body.episode), asLanguage(body.to), visitor));
});
