import { jobFrom } from '../../../../lib/server/dub';
import { readJson, route } from '../../../../lib/server/http';
import { dubResult } from '../../../../lib/server/sarvam';
import { asObject } from '../../../../lib/server/validate';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = route('dub-result', async (request) => {
  const { ticket, kind } = asObject(await readJson(request, 2000));
  const subtitles = kind === 'srt';
  return new Response(await dubResult(jobFrom(ticket), subtitles ? 'srt' : 'audio'), {
    headers: { 'content-type': subtitles ? 'text/plain; charset=utf-8' : 'audio/wav', 'cache-control': 'no-store' },
  });
});
