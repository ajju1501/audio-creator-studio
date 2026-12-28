'use client';
import { useEffect, useRef, useState } from 'react';
import { dubResult, dubStatus, startDub } from '../lib/client/api';
import { putSoundOn, soundOf } from '../lib/client/dub';
import { NATIVE } from '../lib/client/words';
import { DUB_SECONDS, DUB_VOICES, LANGUAGES } from '../lib/types';
import type { DubVoice, Language } from '../lib/types';
import { Art, Burst, Field, Icon, Problem, Spinner } from './bits';
import { download } from './use-studio';

interface Clip { file: File; url: string; wav: Blob; seconds: number }
interface Dub { ticket: string; to: Language; url: string; file: Blob; joined: boolean }
type Step = 'sending' | 'dubbing' | 'joining';

const ASK_EVERY_MS = 3000;
const GIVE_UP_MS = 15 * 60_000;
const CODES = Object.keys(LANGUAGES) as Language[];
const languageName = (code: Language) => (code === 'en-IN' ? 'English' : `${NATIVE[code]} ${LANGUAGES[code]}`);
const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.');
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

/** Dubs already paid for, so asking for the same one again carries on instead of paying twice. Survives a reload. */
const tickets = {
  read: (): Record<string, string> => { try { return JSON.parse(sessionStorage.getItem('dubs') ?? '{}'); } catch { return {}; } },
  get: (key: string): string | undefined => tickets.read()[key],
  set: (key: string, ticket: string) => { try { sessionStorage.setItem('dubs', JSON.stringify({ ...tickets.read(), [key]: ticket })); } catch { /* Private windows may refuse. */ } },
};

export function DubApp() {
  const [clip, setClip] = useState<Clip | null>(null);
  const [opening, setOpening] = useState(false);
  const [from, setFrom] = useState<Language | 'auto'>('auto');
  const [to, setTo] = useState<Language>('hi-IN');
  const [voice, setVoice] = useState<DubVoice>('priya');
  const [step, setStep] = useState<Step | null>(null);
  const [progress, setProgress] = useState(0);
  const [dub, setDub] = useState<Dub | null>(null);
  const [original, setOriginal] = useState(false);
  const [problem, setProblem] = useState('');
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const work = useRef<AbortController | null>(null);

  useEffect(() => () => work.current?.abort(), []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);
  useEffect(() => () => { if (dub) URL.revokeObjectURL(dub.url); }, [dub]);
  useEffect(() => {
    if (!step) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [step]);

  const open = async (file?: File) => {
    if (!file || opening) return;
    setProblem('');
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)) return setProblem('Please choose a video file, such as an MP4 or MOV.');
    setOpening(true);
    try {
      const sound = await soundOf(file);
      setClip({ file, url: URL.createObjectURL(file), ...sound });
      setDub(null);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setOpening(false);
    }
  };

  const make = async () => {
    if (!clip) return;
    const { signal } = (work.current = new AbortController());
    setProblem('');
    setProgress(0);
    setStep('sending');
    try {
      const key = [clip.file.name, clip.file.size, clip.file.lastModified, from, to, voice].join('|');
      const ticket = tickets.get(key) ?? await startDub({ audio: clip.wav, from, to, voice }, signal);
      tickets.set(key, ticket);
      setStep('dubbing');
      for (const began = Date.now(); ;) {
        const status = await dubStatus(ticket, signal);
        setProgress((before) => Math.max(before, status.progress));
        if (status.ready) break;
        if (Date.now() - began > GIVE_UP_MS) throw new Error('This is taking too long. Try again in a few minutes with the same choices, and it carries on.');
        await wait(ASK_EVERY_MS, signal);
      }
      setStep('joining');
      const sound = await (await dubResult(ticket, 'audio', signal)).arrayBuffer();
      const video = await putSoundOn(clip.file, sound.slice(0), clip.seconds).catch(() => null);
      if (signal.aborted) return;
      const file = video ?? new Blob([sound], { type: 'audio/wav' });
      setDub({ ticket, to, file, joined: Boolean(video), url: URL.createObjectURL(file) });
      setOriginal(false);
    } catch (error) {
      if (!signal.aborted) setProblem(messageOf(error));
    } finally {
      if (!signal.aborted) setStep(null);
    }
  };
  const stop = () => {
    work.current?.abort();
    setStep(null);
    setProblem('Stopped. If you start it again with the same choices, it carries on.');
  };

  const name = clip ? clip.file.name.replace(/\.[^.]+$/, '') : '';
  const subtitles = async () => {
    if (!dub) return;
    try {
      download(await (await dubResult(dub.ticket, 'srt')).blob(), `${name} - ${LANGUAGES[dub.to]}.srt`);
    } catch (error) {
      setProblem(messageOf(error));
    }
  };

  if (step && clip) return <Working step={step} progress={progress} to={to} seconds={clip.seconds} stop={stop} />;
  return (
    <main className="wide dub">
      <h1>{dub ? <>It speaks {LANGUAGES[dub.to]}!</> : <>Dub my video</>}</h1>
      {!dub && <p className="lead">Your video, speaking another Indian language. The picture never leaves your device: only the sound is sent.</p>}
      {problem && <Problem>{problem}</Problem>}
      <input ref={picker} type="file" accept="video/*,.mov,.m4v,.mkv" hidden aria-label="Video file" onChange={(event) => { void open(event.target.files?.[0]); event.target.value = ''; }} />
      {!clip && (
        <button type="button" className="drop" data-over={over || undefined} disabled={opening} onClick={() => picker.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(event) => { event.preventDefault(); setOver(false); void open(event.dataTransfer.files[0]); }}>
          <Art name="tv" />
          <strong>{opening ? <><Spinner /> Opening…</> : <>Choose a video</>}</strong>
          <span>MP4 or MOV. We dub the first {DUB_SECONDS} seconds. One person speaking works best.</span>
        </button>
      )}
      {!clip && <Example />}
      {clip && (
        <div className="dub-desk">
          <div className="screen">
            {dub && !dub.joined && !original
              ? <audio key={dub.url} src={dub.url} controls aria-label="The dubbed sound" />
              : <video key={dub && !original ? dub.url : clip.url} src={dub && !original ? dub.url : clip.url} controls playsInline aria-label={dub && !original ? `Your video in ${LANGUAGES[dub.to]}` : 'Your video'} />}
            {dub && (
              <div className="ways" role="group" aria-label="Which sound to play">
                <button type="button" aria-pressed={!original} onClick={() => setOriginal(false)}>{LANGUAGES[dub.to]}</button>
                <button type="button" aria-pressed={original} onClick={() => setOriginal(true)}>Original</button>
              </div>
            )}
          </div>
          <div className="dub-side">
            {dub && (
              <section className="dub-files" aria-label="Downloads">
                {!dub.joined && <p className="hint">This browser could not put the sound on this video. Download the sound and add it in your video editor.</p>}
                <button type="button" className="main" onClick={() => download(dub.file, `${name} - ${LANGUAGES[dub.to]}.${dub.joined ? 'mp4' : 'wav'}`)}><Icon name="save" /> Download the {dub.joined ? 'video' : 'sound'}</button>
                <button type="button" onClick={() => void subtitles()}><Icon name="text" /> Subtitles</button>
                <p className="hint">The voice is AI-generated. Please say so where you post it.</p>
              </section>
            )}
            <section className="dub-choices" aria-label={dub ? 'Dub it again' : 'Your choices'}>
              {dub && <h2>One more?</h2>}
              <Field label="The video speaks">
                <select value={from} onChange={(event) => { const next = event.target.value as Language | 'auto'; setFrom(next); if (next === to) setTo(next === 'hi-IN' ? 'te-IN' : 'hi-IN'); }}>
                  <option value="auto">Find it for me</option>
                  {CODES.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
                </select>
              </Field>
              <Field label="Make it speak">
                <select value={to} onChange={(event) => setTo(event.target.value as Language)}>{CODES.filter((code) => code !== from).map((code) => <option key={code} value={code}>{languageName(code)}</option>)}</select>
              </Field>
              <Field label="In the voice of">
                <select value={voice} onChange={(event) => setVoice(event.target.value as DubVoice)}>{Object.entries(DUB_VOICES).map(([id, about]) => <option key={id} value={id}>{about}</option>)}</select>
              </Field>
              <button type="button" className={dub ? '' : 'main'} onClick={() => void make()}><Icon name="voice" /> {dub ? 'Dub it again' : 'Dub my video'}</button>
              <button type="button" className="quiet" disabled={opening} onClick={() => picker.current?.click()}><Icon name="upload" /> {opening ? 'Opening…' : 'Use another video'}</button>
              {!dub && <p className="hint">Only dub a video you made or have permission to use.</p>}
            </section>
          </div>
        </div>
      )}
      <footer><span>Dubbing by Sarvam AI</span><span>The voices are AI-generated.</span></footer>
    </main>
  );
}

/** A clip of our own film, dubbed on this page. Switching keeps the place, so the two voices are easy to compare. */
function Example() {
  const film = useRef<HTMLVideoElement>(null);
  const [language, setLanguage] = useState<'hindi' | 'english'>('hindi');
  const carryOn = useRef<{ at: number; playing: boolean } | null>(null);
  const change = (to: typeof language) => {
    if (to === language || !film.current) return;
    carryOn.current = { at: film.current.ended ? 0 : film.current.currentTime, playing: !film.current.paused || film.current.ended };
    setLanguage(to);
  };
  return (
    <section className="dub-example" aria-labelledby="example-title">
      <div>
        <h2 id="example-title">See one we dubbed</h2>
        <p className="lead">This clip spoke English. We dropped it in here and picked Hindi. Press play, then switch while it talks.</p>
        <div className="ways" role="group" aria-label="Language of the example">
          <button type="button" aria-pressed={language === 'hindi'} onClick={() => change('hindi')}><span lang="hi">{NATIVE['hi-IN']}</span> Dubbed</button>
          <button type="button" aria-pressed={language === 'english'} onClick={() => change('english')}>Original</button>
        </div>
      </div>
      <div className="screen">
        <video ref={film} src={`/dub/${language}.mp4`} poster="/dub/poster.jpg" controls playsInline preload="metadata" width={960} height={540}
          aria-label={language === 'hindi' ? 'Example video, dubbed in Hindi' : 'Example video, the original in English'}
          onLoadedMetadata={(event) => {
            if (!carryOn.current) return;
            const { at, playing } = carryOn.current;
            carryOn.current = null;
            event.currentTarget.currentTime = at;
            if (playing) void event.currentTarget.play().catch(() => { /* The visitor can press play. */ });
          }} />
      </div>
    </section>
  );
}

function Working({ step, progress, to, seconds, stop }: { step: Step; progress: number; to: Language; seconds: number; stop: () => void }) {
  const steps: { id: Step; name: string; about: string }[] = [
    { id: 'sending', name: 'Sending the sound', about: `${Math.round(seconds)} seconds. The picture stays with you.` },
    { id: 'dubbing', name: `Speaking ${LANGUAGES[to]}`, about: 'Sarvam listens, translates and speaks. Usually a minute or two.' },
    { id: 'joining', name: 'Putting it on your video', about: 'Right here in your browser' },
  ];
  const now = steps.findIndex(({ id }) => id === step);
  return (
    <main className="cooking">
      <div className="wide">
        <div className="spin dub-spin" aria-hidden="true"><Burst /><Art name="tv" /><span className="strip">{['Sending', 'Dubbing', 'Joining'][now]}</span></div>
        <div className="steps">
          <h2>Dubbing your video…</h2>
          <ol>
            {steps.map(({ id, name, about }, i) => (
              <li key={id} data-step={i < now ? 'done' : i === now ? 'now' : 'next'} aria-current={i === now ? 'step' : undefined}>
                <b aria-hidden="true">{i < now ? '✓' : i + 1}</b>
                <div><strong>{name}</strong><span>{about}</span>{i === 1 && now === 1 && <progress value={progress > 0 && progress < 100 ? progress : undefined} max={100} aria-label="Dubbing" />}</div>
                {i === now && <i className="beat" aria-hidden="true"><i /><i /><i /><i /><i /></i>}
              </li>
            ))}
          </ol>
          <p className="unseen" role="status">{steps[now].name}</p>
          {now < 2 && <div className="row"><button type="button" onClick={stop}>Stop</button></div>}
        </div>
      </div>
    </main>
  );
}
