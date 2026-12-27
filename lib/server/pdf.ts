// Reads the script out of a PDF with Sarvam Document AI. The text stored inside a PDF often loses or swaps
// Indian letters, so the pages are read the way a person would: by looking at them.
import { inflateSync } from 'node:zlib';
import { AppError } from './errors';
import { readPdfBlocks } from './sarvam';
import type { Block } from './sarvam';

export const MAX_PAGES = 10;
const SARVAM_PAGES = 20; // The most Sarvam reads in one go.

/** The number of pages, or null when the file does not say so in a way we understand. */
export function countPages(pdf: Buffer): number | null {
  const raw = pdf.toString('latin1');
  const parts = [raw];
  for (const { index, 0: head } of raw.matchAll(/\/ObjStm\b[^]{0,300}?stream\r?\n/g)) { // Newer files pack their page list.
    try {
      parts.push(inflateSync(pdf.subarray(index + head.length), { maxOutputLength: 10_000_000 }).toString('latin1'));
    } catch { /* Not packed in the usual way. */ }
  }
  const counts = parts.flatMap((part) =>
    [...part.matchAll(/\/Type\s*\/Pages\b[^<>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^<>]*?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] ?? m[2])));
  return counts.length ? Math.max(...counts) : null;
}

const plain = (html: string) => html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[name]!)
  .replace(/\s+/g, ' ').trim();

/** Scripts are sometimes typed as a table with the name in one column and the words in the next. */
const tableText = (html: string) => html.split(/<\/tr>/i).map((row) => {
  const cells = row.split(/<\/t[dh]>/i).map(plain).filter(Boolean);
  return cells.length === 2 && cells[0].length <= 30 && !cells[0].endsWith(':') ? cells.join(': ') : cells.join(' ');
}).filter(Boolean).join('\n');

const STARTS_LINE = /^(?:[^:：\n]{1,30}[:：]|(?:scene|act|సీన్|దృశ్యం|सीन|दृश्य|காட்சி)[\s\d:.-])/iu;

/** Joins lines that only broke because the page was narrow. */
const unwrap = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)
  .reduce((all, line) => (all ? all + (STARTS_LINE.test(line) ? '\n' : ' ') + line : line), '');

export const blocksToText = (blocks: Block[]) => blocks
  .filter(({ tag }) => !/^(?:header|footer|page-number|image|image-caption)$/.test(tag))
  .map(({ text }) => (/<table\b/i.test(text) ? tableText(text) : unwrap(text)))
  .filter(Boolean).join('\n');

export async function readPdf(pdf: Buffer, visitor: string): Promise<string> {
  if (!pdf.subarray(0, 1024).includes('%PDF-')) throw new AppError(400, 'This file is not a PDF.');
  const pages = countPages(pdf);
  if (pages && pages > MAX_PAGES) throw new AppError(413, `This PDF has ${pages} pages. The limit is ${MAX_PAGES}. Save only the pages you need as a new PDF.`);
  const text = blocksToText(await readPdfBlocks(pdf, pages ?? SARVAM_PAGES, visitor));
  if (!text) throw new AppError(422, 'No text was found in this PDF.');
  return text;
}
