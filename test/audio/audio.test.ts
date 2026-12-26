import assert from 'node:assert/strict';
import test from 'node:test';
import { activeRms, applyGain, doubleRate, limit, soundBounds } from '../../lib/audio/dsp';
import { makeEffect } from '../../lib/audio/effects';
import { drumHit, hz, pluckNote, windPhrase } from '../../lib/audio/music/instruments';
import { compose, makeMotif } from '../../lib/audio/music/score';
import { MOOD_PLANS, REGIONS, move, pitchClass } from '../../lib/audio/music/theory';
import { safeName, uniqueNames } from '../../lib/audio/names';
import { makeRng } from '../../lib/audio/rng';
import { splitCues, toSrt } from '../../lib/audio/srt';
import { EFFECT_LEAD, freeWindows, planEpisode, speechEnvelope } from '../../lib/audio/timeline';
import { EFFECTS, LANGUAGES, MOODS, type Episode, type Language } from '../../lib/types';

const line = (id: string, extra = {}) => ({ id, characterId: 'c', text: id, ...extra });
const episode = (scenes: Episode['scenes']): Episode => ({ title: 't', language: 'te-IN', characters: [], scenes });

test('timeline: gaps, scene pauses, missing clips and effects', () => {
  const plan = planEpisode(episode([
    { id: 's1', title: '', mood: 'calm', lines: [line('a'), line('missing'), line('b')] },
    { id: 'empty', title: '', mood: 'sad', lines: [line('gone')] },
    { id: 's2', title: '', mood: 'happy', lines: [line('c'), line('d', { effect: 'thunder' })] },
  ]), { a: 2, b: 3, c: 1, d: 1 }, 0.4);
  const [a, b, c, d] = plan.timeline;
  assert.deepEqual(plan.timeline.map((l) => l.lineId), ['a', 'b', 'c', 'd']);
  assert.ok(Math.abs(b.start - a.end - 0.4) < 1e-9);
  assert.ok(c.start - b.end > 2);
  assert.ok(plan.effects[0].at > c.end && Math.abs(d.start - plan.effects[0].at - EFFECT_LEAD.thunder) < 1e-9);
  assert.deepEqual(plan.scenes.map((s) => s.id), ['s1', 's2']);
  assert.equal(plan.scenes[0].end, plan.scenes[1].start);
  assert.equal(plan.scenes[1].end, plan.duration);
  assert.equal(planEpisode(episode([]), {}, 0.4).duration, 0);
});

test('speech envelope is full for all speech, and times never go back', () => {
  const speech = [{ start: 0.1, end: 1 }, { start: 1.3, end: 2 }, { start: 3.5, end: 4 }];
  const points = speechEnvelope(speech, 0.3, 0.6, 0.8);
  points.forEach(([t], i) => assert.ok(!i || t >= points[i - 1][0]));
  assert.equal(points.filter(([, a]) => a === 1).length, 4); // the first two lines are joined
  assert.deepEqual(freeWindows(speech, 0, 6, 1), [{ start: 2, end: 3.5 }, { start: 4, end: 6 }]);
});

test('subtitles: valid blocks, readable size, times in order, no lost words', () => {
  const long = 'అనగనగా ఒక ఊరిలో ఒక పేద రైతు ఉండేవాడు. '.repeat(8) + 'చివరి మాట!';
  const srt = toSrt([
    { lineId: '1', characterId: 'a', text: 'Hello\n\nthere --> friend', start: 1.5, end: 3 },
    { lineId: '2', characterId: 'a', text: long, start: 3661.25, end: 3690 },
  ]);
  const blocks = srt.trim().split('\n\n');
  const seg = new Intl.Segmenter('te', { granularity: 'grapheme' });
  let last = '';
  blocks.forEach((block, i) => {
    const [n, time, ...text] = block.split('\n');
    assert.equal(Number(n), i + 1);
    const [, from, to] = time.match(/^(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})$/)!;
    assert.ok(from < to && from >= last);
    last = to;
    assert.ok(text.length >= 1 && text.length <= 2);
    for (const row of text) assert.ok([...seg.segment(row)].length <= 60, row);
  });
  assert.ok(srt.startsWith('1\n00:00:01,500 --> 00:00:03,000\nHello there → friend\n'));
  assert.equal(last, '01:01:30,000');
  assert.equal(splitCues(long).join(' '), long);
  assert.equal(splitCues('x'.repeat(300)).join(''), 'x'.repeat(300));
  assert.equal(toSrt([]), '');
});

test('file names are safe and unique in every script', () => {
  assert.equal(safeName('అమ్మమ్మ', 'x'), 'అమ్మమ్మ');
  assert.equal(safeName('../../a:b*?"<>|', 'x'), 'a-b');
  assert.equal(safeName('CON', 'x'), 'CON-1');
  assert.equal(safeName('😀 ..', 'x'), 'x');
  assert.ok(new TextEncoder().encode(safeName('నానమ్మ'.repeat(60), 'x')).length <= 120);
  assert.deepEqual(uniqueNames(['Ramu', 'ramu', 'Ramu-2', '', '!'], 'character'), ['Ramu', 'ramu-2', 'Ramu-2-2', 'character', 'character-2']);
});

test('music stays in the raga, in the scene, and is the same every time', () => {
  const scene = { start: 5, end: 35 };
  const speech = [{ start: 8, end: 16 }, { start: 20, end: 30 }];
  for (const language of Object.keys(LANGUAGES) as Language[]) {
    assert.match(REGIONS[language].cycle, /^([DLoc.]{12}|[DLoc.]{16})$/);
    for (const mood of MOODS) {
      const raga = REGIONS[language].ragas[mood];
      const notes = new Set([...raga.up, ...(raga.down ?? [])]);
      assert.ok(raga.rest.every((n) => notes.has(n)), raga.name);
      const score = compose(mood, language, scene, speech, makeRng(4));
      assert.deepEqual(score, compose(mood, language, scene, speech, makeRng(4)));
      const all = [...score.plucks, ...score.winds.flatMap((w) => w.notes)];
      for (const n of all) {
        assert.ok(notes.has(pitchClass(n.note)), `${language} ${mood} ${n.note}`);
        assert.ok(n.at > scene.start - 0.02 && n.at < scene.end && n.length > 0);
      }
      for (const h of score.hits) assert.ok(h.at > scene.start - 0.02 && h.at < scene.end);
      assert.equal(score.hits.length > 0, MOOD_PLANS[mood].drums !== 'none');
      // Pause phrases stop before the words.
      for (const w of score.winds.filter((x) => !x.slow && x.level > 0.3)) {
        const last = w.notes[w.notes.length - 1];
        assert.ok(!speech.some((s) => w.notes[0].at < s.end && last.at + last.length > s.start));
      }
      // Fewer plucked notes per second under words than in pauses.
      const rate = (inside: boolean) => score.plucks.filter((p) => p.instrument === REGIONS[language].pluck && speech.some((s) => p.at > s.start && p.at < s.end) === inside).length / (inside ? 18 : 12);
      assert.ok(rate(true) <= rate(false) + 0.15, `${language} ${mood}`);
    }
  }
  assert.notDeepEqual(compose('happy', 'hi-IN', scene, [], makeRng(1)), compose('happy', 'hi-IN', scene, [], makeRng(2)));
});

test('raga steps follow the rising and falling forms', () => {
  const { bilahari } = { bilahari: REGIONS['te-IN'].ragas.happy };
  assert.equal(move(bilahari, 9, 1), 12);
  assert.equal(move(bilahari, 12, -1), 11);
  const motif = makeMotif(makeRng(3), bilahari, 16, 4, 0.5, 0, 14, 0);
  assert.equal(motif.reduce((n, m) => n + m.steps, 0), 16);
  assert.ok(bilahari.rest.includes(pitchClass(motif[motif.length - 1].note)));
});

/** Strength of one frequency. */
function tone(data: Float32Array, f: number, rate: number): number {
  let [re, im] = [0, 0];
  data.forEach((v, i) => { re += v * Math.cos((2 * Math.PI * f * i) / rate); im += v * Math.sin((2 * Math.PI * f * i) / rate); });
  return Math.hypot(re, im) / data.length;
}

test('instruments and effects are in tune, finite and within range', () => {
  const rate = 48000;
  const check = (data: Float32Array, name: string) => {
    assert.ok(data.length && data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.6), name);
    assert.ok(Math.abs(data[data.length - 1]) < 0.01, `${name} ends quietly`);
  };
  for (const name of ['veena', 'sitar', 'tumbi', 'ektara', 'dotara', 'tanpura'] as const) {
    const data = pluckNote(name, hz(57), 1, rate);
    check(data, name);
    assert.ok(tone(data, 220, rate) > 8 * tone(data, 233.1, rate), `${name} tuning`);
  }
  for (const instrument of ['venu', 'bansuri', 'nadaswaram', 'shehnai', 'harmonium', 'sarangi'] as const) {
    const data = windPhrase({ instrument, level: 1, notes: [{ at: 3, length: 1, note: 7 }] }, 50, rate, makeRng(1));
    check(data, instrument);
    assert.ok(tone(data, hz(57), rate) > 5 * tone(data, hz(58), rate), `${instrument} tuning`);
  }
  for (const { kit } of Object.values(REGIONS)) for (const s of ['low', 'open', 'closed', 'cymbal'] as const) check(drumHit(kit, s, 50, rate), `${kit} ${s}`);
  for (const e of EFFECTS) check(makeEffect(e, rate, 1), e);
});

test('signal helpers', () => {
  const sine = Float32Array.from({ length: 24000 }, (_, i) => Math.sin((2 * Math.PI * 1000 * i) / 24000));
  const up = doubleRate(sine, 0, sine.length);
  for (let i = 100; i < up.length - 100; i++) assert.ok(Math.abs(up[i] - Math.sin((2 * Math.PI * 1000 * i) / 48000)) < 0.004);
  const joined = [...doubleRate(sine, 0, 5000), ...doubleRate(sine, 5000, 24000)];
  assert.ok(joined.every((v, i) => v === up[i]));
  assert.ok(Math.abs(activeRms([sine], 24000) - Math.SQRT1_2) < 0.01);
  const loud = up.map((v, i) => v * (i > 20000 && i < 21000 ? 3 : 0.5));
  limit([loud], 48000, 0.84);
  assert.ok(loud.every((v) => Math.abs(v) <= 0.8401));
  assert.ok(Math.abs(loud[1012]) - Math.abs(up[1012] * 0.5) < 1e-6);
  const flat = new Float32Array(100).fill(1);
  applyGain([flat], 10, [[2, 1], [4, 0.5]]);
  assert.deepEqual([flat[0], flat[30], flat[60]], [1, 0.75, 0.5]);
  const padded = new Float32Array(24000); padded.set(sine.subarray(0, 6000), 9000);
  const [a, b] = soundBounds(padded, 24000);
  assert.ok(a > 7000 && a < 9000 && b > 15000 && b < 17000);
});
