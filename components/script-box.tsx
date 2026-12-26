'use client';
import { flushSync } from 'react-dom';
import { useRef, useState } from 'react';
import { languageCodes } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { readScript } from '../lib/client/files';
import { chatPrompt, suggestLanguage } from '../lib/client/words';
import { SAMPLES } from '../lib/samples';
import { LANGUAGES, LIMITS } from '../lib/types';
import type { Language } from '../lib/types';
import { Field, Icon, Problem, Spinner } from './bits';
import { studio } from './use-studio';
import type { Question } from './use-studio';

export function ScriptBox({ state, ask }: { state: State; ask: (question: Question) => void }) {
  const { project, work, workError } = state;
  const { script, scriptLanguage: language } = project;
  const hasEpisode = Boolean(project.source);
  const picker = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false); // Folded to one row while an episode is on screen.
  const [dropping, setDropping] = useState(false);
  const [fileError, setFileError] = useState('');
  const [copied, setCopied] = useState('');
  const length = [...script.trim()].length;
  const over = length - LIMITS.scriptChars;
  const suggested = suggestLanguage(script, language);
  const busy = work?.kind === 'analyze';
  const unfolded = open || busy || !hasEpisode;

  /** New text picks its own language when that is clear. The visitor can still change it. */
  const matchLanguage = (text: string) => {
    const found = suggestLanguage(text, language);
    if (found) studio.setScriptLanguage(found);
  };

  const openFile = async (picked: File | undefined) => {
    if (picker.current) picker.current.value = '';
    if (!picked || busy) return;
    setFileError('');
    try {
      const text = await readScript(picked);
      studio.setScript(text);
      matchLanguage(text);
      setOpen(true);
      studio.notify(`${picked.name} is in the script box.`, script.trim() && script !== text
        ? { undo: () => { studio.setScript(script); studio.setScriptLanguage(language); studio.dismissNotice(); } } : {});
    } catch (error) {
      setOpen(true);
      setFileError(error instanceof Error ? error.message : 'This file could not be read. Paste the text here.');
    }
  };

  const paste = () => {
    flushSync(() => setOpen(true)); // The box must exist before it can take the cursor.
    box.current?.focus();
    box.current?.select(); // Pasting replaces the old text.
  };

  const find = () => {
    const run = () => void studio.analyze().then(() => { if (!studio.getState().workError) setOpen(false); });
    if (!hasEpisode) return run();
    ask({
      title: 'Start a new episode?', action: 'Use this script', run,
      text: 'This replaces the episode on screen: its cast, your edits, every language and the voices made so far. Download what you want to keep first.',
    });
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
    <button type="button" disabled={busy} onClick={() => picker.current?.click()}><Icon name="upload" /> Upload file</button>
  );

  return (
    <section className="script-box" aria-label="Add your script" data-dropping={dropping || undefined}
      onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDropping(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false); }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setDropping(false);
        void openFile(event.dataTransfer.files[0]);
      }}>
      <input ref={picker} type="file" accept=".txt,.docx,text/plain" hidden aria-label="Script file" onChange={(event) => void openFile(event.target.files?.[0])} />
      <div className="script-head">
        <label className="script-label" htmlFor={unfolded ? 'script' : undefined}>{hasEpisode ? 'New script' : 'Your script'}</label>
        {unfolded ? (
          <div className="row">
            {upload}
            {length > 0 && <button type="button" className="quiet" disabled={busy} onClick={() => { studio.setScript(''); box.current?.focus(); }}>Clear</button>}
            {hasEpisode && !busy && <button type="button" className="quiet" onClick={() => { setOpen(false); setFileError(''); }}>Close</button>}
          </div>
        ) : (
          <div className="row"><button type="button" onClick={paste}><Icon name="plus" /> Paste script</button>{upload}</div>
        )}
      </div>
      {unfolded && (
        <>
          <textarea id="script" ref={box} className="script" lang={language} value={script} readOnly={busy} spellCheck={false}
            aria-describedby="script-count" aria-invalid={over > 0}
            placeholder={'Paste your story here, or drop a .txt or Word file.\n\nRamu: Grandma, what is that sound?\nGrandma: It is only the wind.'}
            onChange={(event) => { studio.setScript(event.target.value); setFileError(''); }}
            onPaste={() => requestAnimationFrame(() => matchLanguage(box.current?.value ?? ''))} />
          {fileError && <Problem>{fileError}</Problem>}
          <div className="script-tools">
            <p id="script-count" className={over > 0 ? 'count over' : 'count'}>
              {length.toLocaleString('en-IN')} of {LIMITS.scriptChars.toLocaleString('en-IN')} characters
              {over > 0 && `. Remove ${over.toLocaleString('en-IN')} to continue.`}
            </p>
            <button type="button" className="link" onClick={() => void copyPrompt()}>Copy a prompt for ChatGPT or Claude</button>
          </div>
          <p className="hint" role="status">{copied}</p>
          <div className="script-go">
            <Field label="Script language">
              <select value={language} disabled={busy} onChange={(event) => studio.setScriptLanguage(event.target.value as Language)}>
                {languageCodes.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
              </select>
            </Field>
            <button type="button" className="main" disabled={!length || over > 0 || Boolean(work)} onClick={find}>
              {busy ? <><Spinner /> Reading</> : 'Find characters'}
            </button>
            {busy && <button type="button" onClick={studio.cancel}>Cancel</button>}
          </div>
          {suggested && !busy && (
            <p className="hint">This looks like {LANGUAGES[suggested]}.{' '}
              <button type="button" className="link" onClick={() => studio.setScriptLanguage(suggested)}>Use {LANGUAGES[suggested]}</button>
            </p>
          )}
          <p className="hint" role="status">{busy ? 'Finding the characters, scenes and moods. A long script can take a minute.' : ''}</p>
          {workError && !busy && <Problem action={<button type="button" onClick={find}>Try again</button>}>{workError}</Problem>}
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
      <h2 id="samples-title">Or start from a story</h2>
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
