import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST as dictateRoute } from '../../app/api/dictate/route';
import { POST as shapeRoute } from '../../app/api/shape/route';
import { POST as subtitlesRoute } from '../../app/api/subtitles/route';
import { readDraft } from '../../lib/server/analyze';
import { addFeelings } from '../../lib/server/feelings';
import { readShape } from '../../lib/server/shape';
import { readNumbered } from '../../lib/server/subtitles';
import { chat, episode, post, standIn, wav } from './helpers';

const recording = (seconds: number, language = 'te-IN') => {
  const form = new FormData();
  form.set('audio', new Blob([new Uint8Array(wav(seconds))], { type: 'audio/wav' }));
  form.set('language', language);
  return post(form);
};

test('a told story is written down once, with the code Dictate uses for Odia', async (t) => {
  const seen = await standIn(t, () => [200, { transcript: 'um ek', text: 'Once there was a king.', degraded: false }]);
  const first = await dictateRoute(recording(3, 'od-IN'));
  assert.deepEqual(await first.json(), { text: 'Once there was a king.' });
  await dictateRoute(recording(3, 'od-IN'));
  assert.equal(seen.length, 1, 'the same recording is not paid for twice');
  assert.equal(seen[0].path, '/v2/dictate');
  assert.match(seen[0].body, /name="language_code"\r\n\r\nor-IN/);
});

test('a silent recording gives empty text, and a long or broken one is refused for free', async (t) => {
  const seen = await standIn(t, () => [200, { transcript: '', text: '' }]);
  assert.deepEqual(await (await dictateRoute(recording(2))).json(), { text: '' });
  assert.equal((await dictateRoute(recording(31))).status, 413);
  const form = new FormData();
  form.set('language', 'te-IN');
  assert.equal((await dictateRoute(post(form))).status, 400);
  assert.equal(seen.length, 1);
});

const STORY = 'ఒక ఊళ్ళో రాజు ఉండేవాడు. అమ్మమ్మా ఎవరో పిలుస్తున్నారు అని రాజు అన్నాడు. అది నీ గొంతేరా అని అమ్మమ్మ నవ్వింది.';
const SHAPED = { title: 'బావి: కథ', scenes: [{ title: 'రాత్రి', lines: [
  { speaker: 'Narrator', words: 'ఒక ఊళ్ళో రాజు ఉండేవాడు.' }, { speaker: 'రాజు (boy):', words: '“అమ్మమ్మా, ఎవరో పిలుస్తున్నారు!”' },
  { speaker: '', words: 'అమ్మమ్మ నవ్వింది.' }, { speaker: 'అమ్మమ్మ', words: 'అది నీ గొంతేరా!' }] }] };

test('a plain story becomes lines with a speaker each', async (t) => {
  const seen = await standIn(t, () => chat(SHAPED));
  const { script } = await (await shapeRoute(post({ story: STORY, language: 'te-IN' }))).json() as { script: string };
  assert.match(script, /^బావి {2}కథ\n\nScene 1: రాత్రి\nNarrator: ఒక/);
  assert.match(script, /\nరాజు boy: అమ్మమ్మా, ఎవరో పిలుస్తున్నారు!\nNarrator: అమ్మమ్మ నవ్వింది\.\nఅమ్మమ్మ: అది నీ గొంతేరా!$/);
  await shapeRoute(post({ story: STORY, language: 'te-IN' }));
  assert.equal(seen.length, 1);
});

test('a script that is cut short, made up or translated is not used', () => {
  const one = (words: string) => JSON.stringify({ title: '', scenes: [{ title: '', lines: [{ speaker: 'Narrator', words }] }] });
  assert.equal(readShape(one('రాజు'), STORY, 'te-IN'), null);
  assert.equal(readShape(one(STORY.repeat(4)), STORY, 'te-IN'), null);
  assert.equal(readShape(one('Once there was a boy called Raju who heard a voice from the well one night.'), STORY, 'te-IN'), null);
  assert.equal(readShape('not json', STORY, 'te-IN'), null);
});

const answer = (choice: string, probability: number) => ({ choice, probabilities: { [choice]: probability } });

test('only a sure feeling is used, never over the author\'s own choice, and never for the narrator', async (t) => {
  const seen = await standIn(t, () => [200, { answers: { l1: answer('scared', 0.9), l2: answer('sad', 0.4) }, usage: { prompt_tokens: 100 } }]);
  const felt = await addFeelings(episode, 'v');
  assert.deepEqual(felt.scenes[0].lines.map((line) => line.emotion), ['scared', undefined]);
  assert.equal(seen[0].path, '/v2/systemone');
  assert.equal(seen[0].json.model, 'sarvam-prism');

  const directed = structuredClone(episode);
  directed.scenes[0].lines[0].emotion = 'happy';
  directed.characters[1].role = 'narrator';
  assert.equal((await addFeelings(directed, 'v')).scenes[0].lines[0].emotion, 'happy');
  assert.equal(seen.length, 1, 'nothing was left to ask');
});

test('an episode is still complete when Prism fails', async (t) => {
  await standIn(t, () => [400, { error: { message: 'no' } }]);
  assert.deepEqual(await addFeelings(episode, 'v'), episode);
});

test('subtitles are translated together, and line by line if the numbers come back wrong', async (t) => {
  let good = true;
  const seen = await standIn(t, ({ json }) => [200, { translated_text: good ? 'Here it is:\n\n1. "Grandma!"\n2. It is the wind.' : json.input.startsWith('1. ') ? 'Grandma! It is the wind.' : `<${json.input}>` }]);
  const ask = (lines: string[], to = 'ur-IN') => subtitlesRoute(post({ lines, from: 'te-IN', to }));
  assert.deepEqual(await (await ask(['ఒకటి', 'రెండు'])).json(), { lines: ['Grandma!', 'It is the wind.'] });
  assert.equal(seen.length, 1);
  good = false;
  assert.deepEqual(await (await ask(['మూడు', 'నాలుగు'])).json(), { lines: ['<మూడు>', '<నాలుగు>'] });
  assert.equal((await ask(['x'], 'te-IN')).status, 400);
  assert.equal((await ask(['x'], 'fr-FR')).status, 400);
  assert.equal((await ask([])).status, 400);
});

test('numbers written in another script are understood', () => {
  assert.deepEqual(readNumbered('१. एक\n२. दो', 2), ['एक', 'दो']);
  assert.deepEqual(readNumbered('᱑. a\n᱒. b', 2), ['a', 'b']);
  assert.equal(readNumbered('1. a\n3. b', 2), null);
  assert.equal(readNumbered('1. a', 2), null);
});

test('one word that the model dropped from a plain story is put back in its line', () => {
  const script = 'Arjun ran to the window.\n"A face at the window!" he cried.\n"That is Grandpa\'s hat!" shouted Grandpa from the kitchen.';
  const line = (speaker: string, text: string) => ({ speaker, text, effect: 'none' });
  const reply = JSON.stringify({ title: 'T', characters: [{ name: 'Narrator', role: 'narrator' }, { name: 'Arjun', role: 'boy' }, { name: 'Grandpa', role: 'grandfather' }],
    scenes: [{ title: 'a', mood: 'calm', lines: [line('Narrator', 'Arjun ran to the'), line('Arjun', 'A face at the window!'), line('Narrator', 'he cried.'),
      line('Grandpa', "That is Grandpa's hat!"), line('Narrator', 'shouted from the kitchen.')] }] });
  const draft = readDraft(reply, script, 'en-IN')!;
  assert.deepEqual(draft.scenes.flatMap((scene) => scene.lines.map(({ text }) => text)),
    ['Arjun ran to the window.', 'A face at the window!', 'he cried.', "That is Grandpa's hat!", 'shouted Grandpa from the kitchen.']);
});
