import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { readScript } from '../../lib/client/files';
import { suggestLanguage } from '../../lib/client/words';

const file = (name: string, bytes: Uint8Array) => ({ name, size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer as ArrayBuffer });
const word = (xml: string) => zipSync({ 'word/document.xml': strToU8(xml), 'word/media/image1.png': new Uint8Array(50) });

test('reads plain text', async () => assert.equal(await readScript(file('a.txt', strToU8('\uFEFFరాము: హాయ్!\r\nLine 2'))), 'రాము: హాయ్!\nLine 2'));

test('reads the paragraphs of a Word file, without deleted words', async () => {
  const xml = '<w:document><w:p><w:r><w:t>రాము: </w:t></w:r><w:r><w:t>నువ్వు &amp; నేను</w:t></w:r><w:del w:id="1"><w:r><w:delText>old</w:delText></w:r></w:del></w:p><w:p><w:r><w:t>Vasanthi: &#x0C39;ాయ్</w:t><w:br/><w:t>Bye</w:t></w:r></w:p></w:document>';
  assert.equal(await readScript(file('Story.DOCX', word(xml))), 'రాము: నువ్వు & నేను\nVasanthi: హాయ్\nBye');
});

test('explains files it cannot use', async () => {
  await assert.rejects(readScript(file('a.pdf', strToU8('%PDF'))), /paste/);
  await assert.rejects(readScript(file('a.doc', strToU8('x'))), /\.docx/);
  await assert.rejects(readScript(file('a.docx', strToU8('not a zip'))), /could not be read/);
  await assert.rejects(readScript(file('a.txt', new Uint8Array([0, 1, 0, 2]))), /could not be read/);
  await assert.rejects(readScript(file('a.txt', strToU8('  \n'))), /no text/);
  await assert.rejects(readScript({ name: 'a.txt', size: 9e6, arrayBuffer: async () => new ArrayBuffer(0) }), /too big/);
});

test('tells English from Indian languages typed in English letters', () => {
  assert.equal(suggestLanguage('Meena: Grandpa, one laddu is missing from the box! Grandpa: It was not me.', 'te-IN'), 'en-IN');
  assert.equal(suggestLanguage('Ramu: Ammamma, aa shabdam emiti? Ammamma: Adi gaali raa, bhayapadaku nanna.', 'te-IN'), null);
  assert.equal(suggestLanguage('मीना: दादी, डिब्बे से एक लड्डू गायब है!', 'te-IN'), 'hi-IN');
});
