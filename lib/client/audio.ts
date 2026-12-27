// Loads the audio engine only when it is first needed.
import type { BuildZip, RenderEpisode, ToMp3, ToSrt } from '../types';

export interface AudioEngine { renderEpisode: RenderEpisode; toMp3: ToMp3; buildZip: BuildZip; toSrt: ToSrt }

let loading: Promise<AudioEngine> | undefined;

export function audioEngine(): Promise<AudioEngine> {
  loading ??= import('../audio').then((engine): AudioEngine => engine).catch(() => {
    loading = undefined;
    throw new Error('The audio mixer did not load. Check your internet connection and try again.');
  });
  return loading;
}
