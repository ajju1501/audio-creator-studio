import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { clipState, linesOf, setLine } from '../../lib/client/project';
import type { Project } from '../../lib/client/project';
import { Studio, lineRef } from '../../lib/client/studio';
import type { Deps } from '../../lib/client/studio';
import { SAMPLES } from '../../lib/samples';
import type { Pack } from '../../lib/samples';
import type { Episode, SpeakRequest } from '../../lib/types';

function setup(speak: (request: SpeakRequest, signal?: AbortSignal) => Promise<ArrayBuffer>, api: Partial<Deps['api']> = {}) {
  const saved = new Map<string, ArrayBuffer>();
  const box: { project: Project | null; renders: string[] } = { project: null, renders: [] };
  const deps: Deps = {
    api: {
      speak, understand: async ({ script }) => ({ script, leftOut: 0 }), analyze: async () => SAMPLES[0].episode,
      translate: async ({ episode, to }) => ({ ...episode, language: to }),
      check: async () => ({ ok: true, transcript: '', missing: [] }),
      subtitles: async ({ lines, to }) => lines.map((line) => `${to}: ${line}`),
      samplePack: async () => { throw new Error('offline'); }, sampleClip: async () => clip(), ...api,
    },
    clips: {
      keys: async () => [...saved.keys()], get: async (key) => saved.get(key),
      put: async (key, audio) => void saved.set(key, audio), remove: async (keys) => keys.forEach((key) => saved.delete(key)),
    },
    engine: async () => ({
      renderEpisode: async (episode: Episode) => {
        box.renders.push(episode.language);
        return { duration: 1, timeline: [], mix: silent, music: silent, effects: silent, voices: {} } as never;
      },
      toMp3: async () => new Blob(), buildZip: async () => new Blob(), toSrt: (timeline) => timeline.map(({ text }) => text).join('|'),
    }),
    player: { load() {}, reset() {}, playClip: async () => {}, stopClip() {}, unlock: () => ({}) as never },
    load: () => box.project, save: (project) => { box.project = project; return true; }, download() {},
  };
  const studio = new Studio(deps);
  return { studio, box, deps, saved };
}
const silent = { length: 0, getChannelData: () => new Float32Array() };
const clip = () => new ArrayBuffer(200);
const lines = (studio: Studio) => linesOf(studio.version!.episode);
const clipOf = (studio: Studio, at: number) => clipState(studio.state.project, studio.version!, lines(studio)[at], studio.state.have);

test('retry asks only for the failed line, and work survives a reload', async () => {
  const asked: string[] = [];
  let broken = true;
  const { studio, deps } = setup(async ({ text }) => {
    asked.push(text);
    if (broken && text === SAMPLES[0].episode.scenes[0].lines[1].text) throw new Error('Busy. Try again.');
    return clip();
  });
  await studio.start();
  studio.open(SAMPLES[0].episode, SAMPLES[0].script);
  await studio.makeVoices();
  assert.equal(asked.length, 12);
  assert.equal(studio.state.lines[lineRef('te-IN', 'line-2')].error, 'Busy. Try again.');
  broken = false;
  await studio.makeVoices();
  assert.equal(asked.length, 13);
  assert.deepEqual(studio.state.lines, {});
  studio.saveNow();

  const again = new Studio(deps);
  await again.start();
  await again.makeVoices();
  assert.equal(asked.length, 13);
  assert.equal(clipOf(again, 1), 'current');
});

test('a line edited while its voice is being made ends up out of date', async () => {
  let release = () => {};
  const { studio } = setup(async () => { await new Promise<void>((resolve) => { release = resolve; }); return clip(); });
  await studio.start();
  studio.open(SAMPLES[0].episode, '');
  const job = studio.makeAgain('line-1');
  studio.edit(setLine('line-1', { text: 'మారింది' }));
  release();
  await job;
  assert.equal(clipOf(studio, 0), 'outdated');
});

test('stopping keeps finished clips and starting over drops late replies', async () => {
  let calls = 0;
  const { studio, saved } = setup(async (_request, signal) => {
    if (++calls > 3) await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))));
    return clip();
  });
  await studio.start();
  studio.open(SAMPLES[0].episode, '');
  const job = studio.makeVoices();
  await wait(5);
  studio.cancel();
  await job;
  assert.equal(studio.state.have.size, 3);
  assert.deepEqual(studio.state.lines, {});
  assert.equal(studio.state.work, null);
  studio.startOver();
  await wait(1);
  assert.equal(saved.size, 0);
  assert.equal(studio.version, undefined);
});

test('a failed check blocks nothing, and make again asks for a different take', async () => {
  const takes: (number | undefined)[] = [];
  const { studio } = setup(async ({ take }) => { takes.push(take); return clip(); }, { check: async () => { throw new Error('down'); } });
  await studio.start();
  studio.open(SAMPLES[0].episode, '');
  await studio.makeVoices();
  await wait(5);
  assert.equal(studio.state.checking, null);
  assert.equal(studio.checkCounts('te-IN').unchecked, 12);
  assert.equal(studio.version!.voiced, true);
  await studio.makeAgain('line-1');
  assert.equal(takes.length, 13);
  assert.deepEqual(new Set(takes.slice(0, 12)), new Set([undefined]));
  assert.equal(takes[12], 1);
  assert.equal(clipOf(studio, 0), 'current');
});

test('both languages are mixed ahead, and changing levels makes no new voices', async () => {
  let calls = 0;
  const { studio, box } = setup(async () => { calls++; return clip(); });
  await studio.start();
  studio.open(SAMPLES[0].episode, '');
  await studio.makeVoices();
  await studio.translate('hi-IN');
  assert.equal(calls, 12);
  await studio.makeVoices();
  await wait(1100);
  assert.deepEqual(Object.keys(studio.state.renders).sort(), ['hi-IN', 'te-IN']);
  const before = calls;
  box.renders = [];
  studio.setMix({ music: 0.1 });
  await wait(1100);
  assert.deepEqual(box.renders, ['hi-IN', 'te-IN']);
  assert.equal(calls, before);
});

const packOf = (id: string) => JSON.parse(readFileSync(new URL(`../../public/samples/${id}.json`, import.meta.url), 'utf8')) as Pack;

test('the ready-made files match the sample stories', () => {
  for (const { id, episode } of SAMPLES) {
    const pack = packOf(id);
    assert.deepEqual(pack.episodes['te-IN'], JSON.parse(JSON.stringify(episode)), `${id}: run "npm run samples" again`);
    for (const ready of Object.values(pack.episodes)) {
      for (const line of linesOf(ready)) assert.ok(existsSync(new URL(`../../public/samples/${pack.clips[ready.language]![line.id].file}`, import.meta.url)));
    }
  }
});

test('a sample opens with every voice ready, in four languages, without paying', async () => {
  const { studio } = setup(async () => { throw new Error('must not be called'); }, { samplePack: async (id) => packOf(id) });
  await studio.start();
  await studio.openSample(SAMPLES[0]);
  assert.deepEqual(Object.keys(studio.state.project.versions).sort(), ['en-IN', 'hi-IN', 'ta-IN', 'te-IN']);
  for (const language of ['te-IN', 'hi-IN', 'ta-IN', 'en-IN'] as const) {
    studio.show(language);
    lines(studio).forEach((_, at) => assert.equal(clipOf(studio, at), 'current'));
    assert.equal(studio.checkCounts(language).unchecked, 0);
  }
});

test('a sample still opens when its ready-made files cannot be reached', async () => {
  const { studio } = setup(async () => clip());
  await studio.start();
  await studio.openSample(SAMPLES[0]);
  assert.equal(clipOf(studio, 0), 'none');
  await studio.makeVoices();
  assert.equal(clipOf(studio, 0), 'current');
});

test('subtitles use the times of the mix and the words of the chosen language', async () => {
  const files: [Blob, string][] = [];
  const { studio, deps } = setup(async () => clip());
  deps.download = (blob, name) => void files.push([blob, name]);
  await studio.start();
  studio.open(SAMPLES[0].episode, SAMPLES[0].script);
  const timeline = [{ lineId: 'line-1', characterId: 'c1', start: 0, end: 1, text: 'one' }, { lineId: 'line-2', characterId: 'c1', start: 1, end: 2, text: 'two' }];
  studio.state.renders['te-IN'] = { track: { timeline } } as never;
  await studio.downloadSubtitles('te-IN');
  await studio.downloadSubtitles('ur-IN');
  assert.deepEqual(await Promise.all(files.map(([blob]) => blob.text())), ['one|two', 'ur-IN: one|ur-IN: two']);
  assert.match(files[1][1], /subtitles \(Urdu\)\.srt$/);
  assert.equal(studio.state.packing, null);
});

test('one press takes a script to an episode with every voice', async () => {
  let asked = 0;
  const { studio } = setup(async () => { asked++; return clip(); });
  await studio.start();
  studio.setScript('Ramu: hello');
  await studio.makeEpisode();
  assert.equal(asked, lines(studio).length);
  assert.equal(studio.version!.voiced, true);
  assert.match(studio.state.notice!.text, /episode is ready/);
});

test('one press stops when the script cannot be read, and never says ready when a voice failed', async () => {
  let asked = 0;
  let broken = true;
  const { studio } = setup(async ({ text }) => {
    asked++;
    if (text === SAMPLES[0].episode.scenes[0].lines[1].text) throw new Error('Busy.');
    return clip();
  }, { analyze: async () => { if (broken) throw new Error('Not clear.'); return SAMPLES[0].episode; } });
  await studio.start();
  studio.setScript('Ramu: hello');
  await studio.makeEpisode();
  assert.deepEqual([asked, studio.state.workError, studio.version], [0, 'Not clear.', undefined]);
  broken = false;
  await studio.makeEpisode();
  assert.match(studio.state.notice!.text, /1 of 12 lines failed/);
});
