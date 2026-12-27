// Reads scripts from files the visitor picks or drops: plain text, Word or PDF.
import { strFromU8, unzipSync } from 'fflate';
import { readPdf } from './api';
import { decodeText } from './words';

export const MAX_FILES = 3;
const MAX_BYTES = 5_000_000;
const MAX_PDF_BYTES = 4_000_000; // Hosts allow uploads of about 4.5 MB.
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function wordText(bytes: ArrayBuffer): string {
  const files = unzipSync(new Uint8Array(bytes), { filter: (file) => file.name === 'word/document.xml' && file.originalSize < 20_000_000 });
  return strFromU8(files['word/document.xml'])
    .replace(/<w:(?:del|instrText)\b[^>]*>[\s\S]*?<\/w:(?:del|instrText)>/g, '')
    .replace(/<w:tab\/>/g, ' ').replace(/<w:br\b[^>]*\/>|<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, decimal, name) =>
      hex || decimal ? String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal)) : ENTITIES[name] ?? all);
}

/** The text of the file. Throws an Error with a message for the visitor. */
export async function readScript(file: File, signal?: AbortSignal): Promise<string> {
  if (/\.pdf$/i.test(file.name)) {
    if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name} is over 4 MB. Save only the pages you need, or paste the text here.`);
    try {
      return await readPdf(file, signal);
    } catch (error) {
      throw signal?.aborted ? error : new Error(`${file.name}: ${error instanceof Error ? error.message : 'This PDF could not be read.'}`);
    }
  }
  if (/\.doc$/i.test(file.name)) throw new Error('This is an old Word file. Save it as .docx or .txt, or paste the text here.');
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is too big for a script. Paste the part you need.`);
  let text: string;
  try {
    const bytes = await file.arrayBuffer();
    text = /\.docx$/i.test(file.name) ? wordText(bytes) : decodeText(bytes);
    if (text.includes('\0')) throw new Error();
  } catch {
    throw new Error(`${file.name} could not be read. Use a .txt, .docx or .pdf file, or paste the text here.`);
  }
  text = text.replace(/^\uFEFF/, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error(`${file.name} has no text in it.`);
  return text;
}

/** Reads several files as one script, in the order of their names: part 1, part 2, part 10. Files that fail are explained, not lost. */
export async function readScripts(files: File[], signal?: AbortSignal) {
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const results = await Promise.allSettled(sorted.map((file) => readScript(file, signal)));
  signal?.throwIfAborted();
  return {
    text: results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])).join('\n\n'),
    names: sorted.filter((_, i) => results[i].status === 'fulfilled').map(({ name }) => name),
    problems: results.flatMap((result) => (result.status === 'rejected' ? [(result.reason as Error).message] : [])),
  };
}
