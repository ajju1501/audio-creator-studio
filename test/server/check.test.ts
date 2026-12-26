import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareWords } from '../../lib/server/check';
import type { Language } from '../../lib/types';

const fine: [string, string, string, Language][] = [
  ['punctuation and case', 'Wait... WHO is there?!', 'wait who is there', 'en-IN'],
  ['a small spelling change', 'దెయ్యం వచ్చి జడ వేస్తుంది!', 'దెయ్యం వచ్చి జడ వేస్తుందీ', 'te-IN'],
  ['words joined together', 'రాత్రి పూట బయటకు వెళ్ళకు', 'రాత్రిపూట బయటకి వెళ్లకు', 'te-IN'],
  ['numbers written as digits', 'मेरे पास पच्चीस आम हैं', 'मेरे पास 25 आम हैं', 'hi-IN'],
  ['Indian digits', 'मेरे पास २५ आम हैं', 'मेरे पास 25 आम हैं', 'hi-IN'],
  ['two ways to store one letter', 'लड़का पढ़ता है', 'लड़का पढ़ता है'.normalize('NFD'), 'hi-IN'],
  ['chandrabindu', 'हँस मत', 'हंस मत', 'hi-IN'],
  ['English words in Indian script', 'నేను school కి వెళ్తాను', 'నేను స్కూల్ కి వెళ్తాను', 'te-IN'],
  ['short forms', "I can't find it. I've looked, it wasn't there", 'I cannot find it. I have looked, it was not there', 'en-IN'],
  ['a laugh', 'హహహ! హిహిహి! ఈ నవ్వు చాలా?', 'హాహా ఈ నవ్వు చాలా', 'te-IN'],
  ['a hush', 'ష్ష్! విను', 'ష్ విను', 'te-IN'],
  ['a Tamil laugh', 'ஹஹஹ! ஹிஹிஹி! போதுமா?', 'ஹஹஹஹ போதுமா', 'ta-IN'],
  ['a sigh', 'Oh! Come here', 'come here', 'en-IN'],
];
for (const [name, expected, heard, language] of fine) {
  test(`not a mistake: ${name}`, () => assert.deepEqual(compareWords(expected, heard, language), []));
}

const wrong: [string, string, string, Language, string[]][] = [
  ['a dropped ending', 'అది గాలి రా భయపడకు నాన్నా', 'అది గాలి రా', 'te-IN', ['భయపడకు', 'నాన్నా']],
  ['a dropped word in the middle', 'నేను ఇంటికి ఎప్పుడూ రాను', 'నేను ఇంటికి రాను', 'te-IN', ['ఎప్పుడూ']],
  ['a different word', 'the tiger ate the mango', 'the tiger ate the potato', 'en-IN', ['mango']],
  ['a lost "not"', "I can't come home", 'I can come home', 'en-IN', ['not']],
  ['an uncle is not a laugh', 'मेरे काका आए', 'मेरे आए', 'hi-IN', ['काका']],
  ['a lost "she"', 'she came home', 'came home', 'en-IN', ['she']],
  ['a lost "no"', 'no one is here', 'one is here', 'en-IN', ['no']],
  ['silence', 'నమస్తే', '', 'te-IN', ['నమస్తే']],
];
for (const [name, expected, heard, language, missing] of wrong) {
  test(`a mistake: ${name}`, () => assert.deepEqual(compareWords(expected, heard, language), missing));
}
