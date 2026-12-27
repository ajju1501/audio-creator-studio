import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { readScript, readScripts } from '../../lib/client/files';
import { suggestLanguage } from '../../lib/client/words';

const file = (name: string, bytes: Uint8Array) => ({ name, size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer as ArrayBuffer }) as File;
const word = (xml: string) => zipSync({ 'word/document.xml': strToU8(xml), 'word/media/image1.png': new Uint8Array(50) });

test('reads plain text', async () => assert.equal(await readScript(file('a.txt', strToU8('\uFEFFరాము: హాయ్!\r\nLine 2'))), 'రాము: హాయ్!\nLine 2'));

test('reads the paragraphs of a Word file, without deleted words', async () => {
  const xml = '<w:document><w:p><w:r><w:t>రాము: </w:t></w:r><w:r><w:t>నువ్వు &amp; నేను</w:t></w:r><w:del w:id="1"><w:r><w:delText>old</w:delText></w:r></w:del></w:p><w:p><w:r><w:t>Vasanthi: &#x0C39;ాయ్</w:t><w:br/><w:t>Bye</w:t></w:r></w:p></w:document>';
  assert.equal(await readScript(file('Story.DOCX', word(xml))), 'రాము: నువ్వు & నేను\nVasanthi: హాయ్\nBye');
});

test('explains files it cannot use', async () => {
  await assert.rejects(readScript(file('a.doc', strToU8('x'))), /\.docx/);
  await assert.rejects(readScript(file('a.docx', strToU8('not a zip'))), /could not be read/);
  await assert.rejects(readScript(file('a.txt', new Uint8Array([0, 1, 0, 2]))), /could not be read/);
  await assert.rejects(readScript(file('a.txt', strToU8('  \n'))), /no text/);
  await assert.rejects(readScript({ name: 'a.txt', size: 9e6, arrayBuffer: async () => new ArrayBuffer(0) } as File), /too big/);
  await assert.rejects(readScript({ name: 'a.pdf', size: 5e6 } as File), /over 4 MB/);
});

test('joins several files in the order of their names and explains the ones that fail', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ text: 'from the pdf' }));
  const result = await readScripts([
    file('part 10.txt', strToU8('ten')), new File(['%PDF-'], 'part 2.PDF'), file('part 1.txt', strToU8('one')), file('part 3.doc', strToU8('x')),
  ]);
  assert.equal(result.text, 'one\n\nfrom the pdf\n\nten');
  assert.deepEqual(result.names, ['part 1.txt', 'part 2.PDF', 'part 10.txt']);
  assert.match(result.problems.join(), /old Word file/);
});

test('a PDF that the server refuses names the file', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'This PDF has 12 pages.' }, { status: 413 }));
  await assert.rejects(readScript(new File(['%PDF-'], 'story.pdf')), /^Error: story\.pdf: This PDF has 12 pages\.$/);
});

test('tells English from Indian languages typed in English letters', () => {
  assert.equal(suggestLanguage('Meena: Grandpa, one laddu is missing from the box! Grandpa: It was not me.', 'te-IN'), 'en-IN');
  assert.equal(suggestLanguage('Ramu: Ammamma, aa shabdam emiti? Ammamma: Adi gaali raa, bhayapadaku nanna.', 'te-IN'), null);
  assert.equal(suggestLanguage('मीना: दादी, डिब्बे से एक लड्डू गायब है!', 'te-IN'), 'hi-IN');
});
