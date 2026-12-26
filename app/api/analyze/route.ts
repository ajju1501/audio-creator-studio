import { analyzeScript } from '../../../lib/server/analyze';
import { readJson, route } from '../../../lib/server/http';
import { asLanguage, asObject, asText } from '../../../lib/server/validate';
import { LIMITS } from '../../../lib/types';

export const runtime = 'nodejs';
export const maxDuration = 300; // Two attempts at a long script.

export const POST = route('analyze', async (request, visitor) => {
  const body = asObject(await readJson(request, 64_000));
  const language = asLanguage(body.language);
  return Response.json(await analyzeScript(asText(body.script, 'script', LIMITS.scriptChars), language, visitor));
});
