// Dubs a video without sending the picture anywhere: only its sound goes out, and the new voice is put back here in the browser.
import { DUB_SECONDS } from '../types';
import { toWav } from './recording';

const RATE = 44_100;
const MAX_MB = 200;

/** The start of the video's sound, as one channel. Throws an Error with a message for the visitor. */
export async function soundOf(video: Blob): Promise<{ wav: Blob; seconds: number }> {
  if (video.size > MAX_MB * 1024 * 1024) throw new Error(`This video is larger than ${MAX_MB} MB. Please make it shorter or smaller first.`);
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await video.arrayBuffer());
  } catch {
    throw new Error('We could not find any sound in this video. Try an MP4 file with someone speaking.');
  }
  const samples = new Float32Array(Math.min(audio.length, DUB_SECONDS * RATE));
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < samples.length; i++) samples[i] += channel[i] / audio.numberOfChannels;
  }
  const loudest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  if (samples.length < RATE || loudest < 0.01) throw new Error('We could not hear anyone in the first part of this video.');
  return { wav: toWav(samples, RATE), seconds: samples.length / RATE };
}

/** The same picture with the new sound, as an MP4. The picture is copied, so it loses no quality. */
export async function putSoundOn(video: Blob, sound: ArrayBuffer, seconds: number): Promise<Blob> {
  const { ALL_FORMATS, AudioBufferSource, BlobSource, BufferTarget, EncodedPacketSink, EncodedVideoPacketSource, Input, Mp4OutputFormat, Output, canEncodeAudio } = await import('mediabunny');
  const audio = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(sound);
  const codec = (await canEncodeAudio('aac', { numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate, bitrate: 160_000 })) ? 'aac' : 'opus';
  const input = new Input({ source: new BlobSource(video), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  const kind = track && (await track.getCodec());
  const config = track && (await track.getDecoderConfig());
  if (!track || !kind || !config) throw new Error('This video has a picture format we cannot copy.');
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const picture = new EncodedVideoPacketSource(kind);
  const voice = new AudioBufferSource({ codec, bitrate: 160_000 });
  output.addVideoTrack(picture, { rotation: await track.getRotation() });
  output.addAudioTrack(voice);
  await output.start();
  const first = Math.max(0, await track.getFirstTimestamp());
  let begun = false;
  for await (const packet of new EncodedPacketSink(track).packets()) {
    if (packet.timestamp > seconds + 0.3) break; // Frames are stored a little out of order, so a few extra are kept.
    if (packet.timestamp < 0) continue;
    await picture.add(first > 0 && first < 0.5 ? packet.clone({ timestamp: Math.max(0, packet.timestamp - first) }) : packet, begun ? undefined : { decoderConfig: config });
    begun = true;
  }
  if (!begun) throw new Error('This video has no picture to copy.');
  await voice.add(audio);
  await output.finalize();
  input.dispose();
  return new Blob([target.buffer!], { type: 'video/mp4' });
}
