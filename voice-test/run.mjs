import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { estimateRupees, speak } from '../lib/sarvam.mjs';
import { ageVoice } from './age.mjs';
import { renderPage } from './page.mjs';
import { characters, language } from './scene.mjs';

const out = 'output/voice-test';
const jobs = characters.flatMap((c) => c.takes.map((take, i) => ({ c, take, file: `${c.id}-${i + 1}.wav` })));
const chars = jobs.reduce((sum, job) => sum + [...(job.take.text ?? job.c.text)].length, 0);
console.log(`${jobs.length} clips, ${chars} characters, about ₹${estimateRupees(chars).toFixed(2)} before GST.`);

if (process.argv.includes('--dry-run')) {
  console.log('Dry run only. Nothing was sent and no credits were used.');
} else {
  if (!process.env.SARVAM_API_KEY) {
    console.error('Add your key to the .env file first: SARVAM_API_KEY=...');
    process.exit(1);
  }
  await mkdir(out, { recursive: true });
  let failed = 0;
  for (const { c, take, file } of jobs) {
    take.file = file;
    try {
      const { audio, cached } = await speak({ text: c.text, language, ...take });
      await writeFile(join(out, file), take.aged ? await ageVoice(audio) : audio);
      console.log(`${c.name}: ${take.speaker} ${cached ? '(saved copy, free)' : 'done'}`);
    } catch (error) {
      take.failed = true;
      failed++;
      console.error(`${c.name}: ${take.speaker} failed. ${error.message}`);
      if (/error (401|402|403)/.test(error.message)) process.exit(1); // Bad key or no credits.
    }
  }
  const ready = characters
    .map((c) => ({ ...c, takes: c.takes.filter((t) => !t.failed) }))
    .filter((c) => c.takes.length);
  if (ready.length) {
    await writeFile(join(out, 'index.html'), renderPage(ready));
    console.log(`Open ${out}/index.html to listen.`);
  }
  if (failed) process.exitCode = 1;
}
