// Two short original stories, written for this app. Each opens without calling the server.
import { APPROVED_TELUGU } from '../casting';
import type { Character, CheckResult, Effect, Episode, Language, Mood } from '../types';

export interface Sample { id: string; title: string; about: string; script: string; episode: Episode }

/** Ready-made voices and translations for a sample, in public/samples. Made by scripts/make-samples.mts. */
export interface Pack {
  episodes: Partial<Record<Language, Episode>>;
  clips: Partial<Record<Language, Record<string, { file: string; check: CheckResult }>>>;
}

const cast: Character[] = [
  { id: 'vasanthi', name: 'వాసంతి', role: 'girl', voice: APPROVED_TELUGU.girl },
  { id: 'ramu', name: 'రాము', role: 'boy', voice: APPROVED_TELUGU.boy },
  { id: 'ammamma', name: 'అమ్మమ్మ', role: 'grandmother', voice: APPROVED_TELUGU.grandmother },
];

type Part = { title: string; mood: Mood; lines: [who: string, text: string, effect?: Effect][] };

function sample(id: string, title: string, about: string, parts: Part[]): Sample {
  const name = (who: string) => cast.find((character) => character.id === who)!.name;
  let count = 0;
  return {
    id, title, about,
    script: [
      title,
      ...parts.map((part) => [part.title, ...part.lines.map(([who, text]) => `${name(who)}: ${text}`)].join('\n')),
    ].join('\n\n'),
    episode: {
      title, language: 'te-IN', characters: cast,
      scenes: parts.map((part, index) => ({
        id: `scene-${index + 1}`, title: part.title, mood: part.mood,
        lines: part.lines.map(([characterId, text, effect]) => ({ id: `line-${++count}`, characterId, text, ...(effect && { effect }) })),
      })),
    },
  };
}

export const SAMPLES: Sample[] = [
  sample('anklet', 'చింతచెట్టు గజ్జె', 'A lonely tamarind tree borrows an anklet', [
    { title: 'రాత్రి వినిపించిన చప్పుడు', mood: 'spooky', lines: [
      ['vasanthi', 'అమ్మమ్మా! నా కాలి గజ్జె ఒకటి కనిపించడం లేదు. పొద్దున్నుంచీ వెతుకుతున్నాను!'],
      ['ramu', 'ష్ష్! విను... చింతచెట్టు మీద ఘల్లు ఘల్లుమంటోంది. దెయ్యం నీ గజ్జె కట్టుకుంది!', 'wind'],
      ['vasanthi', 'అయితే రెండో గజ్జె ఎందుకు వదిలేసింది? దానికి ఒక్క కాలే ఉందా?'],
      ['ramu', 'అవును, అది ఒంటికాలి దెయ్యం! నాకేం భయం లేదు. నా మోకాళ్ళే వణుకుతున్నాయి.', 'heartbeat'],
    ] },
    { title: 'అమ్మమ్మ చెప్పిన కథ', mood: 'calm', lines: [
      ['ammamma', 'దెయ్యమూ లేదు, భూతమూ లేదు. ఇలా రండి, ఆ చెట్టు కథ చెబుతాను.'],
      ['ammamma', 'ఒంటరిగా అనిపిస్తే చింతచెట్టు పిల్లల గజ్జె ఒకటి అప్పు తీసుకుంటుందట. గాలి వీస్తే కట్టుకుని ఆడుతుందట.'],
      ['vasanthi', 'అయ్యో పాపం! మరి తిరిగి ఎలా ఇస్తుంది అమ్మమ్మా?'],
      ['ammamma', 'దాని కింద నిలబడి మనసారా నవ్వాలి. మన నవ్వు వింటే చెట్టు కూడా నవ్వుతుంది.'],
    ] },
    { title: 'చెట్టు కింద నవ్వులు', mood: 'playful', lines: [
      ['ramu', 'హహహ! హిహిహి! చెట్టుగారూ, ఈ నవ్వు చాలా? ఇంకా కావాలా?', 'whoosh'],
      ['vasanthi', 'గజ్జె నా ఒళ్ళో పడింది! అమ్మమ్మా, చెట్టు నిజంగానే నవ్వింది!', 'bell'],
      ['ramu', 'నా నెత్తి మీద చింతకాయ కూడా పడింది! ఇది కూడా అప్పేనా?', 'pop'],
      ['ammamma', 'అది వడ్డీ రా నాన్నా! పదండి, దాంతో రేపు పులిహోర చేస్తాను.'],
    ] },
  ]),
  sample('cloud', 'మేఘానికి జలుబు చేసింది', 'Thunder is only a cloud with a cold', [
    { title: 'ఉరుముల సాయంత్రం', mood: 'tense', lines: [
      ['ramu', 'అమ్మో! ఆకాశం విరిగిపోయింది! నా గాలిపటం ఇంకా బయటే ఉంది!', 'thunder'],
      ['vasanthi', 'ఆకాశం ఎక్కడైనా విరుగుతుందా రాము? కానీ అంత గట్టిగా ఎవరు అరిచారు అమ్మమ్మా?'],
    ] },
    { title: 'మేఘం కథ', mood: 'playful', lines: [
      ['ammamma', 'అది అరుపు కాదమ్మా, తుమ్ము! మన ఊరి మేఘానికి జలుబు చేసింది.'],
      ['ramu', 'మేఘానికి జలుబా? మరి దాని ముక్కు ఎక్కడుంది?'],
      ['ammamma', 'అదే దాని బాధ! ముక్కు ఎక్కడుందో తెలియక, ఊరంతా తిరుగుతూ తుమ్ముతోంది.'],
      ['vasanthi', 'అయితే వాన అంటే దాని ముక్కు కారడమా? ఛీ! నేను ఇందాకే తడిశాను!'],
      ['ammamma', 'దానికి మందు వేడి వేడి మిరియాల చారు. ఆ ఆవిరి పైకి వెళితే మేఘానికి హాయిగా ఉంటుంది.'],
    ] },
    { title: 'మిరియాల చారు', mood: 'happy', lines: [
      ['ramu', 'ఆవిరి పైకి వెళ్తోంది! మేఘంగారూ, వేడిగా ఉంది, ఊదుకుని తాగండి!', 'wind'],
      ['vasanthi', 'చూడండి, వాన ఆగిపోయింది! అదిగో, ఎండ కూడా వచ్చింది!', 'bell'],
      ['ramu', 'నా గాలిపటం దొరికింది! కానీ అది కూడా తుమ్ముతోంది... హాచ్!', 'pop'],
      ['ammamma', 'తుమ్మింది గాలిపటం కాదు రా, నువ్వే! రా, మిగిలిన చారు నీకే.'],
    ] },
  ]),
];
