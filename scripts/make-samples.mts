// Makes the ready-made audio for the sample stories, so they play without spending credits.
//   npm run samples -- --text   translate only, then read and correct public/samples/*.json by hand
//   npm run samples             voice every line that has no clip yet (needs ffmpeg)
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { SAMPLES } from '../lib/samples';
import type { Pack } from '../lib/samples';
import { checkLine, compareWords } from '../lib/server/check';
import { synthesize } from '../lib/server/sarvam';
import { translateEpisode } from '../lib/server/translate';
import type { Language } from '../lib/types';

const OTHER_LANGUAGES: Language[] = ['hi-IN', 'ta-IN', 'en-IN'];
const FOLDER = 'public/samples';
const textOnly = process.argv.includes('--text');
Object.assign(process.env, { DAILY_SPEND_CAP_RUPEES: '40', VISITOR_DAILY_CAP_RUPEES: '40' });

const toMp3 = (wav: Buffer) => new Promise<Buffer>((resolve, reject) => {
  const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-ac', '1', '-b:a', '64k', '-f', 'mp3', 'pipe:1']);
  const parts: Buffer[] = [];
  ffmpeg.stdout.on('data', (part: Buffer) => parts.push(part));
  ffmpeg.stderr.pipe(process.stderr);
  ffmpeg.on('error', reject);
  ffmpeg.on('close', (code) => (code ? reject(new Error(`ffmpeg stopped with code ${code}`)) : resolve(Buffer.concat(parts))));
  ffmpeg.stdin.end(wav);
});

await mkdir(FOLDER, { recursive: true });
for (const { id, episode } of SAMPLES) {
  const path = `${FOLDER}/${id}.json`;
  const pack: Pack = JSON.parse(await readFile(path, 'utf8').catch(() => '{"episodes":{},"clips":{}}'));
  pack.episodes['te-IN'] = episode;
  await Promise.all(OTHER_LANGUAGES.filter((to) => !pack.episodes[to]).map(async (to) => { pack.episodes[to] = await translateEpisode(episode, to, 'samples'); }));
  if (!textOnly) {
    const clips: Pack['clips'] = {};
    await Promise.all(Object.values(pack.episodes).map(async ({ language, characters, scenes }) => {
      const made = await Promise.all(scenes.flatMap((scene) => scene.lines).map(async (line) => {
        const { voice } = characters.find((c) => c.id === line.characterId)!;
        // The name carries the words and the voice, so an edited line gets a new clip and never an old one.
        const name = createHash('sha256').update(JSON.stringify([language, line.text, voice.speaker, voice.pace, voice.pitch])).digest('hex').slice(0, 12);
        const old = Object.values(pack.clips[language] ?? {}).find((clip) => clip.file === `${id}/${name}.mp3`);
        if (old && (await readFile(`${FOLDER}/${old.file}`).catch(() => null))) {
          const missing = compareWords(line.text, old.check.transcript, language);
          return [line.id, { ...old, check: { ...old.check, ok: !missing.length, missing } }] as const;
        }
        const wav = await synthesize(line.text, language, voice, 'samples');
        const check = await checkLine(wav, line.text, language, 'samples');
        if (!check.ok) console.log(`${id} ${language} ${line.id} may have wrong words: ${check.missing.join(', ')} | heard: ${check.transcript}`);
        await mkdir(`${FOLDER}/${id}`, { recursive: true });
        await writeFile(`${FOLDER}/${id}/${name}.mp3`, await toMp3(wav));
        return [line.id, { file: `${id}/${name}.mp3`, check }] as const;
      }));
      clips[language] = Object.fromEntries(made);
    }));
    pack.clips = clips;
    const used = new Set(Object.values(clips).flatMap((byLine) => Object.values(byLine).map((clip) => clip.file)));
    for (const file of await readdir(`${FOLDER}/${id}`)) if (!used.has(`${id}/${file}`)) await rm(`${FOLDER}/${id}/${file}`);
  }
  await writeFile(path, `${JSON.stringify(pack, null, 1)}\n`);
  console.log(`${id}: ${Object.keys(pack.episodes).join(', ')}${textOnly ? ' (text only)' : ' ready'}`);
}
