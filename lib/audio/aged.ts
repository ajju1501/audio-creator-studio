/**
 * The approved older-voice effect. Mirrors voice-test/age.mjs:
 * vibrato=f=5.5:d=0.1, tremolo=f=4.8:d=0.2, highpass=f=110, treble=g=-5:f=4500.
 */
export function agedChain(context: BaseAudioContext, output: AudioNode): AudioNode {
  // ffmpeg's vibrato moves a 5 ms delay line by depth x 5 ms, so 0.1 gives a 0.5 ms sweep.
  const delay = context.createDelay(0.01);
  delay.delayTime.value = 0.00475;
  const vibrato = context.createOscillator();
  vibrato.frequency.value = 5.5;
  const sweep = context.createGain();
  sweep.gain.value = 0.00025;
  vibrato.connect(sweep).connect(delay.delayTime);

  // ffmpeg's tremolo at depth 0.2 moves the gain between 0.8 and 1.
  const tremble = context.createGain();
  tremble.gain.value = 0.9;
  const tremolo = context.createOscillator();
  tremolo.frequency.value = 4.8;
  const depth = context.createGain();
  depth.gain.value = 0.1;
  tremolo.connect(depth).connect(tremble.gain);

  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 110;
  highpass.Q.value = 20 * Math.log10(Math.SQRT1_2); // Web Audio takes this Q in dB

  // The built-in high shelf has a fixed slope. ffmpeg uses Q 0.5, so set the same filter by hand.
  const a = 10 ** (-5 / 40);
  const w = (2 * Math.PI * 4500) / context.sampleRate;
  const cos = Math.cos(w);
  const s = 2 * Math.sqrt(a) * (Math.sin(w) / (2 * 0.5));
  const treble = context.createIIRFilter(
    [a * (a + 1 + (a - 1) * cos + s), -2 * a * (a - 1 + (a + 1) * cos), a * (a + 1 + (a - 1) * cos - s)],
    [a + 1 - (a - 1) * cos + s, 2 * (a - 1 - (a + 1) * cos), a + 1 - (a - 1) * cos - s],
  );

  delay.connect(tremble).connect(highpass).connect(treble).connect(output);
  vibrato.start();
  tremolo.start();
  return delay;
}
