'use client';
import Link from 'next/link';
import { flushSync } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { languageCodes } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { shape } from '../lib/client/api';
import { MAX_FILES, readScripts } from '../lib/client/files';
import { chatPrompt, count, suggestLanguage } from '../lib/client/words';
import { needsReading, readLabel } from '../lib/labels';
import { LONGEST_SCRIPT, splitScript } from '../lib/parts';
import { SAMPLES } from '../lib/samples';
import { LANGUAGES, LIMITS } from '../lib/types';
import type { Language } from '../lib/types';
import { Art, Field, Icon, Problem, Spinner } from './bits';
import { Tell } from './tell';
import { studio } from './use-studio';
import type { Question } from './use-studio';

const WAYS = [
  { way: 'say', name: 'Say it', about: 'Talk like you talk to a friend', art: 'mic' },
  { way: 'write', name: 'Paste it', about: 'Any story, in 11 languages', art: 'clap' },
  { way: 'upload', name: 'Upload it', about: 'PDF, Word or text file', art: 'tape' },
] as const;

/** Where a story comes in: on the home page, on the start screen, and folded away while an episode is open. */
export function ScriptBox({ state, ask, home, open = false, setOpen = () => {} }: {
  state: State; ask: (question: Question) => void; home?: boolean; open?: boolean; setOpen?: (open: boolean) => void;
}) {
  const { project, ready, work, workError } = state;
  const { script, scriptLanguage: language } = project;
  const hasEpisode = Boolean(project.source);
  const picker = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [dropping, setDropping] = useState(false);
  const [fileError, setFileError] = useState('');
  const [files, setFiles] = useState<string[]>([]); // Names of the files in the box.
  const [reading, setReading] = useState<{ stop: AbortController; what: string } | null>(null);
  const [copied, setCopied] = useState('');
  const [mode, setMode] = useState<'say' | 'write' | null>(null); // Null until the visitor picks a way in.
  const oneGo = useRef(true); // What "Try again" should do.
  useEffect(() => { // The landing page links here with the microphone ready.
    if (!ready || new URLSearchParams(location.search).get('start') !== 'tell') return; // Saved work moves this box when it loads.
    history.replaceState(null, '', location.pathname);
    setOpen(true);
    setMode('say');
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const length = [...script.trim()].length;
  const over = length - LONGEST_SCRIPT;
  // Notes are taken out first, so the parts of a script are only known after it was read.
  const unread = useMemo(() => needsReading(script), [script]);
  const parts = useMemo(() => (over > 0 || unread ? [script] : splitScript(script)), [script, over, unread]);
  const [picked, setPicked] = useState<number | null>(null); // The part to open next. Usually the one after the part on screen.
  const part = Math.min(picked ?? (hasEpisode && project.part ? project.part + 1 : 1), parts.length);
  const next = hasEpisode && project.part && project.part < parts.length ? project.part + 1 : null;
  // A story in plain sentences, with nobody's name in front of their words.
  const prose = length >= 120 && length <= LIMITS.scriptChars && !script.split('\n').some((line) => readLabel(line));
  const suggested = suggestLanguage(script, language);
  const busy = work?.kind === 'analyze';
  const locked = busy || Boolean(reading);
  const telling = mode ? mode === 'say' : Boolean(home) && !length;
  const unfolded = home || open || locked || !hasEpisode;
  const choosing = !home && !hasEpisode && !mode && !length && !locked; // Four big cards, and nothing else to think about.
  const canGo = length > 0 && over <= 0 && !work && !reading;
  const adding = unfolded && length > 0; // Another file goes below what is in the box.
  const inBox = adding ? files : [];
  const full = inBox.length >= MAX_FILES;

  useEffect(() => () => reading?.stop.abort(), [reading]);

  /** New text picks its own language when that is clear. The visitor can still change it. */
  const matchLanguage = (text: string) => {
    const found = suggestLanguage(text, language);
    if (found) studio.setScriptLanguage(found);
  };

  const openFiles = async (list: FileList | null) => {
    const chosen = [...(list ?? [])]; // Copied first: clearing the picker empties its list.
    if (picker.current) picker.current.value = '';
    if (!chosen.length || locked) return;
    setFileError('');
    setMode('write');
    if (inBox.length + chosen.length > MAX_FILES) {
      return setFileError(`One episode can use up to ${MAX_FILES} files. ${inBox.length ? `You can add ${MAX_FILES - inBox.length} more.` : 'Pick fewer files.'}`);
    }
    const stop = new AbortController();
    setReading({ stop, what: chosen.length > 1 ? count(chosen.length, 'file') : chosen[0].name });
    try {
      const { text, names, problems } = await readScripts(chosen, stop.signal);
      if (studio.getState().project.script !== script) return; // A new script was started meanwhile.
      setFileError(problems.join(' '));
      if (!text) return;
      const whole = adding ? `${script.trimEnd()}\n\n${text}` : text;
      studio.setScript(whole);
      matchLanguage(whole);
      setFiles([...inBox, ...names]);
      if (!adding) setPicked(1);
      const fromPdf = names.some((name) => /\.pdf$/i.test(name)) ? ' Check the text: a letter in a PDF can be misread.' : '';
      studio.notify(`${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} in the script box.${fromPdf}`, script.trim() && script !== whole
        ? { undo: () => { studio.setScript(script); studio.setScriptLanguage(language); setFiles(inBox); studio.dismissNotice(); } } : {});
    } catch {
      // Stopped by the visitor.
    } finally {
      setReading(null);
    }
  };

  const paste = () => {
    flushSync(() => setMode('write')); // The box must exist before it can take the cursor.
    box.current?.focus();
  };

  /** Finds the characters and, in one go, also makes their voices. */
  const find = (number: number, all = false) => {
    oneGo.current = all;
    const run = () => void (all ? studio.makeEpisode(number) : studio.analyze(number)).then(() => {
      if (studio.getState().workError) return setOpen(true);
      setOpen(false);
      setPicked(null);
    });
    if (!hasEpisode) return run();
    if (project.part && number > 1) {
      return ask({
        title: `Open part ${number}?`, action: `Open part ${number}`, run,
        text: `It takes the place of part ${project.part} on screen, with its edits, languages and voices. Download part ${project.part} first if you want to keep it. Characters you have already met keep their voices.`,
      });
    }
    ask({
      title: 'Start a new episode?', action: 'Use this script', run,
      text: 'This replaces the episode on screen: its cast, your edits, every language and the voices made so far. Download what you want to keep first.',
    });
  };

  const fromTelling = (text: string, note: string) => {
    const before = script;
    studio.setScript(text);
    setMode('write');
    setFiles([]);
    setPicked(null);
    setFileError('');
    studio.notify(note, before.trim() ? { undo: () => { studio.setScript(before); studio.dismissNotice(); } } : {});
  };

  /** Gives a plain story a line for each speaker. */
  const divide = async () => {
    const stop = new AbortController();
    setFileError('');
    setReading({ stop, what: 'your story and giving each character their lines' });
    try {
      const text = await shape({ story: script.trim(), language }, stop.signal);
      if (studio.getState().project.script === script) fromTelling(text, 'Each character now has their own lines. Change anything, then press Make my episode.');
    } catch (error) {
      if (!stop.signal.aborted) setFileError(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    } finally {
      setReading(null);
    }
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(chatPrompt(LANGUAGES[language]));
      setCopied('Copied. Paste it into ChatGPT or Claude, then bring the script back here.');
    } catch {
      setCopied('Your browser did not allow copying. Ask for a story with every line written as “Name: words”.');
    }
  };

  const upload = (
    <button type="button" disabled={locked || full} onClick={() => picker.current?.click()}><Icon name={adding ? 'plus' : 'upload'} /> {adding ? 'Add another file' : 'Upload it'}</button>
  );

  if (!unfolded) {
    if (!project.part || parts.length < 2) return null;
    return (
      <div className="part-row"><p>Part {project.part} of {parts.length}</p>
        {next && <button type="button" className="main" disabled={Boolean(work)} onClick={() => find(next)}>Open part {next}</button>}</div>
    );
  }

  return (
    <section className="script-box" aria-label="Add your story" data-choosing={choosing || undefined} data-dropping={dropping || undefined}
      onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDropping(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false); }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setDropping(false);
        void openFiles(event.dataTransfer.files);
      }}>
      <input ref={picker} type="file" multiple accept=".txt,.docx,.pdf,text/plain,application/pdf" hidden aria-label="Script files" onChange={(event) => void openFiles(event.target.files)} />
      {choosing ? (
        <ul className="ways-in">
          {WAYS.map(({ way, name, about, art }) => (
            <li key={way}><button type="button" data-way={way} onClick={() => (way === 'upload' ? picker.current?.click() : way === 'say' ? setMode('say') : paste())}>
              <strong>{name}</strong><span>{about}</span><Art name={art} />
            </button></li>
          ))}
          <li><Link className="button" href="/dub" data-way="dub"><strong>Dub it</strong><span>Your video, new language</span><Art name="tv" /></Link></li>
        </ul>
      ) : (
        <div className="script-head">
          <div className="ways" role="group" aria-label="How to add your story">
            <button type="button" aria-pressed={telling} disabled={locked} onClick={() => setMode('say')}><Icon name="mic" /> Say it</button>
            <button type="button" aria-pressed={!telling} disabled={locked} onClick={paste}><Icon name="text" /> Paste it</button>
            {upload}
          </div>
          <div className="row">
            {!telling && length > 0 && <button type="button" className="quiet" disabled={locked} onClick={() => { studio.setScript(''); setMode('write'); setFiles([]); setPicked(null); setFileError(''); box.current?.focus(); }}>Clear</button>}
            {hasEpisode && !home && !locked && <button type="button" className="quiet" onClick={() => { setOpen(false); setFileError(''); }}>Close</button>}
          </div>
        </div>
      )}
      {!choosing && telling && <Tell language={language} onLanguage={(code) => studio.setScriptLanguage(code)} onScript={fromTelling} />}
      {!choosing && !telling && (
        <>
          <textarea id="script" ref={box} aria-label="Your story" className="script" lang={language} value={script} readOnly={locked} spellCheck={false}
            aria-describedby="script-count" aria-invalid={over > 0}
            placeholder={'Write or paste your story here, or drop up to 3 files: PDF, Word or .txt.\n\nRamu: Grandma, what is that sound?\nGrandma: It is only the wind.'}
            onChange={(event) => { studio.setScript(event.target.value); setFileError(''); if (!event.target.value.trim()) { setFiles([]); } }}
            onPaste={() => requestAnimationFrame(() => matchLanguage(box.current?.value ?? ''))} />
          {reading && (
            <p className="hint reading" role="status"><Spinner /> Reading {reading.what}
              <button type="button" className="link" onClick={() => reading.stop.abort()}>Cancel</button>
            </p>
          )}
          {fileError && <Problem>{fileError}</Problem>}
          {inBox.length > 0 && <p className="hint files">From {inBox.join(', ')}{full && `. That is the most files for one episode.`}</p>}
          <div className="script-tools">
            <p id="script-count" className={over > 0 ? 'count over' : 'count'}>
              {length.toLocaleString('en-IN')} of {LONGEST_SCRIPT.toLocaleString('en-IN')} characters
              {over > 0 && `. Remove ${over.toLocaleString('en-IN')} to continue.`}
            </p>
            <button type="button" className="link" onClick={() => void copyPrompt()}>Copy a prompt for ChatGPT or Claude</button>
          </div>
          <p className="hint" role="status">{copied}</p>
          {parts.length > 1 && (
            <div className="parts">
              <p>This script is long, so it becomes {parts.length} episodes. Make them one at a time. Nothing is cut, and each character keeps the same voice.</p>
              <Field label="Part to make">
                <select value={part} disabled={locked} onChange={(event) => setPicked(Number(event.target.value))}>
                  {parts.map((text, i) => <option key={i} value={i + 1}>Part {i + 1} of {parts.length}: {[...text.split('\n')[0]].slice(0, 40).join('')}</option>)}
                </select>
              </Field>
            </div>
          )}
          {prose && !locked && (
            <div className="prose">
              <p>This is a story in plain sentences. It sounds best when each character speaks for themselves.</p>
              <button type="button" onClick={() => void divide()}><Icon name="make" /> Turn it into dialogue</button>
            </div>
          )}
          <div className="script-go">
            <Field label="Story language">
              <select value={language} disabled={busy} onChange={(event) => studio.setScriptLanguage(event.target.value as Language)}>
                {languageCodes.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
              </select>
            </Field>
            <button type="button" className="main" disabled={!canGo} onClick={() => find(part, true)}>
              {busy ? <><Spinner /> Reading</> : <><Icon name="play" /> {parts.length > 1 ? `Make part ${part}` : 'Make my episode'}</>}
            </button>
            {!busy && <button type="button" disabled={!canGo} onClick={() => find(part)}>Check the cast first</button>}
            {busy && <button type="button" onClick={studio.cancel}>Cancel</button>}
          </div>
          {suggested && !busy && (
            <p className="hint">This looks like {LANGUAGES[suggested]}.{' '}
              <button type="button" className="link" onClick={() => studio.setScriptLanguage(suggested)}>Use {LANGUAGES[suggested]}</button>
            </p>
          )}
          <p className="hint" role="status">{busy ? 'Reading the whole script: who speaks, how each line should sound, and which notes are not for the listener. A long script can take a minute.' : ''}</p>
          {workError && !busy && <Problem action={<button type="button" onClick={() => find(part, oneGo.current)}>Try again</button>}>{workError}</Problem>}
        </>
      )}
    </section>
  );
}

export function Samples({ state, ask }: { state: State; ask: (question: Question) => void }) {
  const script = state.project.script.trim();
  const unsaved = script && !SAMPLES.some((sample) => sample.script.trim() === script);
  return (
    <section className="samples" aria-labelledby="samples-title">
      <h2 id="samples-title">Or play with a sample</h2>
      <p className="hint">Two short stories written for this app. Hear them at once in Telugu, Hindi, Tamil and English, then change anything.</p>
      <ul>
        {SAMPLES.map((sample) => (
          <li key={sample.id}>
            <button type="button" className="sample" onClick={() => {
              const run = () => void studio.openSample(sample);
              if (unsaved) ask({ title: 'Replace your script?', text: 'The text in the box will be replaced with this story.', action: 'Open the story', run });
              else run();
            }}>
              <strong lang="te">{sample.title}</strong>
              <span>{sample.about}</span>
              <span className="sample-lines" lang="te">{sample.episode.scenes[0].lines[0].text}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
