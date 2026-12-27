import { readJson, route } from '../../../lib/server/http';
import { synthesize } from '../../../lib/server/sarvam';
import { asEmotion, asLanguage, asObject, asSpokenText, asTake, asVoice } from '../../../lib/server/validate';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = route('speak', async (request, visitor) => {
  const body = asObject(await readJson(request, 16_000));
  const audio = await synthesize(asSpokenText(body.text), asLanguage(body.language), asVoice(body.voice), visitor, asTake(body.take), asEmotion(body.emotion));
  return new Response(new Uint8Array(audio), { headers: { 'content-type': 'audio/wav', 'cache-control': 'private, max-age=3600' } });
});
