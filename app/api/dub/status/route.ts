import { jobFrom } from '../../../../lib/server/dub';
import { readJson, route } from '../../../../lib/server/http';
import { dubStatus } from '../../../../lib/server/sarvam';
import { asObject } from '../../../../lib/server/validate';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = route('dub-status', async (request) => Response.json(await dubStatus(jobFrom(asObject(await readJson(request, 2000)).ticket))));
