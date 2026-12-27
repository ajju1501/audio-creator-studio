import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST as analyze } from '../../app/api/analyze/route';
import { POST as speak } from '../../app/api/speak/route';
import { POST } from '../../app/api/understand/route';
import { followPlan } from '../../lib/server/understand';
import type { Episode } from '../../lib/types';
import { chat, post, standIn, wav } from './helpers';

const script = `గజ్జె రహస్యం
Ramu: 7-year-old boy, easily scared
Part A చెట్టు కింద A.mp3, 0:00-0:14
Voices: Ramu = Leda, Demon = Algenib
Ramu: wide-eyed question, then real panic. Demon: huge booming voice, slow.
Ramu: ఆ శబ్దం ఏమిటి?
Demon: నేను ఈ చెట్టు
మీద ఉంటాను!
Thunder rumbles
Part B ఇంటి దగ్గర B.mp3
Ramu: నేను ఇంటికి వెళ్తాను!
Timeline
0:00 Ramu: ఆ శబ్దం ఏమిటి?`;
const plan = {
  title: 'గజ్జె రహస్యం',
  characters: [{ name: 'Ramu', role: 'boy', tones: [], about: 'an easily scared boy' }, { name: 'Demon', role: 'man', tones: ['deep', 'slow'], about: 'a huge demon' }],
  scenes: [{ line: 3, title: 'చెట్టు కింద', mood: 'spooky' }, { line: 10, title: 'Invented title', mood: 'happy' }],
  speech: ['6 scared none', '7-8 angry thunder', '11 excited none'],
};
const clean = `గజ్జె రహస్యం

Voices in this story:
Ramu: boy - an easily scared boy
Demon: man, deep, slow - a huge demon

Scene 1: చెట్టు కింద (spooky)
Ramu (scared): ఆ శబ్దం ఏమిటి?
Demon (angry): నేను ఈ చెట్టు మీద ఉంటాను! (thunder)

Scene 2: (happy)
Ramu (excited): నేను ఇంటికి వెళ్తాను!`;

test('keeps only the spoken lines, with their feelings, and copies the words itself', async (t) => {
  const seen = await standIn(t, () => chat(plan));
  const reply = await POST(post({ script, language: 'te-IN' }));
  assert.equal(reply.status, 200);
  const body = await reply.json();
  assert.equal(body.script, clean);
  assert.ok(body.leftOut > 0);
  assert.equal(seen[0].json.model, 'gemma4');
  assert.equal((await (await POST(post({ script, language: 'te-IN' }))).json()).script, clean);
  assert.deepEqual(await (await POST(post({ script: clean, language: 'te-IN' }))).json(), { script: clean, leftOut: 0 });
  assert.equal((await POST(post({ script: 'ఒక ఊరిలో ఒక రాజు ఉండేవాడు.', language: 'te-IN' }))).status, 200);
  assert.equal(seen.length, 1, 'known, clean and prose scripts cost nothing');
});

test('asks again when real dialogue was left out', async (t) => {
  const seen = await standIn(t, (_, n) => chat(n === 1 ? { ...plan, speech: plan.speech.slice(0, 2) } : plan));
  assert.equal((await (await POST(post({ script, language: 'te-IN' }))).json()).script, clean);
  assert.match(seen[1].json.messages[1].content, /left out these lines: 11/);
});

test('a reply that makes no sense leaves the script as it is', async (t) => {
  await standIn(t, () => chat({ ...plan, speech: ['99 scared', 'x', '3-900 sad'] }));
  assert.deepEqual(await (await POST(post({ script, language: 'te-IN' }))).json(), { script, leftOut: 0 });
  assert.equal(followPlan('not json', script, 'te-IN'), null);
});

test('the feelings, roles, sounds and music reach the episode', async (t) => {
  const line = (speaker: string, text: string) => ({ speaker, text, effect: 'none' });
  const seen = await standIn(t, () => chat({
    title: 'గజ్జె రహస్యం', characters: [{ name: 'Ramu', role: 'man' }, { name: 'Demon', role: 'boy' }],
    scenes: [{ title: 'x', mood: 'calm', lines: [line('Ramu', 'ఆ శబ్దం ఏమిటి?'), line('Demon', 'నేను ఈ చెట్టు మీద ఉంటాను!'), line('Ramu', 'నేను ఇంటికి వెళ్తాను!')] }],
  }));
  const episode = (await (await analyze(post({ script: clean, language: 'te-IN' }))).json()) as Episode;
  const lines = episode.scenes.flatMap((s) => s.lines);
  assert.deepEqual(lines.map((l) => [l.text, l.emotion, l.effect]), [
    ['ఆ శబ్దం ఏమిటి?', 'scared', undefined], ['నేను ఈ చెట్టు మీద ఉంటాను!', 'angry', 'thunder'], ['నేను ఇంటికి వెళ్తాను!', 'excited', undefined],
  ]);
  assert.deepEqual(episode.scenes.map((s) => [s.title, s.mood]), [['చెట్టు కింద', 'spooky'], ['Scene 2', 'happy']]);
  assert.deepEqual(episode.characters.map((c) => [c.name, c.role, c.tones]), [['Ramu', 'boy', undefined], ['Demon', 'man', ['deep', 'slow']]]);
  assert.ok(episode.characters[1].voice.pitch <= -0.2);
  assert.ok(!seen[0].json.messages[1].content.includes('easily scared'), 'descriptions stay out of the spoken text');
});

test('an English direction after a name is never spoken in a Telugu script', async (t) => {
  await standIn(t, () => chat({
    title: 'x', characters: [{ name: 'Ramu', role: 'boy' }, { name: 'Ammamma', role: 'grandmother' }],
    scenes: [{ title: 'x', mood: 'calm', lines: [{ speaker: 'Ramu', text: 'అమ్మమ్మా!', effect: 'none' }, { speaker: 'Ammamma', text: 'ఏమిటి రా?', effect: 'none' }] }],
  }));
  const text = 'Ramu: అమ్మమ్మా!\nAmmamma: warm and slow, then an amused laugh\nAmmamma (whispering softly): ఏమిటి రా?';
  const episode = (await (await analyze(post({ script: text, language: 'te-IN' }))).json()) as Episode;
  assert.deepEqual(episode.scenes[0].lines.map((l) => [l.text, l.emotion]), [['అమ్మమ్మా!', undefined], ['ఏమిటి రా?', 'whisper']]);
});

test('a feeling changes the voice settings, and a plain line is asked for as before', async (t) => {
  const seen = await standIn(t, () => [200, { audios: [wav(1).toString('base64')] }]);
  const say = (emotion?: string) => speak(post({ text: 'నమస్తే', language: 'te-IN', voice: { speaker: 'charan_te_companion', pace: 1, pitch: 0 }, ...(emotion && { emotion }) }));
  assert.equal((await say()).status, 200);
  assert.equal((await say('whisper')).status, 200);
  assert.equal((await say('bored')).status, 400);
  assert.equal(seen[0].json.loudness, undefined);
  assert.equal(seen[0].json.pace, 1);
  assert.ok(seen[1].json.loudness < 0.6 && seen[1].json.pace < 1);
});
