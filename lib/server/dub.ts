// Dubbing takes minutes, so the browser asks again until it is done. It holds a signed ticket, which opens only its own job.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppError } from './errors';

const sign = (job: string) => createHmac('sha256', process.env.SARVAM_API_KEY ?? '').update(`dub:${job}`).digest('base64url');

export const ticketFor = (job: string) => `${job}.${sign(job)}`;

export function jobFrom(ticket: unknown): string {
  const [job, mark, ...rest] = typeof ticket === 'string' ? ticket.split('.') : [];
  const [given, real] = [Buffer.from(mark ?? ''), Buffer.from(sign(job ?? ''))];
  if (!process.env.SARVAM_API_KEY || !job || rest.length || given.length !== real.length || !timingSafeEqual(given, real)) throw new AppError(400, 'We could not find this dub. Please start it again.');
  return job;
}
