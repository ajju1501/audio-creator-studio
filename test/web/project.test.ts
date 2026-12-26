import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addTake, addTranslation, changedSinceTranslation, clipKey, clipState, editEpisode, emptyProject, insertLine, linesOf, linesToMake, openEpisode,
  parseProject, playableEpisode, playableKey, removeCharacter, removeLine, removeVersion, renderSignature, samePlace, setCharacter, setLine, tally,
} from '../../lib/client/project';
import type { Project } from '../../lib/client/project';
import { speakersFor } from '../../lib/client/voices';
import { chatPrompt, suggestLanguage } from '../../lib/client/words';
import { SAMPLES } from '../../lib/samples';
import { LANGUAGES, LIMITS } from '../../lib/types';
import type { Language } from '../../lib/types';

const TE = 'te-IN';
const open = () => openEpisode(emptyProject(), SAMPLES[0].episode, SAMPLES[0].script);
const allMade = (project: Project, language: Language = TE) => {
  const version = project.versions[language]!;
  const have = new Set<string>();
  for (const line of linesOf(version.episode)) {
    const key = clipKey(project, version.episode, line)!;
    have.add(key);
    version.made[line.id] = key;
  }
  return have;
};
const states = (project: Project, have: Set<string>) =>
  Object.fromEntries(linesOf(project.versions[TE]!.episode).map((line) => [line.id, clipState(project, project.versions[TE]!, line, have)]));
const changed = (project: Project, have: Set<string>) => Object.entries(states(project, have)).filter(([, state]) => state !== 'current');

test('editing one line marks only that line, and undoing it brings the clip back', () => {
  const project = open();
  const have = allMade(project);
  assert.deepEqual(changed(project, have), []);
  const text = linesOf(project.versions[TE]!.episode)[1].text;
  const edited = editEpisode(project, TE, setLine('line-2', { text: 'కొత్త మాట' }));
  assert.deepEqual(changed(edited, have), [['line-2', 'outdated']]);
  assert.deepEqual(linesToMake(edited, edited.versions[TE]!, have).map((line) => line.id), ['line-2']);
  assert.deepEqual(changed(editEpisode(edited, TE, setLine('line-2', { text })), have), []);
});

test('a new voice marks only that character, and the older-voice switch marks nothing', () => {
  const project = open();
  const have = allMade(project);
  const ramu = project.versions[TE]!.episode.characters[1];
  const faster = editEpisode(project, TE, setCharacter('ramu', { voice: { ...ramu.voice, pace: 1.3 } }));
  const ramuLines = linesOf(faster.versions[TE]!.episode).filter((line) => line.characterId === 'ramu').map((line) => line.id);
  assert.deepEqual(changed(faster, have).map(([id]) => id), ramuLines);
  const aged = editEpisode(project, TE, setCharacter('ramu', { voice: { ...ramu.voice, aged: true } }));
  assert.deepEqual(changed(aged, have), []);
  assert.notEqual(renderSignature(aged, aged.versions[TE]!, have), renderSignature(project, project.versions[TE]!, have));
});

test('names, moods, effects and spaces never cost a new voice', () => {
  const project = open();
  const have = allMade(project);
  let next = editEpisode(project, TE, setCharacter('ramu', { name: 'Ram' }));
  next = editEpisode(next, TE, setLine('line-1', { effect: 'bell' }));
  next = editEpisode(next, TE, (episode) => setLine('line-3', { text: `${linesOf(episode)[2].text}  ` })(episode));
  assert.deepEqual(changed(next, have), []);
});

test('an out-of-date line keeps its old recording, and a new line is left out of the mix', () => {
  const project = open();
  const have = allMade(project);
  let next = editEpisode(project, TE, setLine('line-2', { text: 'మారింది' }));
  next = editEpisode(next, TE, insertLine('scene-1', 1, { id: 'new', characterId: 'ramu', text: 'హాయ్' }));
  const version = next.versions[TE]!;
  assert.equal(playableKey(next, version, linesOf(version.episode)[2], have), version.made['line-2']);
  assert.ok(!linesOf(playableEpisode(next, version, have)).some((line) => line.id === 'new'));
  assert.deepEqual({ ...tally(next, version, have), characters: 0 }, { total: 13, current: 11, outdated: 1, none: 1, empty: 0, characters: 0 });
});

test('a new take gets its own key', () => {
  const project = open();
  const { episode } = project.versions[TE]!;
  const line = linesOf(episode)[0];
  const next = addTake(project, episode, line);
  assert.notEqual(clipKey(next, episode, line), clipKey(project, episode, line));
  assert.equal(clipKey(project, episode, line, 1), clipKey(next, episode, line));
});

test('limits hold for lines and characters', () => {
  let project = open();
  for (let i = 0; i < 100; i++) project = editEpisode(project, TE, insertLine('scene-1', 0, { id: `n${i}`, characterId: 'ramu', text: 'a' }));
  assert.equal(linesOf(project.versions[TE]!.episode).length, LIMITS.lines);
  assert.equal(removeCharacter('ramu')(SAMPLES[0].episode), SAMPLES[0].episode);
  assert.equal(linesOf(removeLine('line-1')(SAMPLES[0].episode)).length, 11);
});

test('a translation keeps the original, notices later changes and can be removed', () => {
  const project = addTranslation(open(), { ...SAMPLES[0].episode, language: 'hi-IN' }, SAMPLES[0].episode);
  assert.equal(project.active, 'hi-IN');
  assert.equal(changedSinceTranslation(project, 'hi-IN'), 0);
  let next = editEpisode(project, TE, setLine('line-1', { text: 'మారింది' }));
  next = editEpisode(next, TE, removeLine('line-4'));
  assert.equal(changedSinceTranslation(next, 'hi-IN'), 2);
  assert.equal(removeVersion(next, 'hi-IN').active, TE);
  assert.equal(removeVersion(next, TE), next);
});

test('saved work comes back unchanged, and damaged data is refused', () => {
  const project = addTranslation(open(), { ...SAMPLES[0].episode, language: 'hi-IN' }, SAMPLES[0].episode);
  allMade(project);
  assert.deepEqual(parseProject(JSON.stringify(project)), JSON.parse(JSON.stringify({ ...project, versions: Object.fromEntries(Object.entries(project.versions).map(([code, version]) => [code, { ...version, voiced: false }])) })));
  for (const bad of [null, '', '{', '[]', '{"schema":2,"script":""}', '{"schema":1}']) assert.equal(parseProject(bad), null);
  const broken = JSON.parse(JSON.stringify(project));
  broken.versions[TE].episode.scenes[0].lines[0].characterId = 'nobody';
  const read = parseProject(JSON.stringify(broken))!;
  assert.equal(read.source, null);
  assert.equal(read.script, project.script);
});

test('switching language stays at the same moment of the same line', () => {
  const line = (lineId: string, start: number, end: number) => ({ lineId, characterId: 'a', text: '', start, end });
  const from = [line('a', 1, 3), line('b', 4, 8)];
  const to = [line('a', 1, 5), line('b', 6, 16)];
  assert.equal(samePlace(from, to, 6), 11);
  assert.equal(samePlace(from, to, 0.5), 0.5);
  assert.equal(samePlace(from, to, 3.5), 5.5);
  assert.equal(samePlace(from, [to[0]], 6), 5);
});

test('both samples fit the limits and open with every line assigned', () => {
  for (const { episode, script } of SAMPLES) {
    const lines = linesOf(episode);
    assert.ok(lines.length >= 8 && lines.length <= 12 && script.length <= LIMITS.scriptChars);
    assert.equal(new Set(lines.map((line) => line.id)).size, lines.length);
    for (const line of lines) assert.ok(script.includes(line.text) && episode.characters.some((character) => character.id === line.characterId));
  }
});

test('every language has voices, and the script language is suggested from its letters', () => {
  for (const code of Object.keys(LANGUAGES) as Language[]) assert.ok(speakersFor(code).length >= 3);
  assert.equal(suggestLanguage(SAMPLES[0].script, 'hi-IN'), 'te-IN');
  assert.equal(suggestLanguage(SAMPLES[0].script, 'te-IN'), null);
  assert.equal(suggestLanguage('यह एक छोटी सी कहानी है और बहुत अच्छी है', 'mr-IN'), null);
  assert.match(chatPrompt('Tamil'), /Tamil script/);
});
