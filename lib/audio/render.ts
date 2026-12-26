import type { RenderEpisode } from '../types';
import { agedChain } from './aged';
import { activeRms, applyGain, breathe, db, doubleRate, limit, soundBounds } from './dsp';
import { makeEffect } from './effects';
import { renderMusic } from './music/render';
import { hash } from './rng';
import { planEpisode, speechEnvelope } from './timeline';

const VOICE_RATE = 24000; // what Sarvam sends
const RATE = 48000; // video standard, and exactly twice the voice rate
const VOICE_LOUDNESS = db(-17);
const CEILING = db(-1.5); // leaves room for the small overshoot of MP3

const level = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1);

export const renderEpisode: RenderEpisode = async (episode, clips, options) => {
  const decoder = new OfflineAudioContext(1, 1, VOICE_RATE);
  const sounds: Record<string, { buffer: AudioBuffer; from: number; seconds: number }> = {};
  const lines = episode.scenes.flatMap((s) => s.lines);
  await Promise.all(lines.map(async ({ id }) => {
    if (!clips[id]?.byteLength) return;
    try {
      // Decoding empties the buffer it is given, so give it a copy.
      const buffer = await decoder.decodeAudioData(clips[id].slice(0));
      const [a, b] = soundBounds(buffer.getChannelData(0), VOICE_RATE);
      if (b > a) sounds[id] = { buffer, from: a / VOICE_RATE, seconds: (b - a) / VOICE_RATE };
    } catch {
      console.warn(`Skipped line ${id}: its voice clip could not be read.`);
    }
  }));

  const plan = planEpisode(episode, Object.fromEntries(Object.entries(sounds).map(([id, s]) => [id, s.seconds])), options.gapSeconds);
  if (!plan.timeline.length) throw new Error('There are no voice clips to mix yet.');
  const voiceLength = Math.ceil(plan.duration * VOICE_RATE);
  const length = voiceLength * 2;
  const seed = hash(`${episode.title}|${episode.language}|${lines.map((l) => l.text).join('|')}`);

  const music = await renderMusic({ language: episode.language, scenes: plan.scenes, speech: plan.speech, seed, level: level(options.music), length, rate: RATE });

  const effects = new AudioBuffer({ numberOfChannels: 1, length, sampleRate: RATE });
  const effectData = effects.getChannelData(0);
  const effectLevel = level(options.effects);
  plan.effects.forEach(({ effect, at }, n) => {
    const sound = makeEffect(effect, RATE, seed + n);
    const offset = Math.round(at * RATE);
    for (let i = 0; i < sound.length && offset + i < length; i++) effectData[offset + i] += sound[i] * effectLevel;
  });
  if (plan.effects.length) {
    // A long effect sinks 14 dB behind the words and returns only after them.
    applyGain([effectData], RATE, speechEnvelope(plan.speech, 0.2, 0.4, 0.8).map(([t, a]): [number, number] => [t, db(-14 * a)]));
    applyGain([effectData], RATE, [[length / RATE - 2.2, 1], [length / RATE - 0.05, 0]]);
  }
  await breathe();

  const mix = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: RATE });
  const out = [mix.getChannelData(0), mix.getChannelData(1)];
  out.forEach((channel, c) => {
    const m = music.getChannelData(c);
    for (let i = 0; i < length; i++) channel[i] = m[i] + effectData[i];
  });

  const voices: Record<string, AudioBuffer> = {};
  for (const character of episode.characters) {
    const mine = plan.timeline.filter((l) => l.characterId === character.id);
    if (!mine.length) { voices[character.id] = new AudioBuffer({ length: voiceLength, sampleRate: VOICE_RATE }); continue; }
    // One gain per character: voices match each other, but a whisper stays quieter than a shout.
    const rms = Math.sqrt(mine.reduce((sum, l) => sum + activeRms([sounds[l.lineId].buffer.getChannelData(0)], VOICE_RATE) ** 2, 0) / mine.length);
    const context = new OfflineAudioContext(1, voiceLength, VOICE_RATE);
    const gain = context.createGain();
    gain.gain.value = level(options.voice) * Math.min(6, VOICE_LOUDNESS / (rms || 1));
    gain.connect(context.destination);
    const input = character.voice.aged ? agedChain(context, gain) : gain;
    for (const l of mine) {
      const { buffer, from, seconds } = sounds[l.lineId];
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(input);
      source.start(l.start, from, seconds);
    }
    const track = await context.startRendering();
    voices[character.id] = track;
    const data = track.getChannelData(0);
    for (const l of mine) {
      const from = Math.max(0, Math.floor((l.start - 0.02) * VOICE_RATE));
      const to = Math.min(voiceLength, Math.ceil((l.end + 0.1) * VOICE_RATE));
      // Two lines of one character may sit closer than the margin, so never add a part twice.
      const next = mine[mine.indexOf(l) + 1];
      const stop = next ? Math.min(to, Math.max(from, Math.floor((next.start - 0.02) * VOICE_RATE))) : to;
      const high = doubleRate(data, from, stop);
      for (const channel of out) for (let i = 0; i < high.length; i++) channel[from * 2 + i] += high[i];
    }
    await breathe();
  }
  limit(out, RATE, CEILING);
  return { duration: length / RATE, timeline: plan.timeline, mix, music, effects, voices };
};
