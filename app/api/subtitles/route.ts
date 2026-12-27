import { AppError } from '../../../lib/server/errors';
import { readJson, route } from '../../../lib/server/http';
import { translateLines } from '../../../lib/server/subtitles';
import { asLanguage, asObject, asText } from '../../../lib/server/validate';
import { LIMITS, SUBTITLE_LANGUAGES } from '../../../lib/types';
import type { SubtitleLanguage } from '../../../lib/types';

export const runtime = 'nodejs';
export const maxDuration = 300;

export const POST = route('subtitles', async (request, visitor) => {
  const body = asObject(await readJson(request, 200_000));
  const from = asLanguage(body.from);
  const { to, lines } = body;
  if (typeof to !== 'string' || !Object.hasOwn(SUBTITLE_LANGUAGES, to) || to === from) throw new AppError(400, 'Please choose another language for the subtitles.');
  if (!Array.isArray(lines) || !lines.length || lines.length > LIMITS.lines) throw new AppError(400, `Subtitles need between 1 and ${LIMITS.lines} lines.`);
  const texts = lines.map((line) => asText(line, 'line', LIMITS.lineChars));
  return Response.json({ lines: await translateLines(texts, from, to as SubtitleLanguage, visitor) });
});
