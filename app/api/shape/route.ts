import { readJson, route } from '../../../lib/server/http';
import { shapeStory } from '../../../lib/server/shape';
import { asLanguage, asObject, asText } from '../../../lib/server/validate';
import { LIMITS } from '../../../lib/types';

export const runtime = 'nodejs';
export const maxDuration = 300;

export const POST = route('shape', async (request, visitor) => {
  const body = asObject(await readJson(request, 64_000));
  return Response.json({ script: await shapeStory(asText(body.story, 'story', LIMITS.scriptChars), asLanguage(body.language), visitor) });
});
