// Decides how each line of a plain story should sound, when its author gave no directions.
// Sarvam Prism gives every option a probability, so a feeling is only used when it is a confident choice.
import { EMOTIONS } from '../types';
import type { Emotion, Episode } from '../types';
import { decide } from './sarvam';

const SURE = 0.6;
const PLAIN = 'plain';
const CRITERIA: Record<Emotion | typeof PLAIN, string> = {
  plain: 'Ordinary talk or story telling, with no strong feeling',
  whisper: 'Said secretly or very quietly, so that others do not hear',
  soft: 'Gentle and loving, or comforting someone',
  sad: 'Crying, grieving, lonely or disappointed',
  scared: 'Afraid, panicking or in danger',
  angry: 'Scolding, shouting or furious',
  excited: 'Amazed, thrilled or calling out with energy',
  happy: 'Laughing, joking or pleased',
  serious: 'A warning, a command or a grave truth',
};

export async function addFeelings(episode: Episode, visitor: string): Promise<Episode> {
  const people = new Map(episode.characters.map(({ id, name, role }) => [id, `${name} (${role})`]));
  const lines = episode.scenes.flatMap((scene) => scene.lines);
  const tellers = new Set(episode.characters.filter(({ role }) => role === 'narrator').map(({ id }) => id)); // A narrator tells the feelings, but does not act them.
  const open = lines.flatMap((line, i) => (line.emotion || tellers.has(line.characterId) ? [] : [{ line, number: i + 1 }]));
  if (!open.length) return episode;
  const story = lines.map((line, i) => `${i + 1}. ${people.get(line.characterId)}: ${line.text}`).join('\n');
  try {
    const answers = await decide(story, Object.fromEntries(open.map(({ line, number }) => [line.id, {
      instructions: `This is an audio drama. How should the actor say line ${number}?`, criteria: CRITERIA,
    }])), visitor);
    const feeling = (id: string) => {
      const answer = answers[id];
      return answer?.probability >= SURE ? EMOTIONS.find((emotion) => emotion === answer.choice) : undefined;
    };
    return { ...episode, scenes: episode.scenes.map((scene) => ({ ...scene, lines: scene.lines.map((line) => {
      const emotion = line.emotion ?? feeling(line.id);
      return emotion ? { ...line, emotion } : line;
    }) })) };
  } catch {
    return episode; // Feelings are an extra. The episode is complete without them.
  }
}
