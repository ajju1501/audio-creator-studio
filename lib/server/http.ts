// What every route shares: who is calling, size limits, rate limits and plain-word errors.
import { isIP } from 'node:net';
import { AppError } from './errors';
import { limitRequests, type Route } from './usage';

/** The visitor's address. Only headers written by the host's own proxy can be trusted. */
export function visitorOf(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',').map((ip) => ip.trim()) ?? [];
  const ip = (process.env.VERCEL && request.headers.get('x-real-ip')) || forwarded.at(-1) || '';
  if (isIP(ip) === 6) return ip.toLowerCase().split(':').slice(0, 4).join(':'); // One home usually owns a whole /64.
  return isIP(ip) ? ip : 'unknown';
}

/** Stops other websites from spending the owner's credits through their visitors' browsers. */
function refuseOtherSites(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host;
  if (!URL.canParse(origin) || new URL(origin).host !== host) throw new AppError(403, 'Please use this from the Audio Creator Studio page.');
}

export async function readBody(request: Request, maxBytes: number): Promise<Buffer> {
  const tooBig = () => new AppError(413, 'This request is too large.');
  if (Number(request.headers.get('content-length')) > maxBytes) throw tooBig();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooBig();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const body = await readBody(request, maxBytes);
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw new AppError(400, 'The request is not valid JSON.');
  }
}

export async function readForm(request: Request, maxBytes: number): Promise<FormData> {
  const type = request.headers.get('content-type') ?? '';
  const body = await readBody(request, maxBytes);
  try {
    return await new Response(new Uint8Array(body), { headers: { 'content-type': type } }).formData();
  } catch {
    throw new AppError(400, 'The request is not a valid form.');
  }
}

export const route = (name: Route, work: (request: Request, visitor: string) => Promise<Response>) => async (request: Request): Promise<Response> => {
  try {
    refuseOtherSites(request);
    const visitor = visitorOf(request);
    await limitRequests(visitor, name);
    return await work(request, visitor);
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: error.message }, {
        status: error.status,
        headers: error.retryAfter ? { 'retry-after': String(error.retryAfter) } : {},
      });
    }
    console.error(`[${name}] unexpected ${error instanceof Error ? `${error.name} ${error.stack?.split('\n')[1]?.trim() ?? ''}` : 'error'}`);
    return Response.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }
};
