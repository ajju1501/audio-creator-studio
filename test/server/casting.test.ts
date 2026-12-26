import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APPROVED_TELUGU, castVoices } from '../../lib/casting';
import { ROLES } from '../../lib/server/analyze';
import { SPEAKERS } from '../../lib/server/speakers';
import { LANGUAGES, type Language, type Role } from '../../lib/types';

const languages = Object.keys(LANGUAGES) as Language[];
const person = (speaker: string) => speaker.split('_')[0];

test('the catalogue has all 261 speakers', () => assert.equal(SPEAKERS.size, 261));

test('the voices chosen by ear always go to the first Telugu girl, boy and grandmother', () => {
  const [woman, second, girl, boy, gran] = castVoices(['woman', 'man', 'girl', 'boy', 'grandmother', 'girl', 'boy', 'grandmother'], 'te-IN');
  assert.deepEqual([girl, boy, gran], [APPROVED_TELUGU.girl, APPROVED_TELUGU.boy, APPROVED_TELUGU.grandmother]);
  assert.ok(woman && second);
});

test('every language gives each role a real voice and a different person', () => {
  for (const language of languages) {
    const voices = castVoices(ROLES, language);
    voices.forEach((v) => assert.ok(SPEAKERS.has(v.speaker), v.speaker));
    assert.equal(new Set(voices.map((v) => person(v.speaker))).size, ROLES.length, language);
  }
});

test('eight characters of one role never sound the same', () => {
  for (const language of languages) {
    for (const role of ROLES) {
      const voices = castVoices(new Array<Role>(8).fill(role), language);
      voices.forEach((v) => assert.ok(SPEAKERS.has(v.speaker) && Math.abs(v.pitch) <= 0.5, v.speaker));
      assert.equal(new Set(voices.map((v) => JSON.stringify(v))).size, 8, `${language} ${role}`);
      assert.deepEqual(voices, castVoices(new Array<Role>(8).fill(role), language));
    }
  }
});

test('grandparents are slow, low and aged in every language', () => {
  for (const language of languages) {
    for (const v of castVoices(['grandmother', 'grandfather'], language)) {
      assert.ok(v.pace < 1 && v.pitch < 0 && v.aged, `${language} ${v.speaker}`);
    }
  }
});
