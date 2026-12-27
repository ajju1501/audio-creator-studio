'use client';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { dictate, shape } from '../lib/client/api';
import { languageCodes } from '../lib/client/project';
import { MAX_MINUTES, piecesOf } from '../lib/client/recording';
import { NATIVE, clock } from '../lib/client/words';
import { LANGUAGES } from '../lib/types';
import type { Language } from '../lib/types';
import { Burst, Field, Icon, Problem, Spinner } from './bits';

const BARS = 48;
type Stage = { name: 'idle' } | { name: 'recording'; stop: () => void } | { name: 'working'; what: string; stop: AbortController };

/** Tell a story aloud, or bring a voice note. Dictate writes it down, then it becomes a script with a line for each character. */
export function Tell({ language, onLanguage, onScript }: {
  language: Language; onLanguage: (language: Language) => void; onScript: (script: string, note: string) => void;
}) {
  const [stage, setStage] = useState<Stage>({ name: 'idle' });
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [last, setLast] = useState<Blob | null>(null); // Kept for "Try again", so nobody has to tell a story twice.
  const [levels, setLevels] = useState<number[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const gone = useRef<() => void>(undefined);
  useEffect(() => () => gone.current?.(), []);

  const work = async (recording: Blob) => {
    const stop = new AbortController();
    gone.current = () => stop.abort();
    setLast(recording);
    setError('');
    try {
      setStage({ name: 'working', what: 'Listening to your story', stop });
      const pieces = await piecesOf(recording);
      setStage({ name: 'working', what: 'Writing down your words', stop });
      const told = (await Promise.all(pieces.map((piece) => dictate(piece, language, stop.signal)))).map((text) => text.trim()).filter(Boolean).join(' ');
      if (stop.signal.aborted) return;
      if (!told) throw new Error('We could not hear any words. Speak a little closer to the microphone and try again.');
      setStage({ name: 'working', what: 'Giving each character their lines', stop });
      const script = await shape({ story: told, language }, stop.signal).catch((reason: unknown) => {
        if (stop.signal.aborted) throw reason;
        return null;
      });
      if (stop.signal.aborted) return;
      onScript(script ?? told, script ? 'Your story is now a script. Change anything you like, then press Make my episode.' : 'Your words are in the box, but they could not be divided between the characters this time.');
    } catch (reason) {
      if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : 'Something went wrong. Try again.');
    } finally {
      setStage({ name: 'idle' });
    }
  };

  const record = async () => {
    setError('');
    setLast(null);
    let microphone: MediaStream;
    try {
      microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setError('The browser did not let us use the microphone. Allow it in the address bar, or upload a voice note instead.');
    }
    const recorder = new MediaRecorder(microphone);
    const parts: Blob[] = [];
    const context = new AudioContext();
    const meter = context.createAnalyser();
    meter.fftSize = 1024;
    context.createMediaStreamSource(microphone).connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const started = performance.now();
    setSeconds(0);
    setLevels([]);
    const timer = setInterval(() => {
      const passed = (performance.now() - started) / 1000;
      setSeconds(passed);
      meter.getFloatTimeDomainData(wave);
      const level = Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 6);
      setLevels((old) => [...old.slice(1 - BARS), level]);
      if (passed >= MAX_MINUTES * 60) finish();
    }, 120);
    const close = () => {
      clearInterval(timer);
      microphone.getTracks().forEach((track) => track.stop());
      void context.close();
    };
    const finish = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
    recorder.onstop = () => {
      close();
      void work(new Blob(parts, { type: recorder.mimeType }));
    };
    gone.current = () => { recorder.onstop = null; finish(); close(); };
    recorder.start(1000);
    setStage({ name: 'recording', stop: finish });
  };

  const recording = stage.name === 'recording';
  return (
    <div className="tell" data-stage={stage.name}>
      <input ref={picker} type="file" accept="audio/*,.opus,.ogg,.m4a" hidden aria-label="Voice note" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void work(file);
      }} />
      {stage.name === 'working' ? (
        <div className="tell-work" role="status">
          <Spinner /><p>{stage.what}</p>
          <button type="button" className="link" onClick={() => stage.stop.abort()}>Cancel</button>
        </div>
      ) : (
        <>
          <div className="mic-spot" style={{ '--level': recording ? levels.at(-1) ?? 0 : 0 } as CSSProperties}>
          {recording && <Burst />}
          <button type="button" className="mic" aria-label={recording ? 'Stop and make the script' : 'Start recording'} onClick={() => (recording ? stage.stop() : void record())}>
            <Icon name={recording ? 'stop' : 'mic'} />
          </button>
          </div>
          {recording ? (
            <div className="tell-live">
              <div className="meter" aria-hidden="true">{Array.from({ length: BARS }, (_, i) => <i key={i} style={{ height: `${8 + (levels[levels.length - BARS + i] ?? 0) * 92}%` }} />)}</div>
              <p><code role="timer">{clock(seconds)}</code> I’m listening… Press stop when the story ends.</p>
            </div>
          ) : (
            <div className="tell-text">
              <p className="tell-title">Tap and tell your story</p>
              <p className="hint">Any story, up to {MAX_MINUTES} minutes. We find the characters and give each one a voice.</p>
            </div>
          )}
        </>
      )}
      {stage.name === 'idle' && (
        <div className="tell-end">
          <Field label="I will speak in">
            <select value={language} onChange={(event) => onLanguage(event.target.value as Language)}>
              {languageCodes.map((code) => <option key={code} value={code}>{code === 'en-IN' ? 'English' : `${NATIVE[code]} ${LANGUAGES[code]}`}</option>)}
            </select>
          </Field>
          <button type="button" onClick={() => picker.current?.click()}><Icon name="upload" /> Upload a voice note</button>
        </div>
      )}
      {error && <Problem action={last && <button type="button" onClick={() => void work(last)}>Try again with this recording</button>}>{error}</Problem>}
    </div>
  );
}
