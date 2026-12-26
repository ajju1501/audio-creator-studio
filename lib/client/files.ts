// Reads a script from a file the visitor picks or drops: plain text or Word.
import { strFromU8, unzipSync } from 'fflate';
import { decodeText } from './words';

const MAX_BYTES = 5_000_000;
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
export async function readScript(file: Pick<File, 'name' | 'size' | 'arrayBuffer'>): Promise<string> {
  if (/\.pdf$/i.test(file.name)) throw new Error('PDF files often scramble Indian letters. Open the PDF, copy the text and paste it here.');
  if (/\.doc$/i.test(file.name)) throw new Error('This is an old Word file. Save it as .docx or .txt, or paste the text here.');
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is too big for a script. Paste the part you need.`);
  let text: string;
  try {
    const bytes = await file.arrayBuffer();
    text = /\.docx$/i.test(file.name) ? wordText(bytes) : decodeText(bytes);
    if (text.includes('\0')) throw new Error();
  } catch {
    throw new Error(`${file.name} could not be read. Use a .txt or .docx file, or paste the text here.`);
  }
  text = text.replace(/^\uFEFF/, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error(`${file.name} has no text in it.`);
  return text;
}
