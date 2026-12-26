'use client';
import { useRef, useState } from 'react';
import { languageCodes } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { chatPrompt, decodeText, suggestLanguage } from '../lib/client/words';
import { SAMPLES } from '../lib/samples';
import { LANGUAGES, LIMITS } from '../lib/types';
import type { Language } from '../lib/types';
import { Field, Problem, Spinner } from './bits';
import { studio } from './use-studio';
import type { Question } from './use-studio';

export function ScriptBox({ state, ask }: { state: State; ask: (question: Question) => void }) {
  const { project, work, workError } = state;
  const { script, scriptLanguage: language } = project;
  const file = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState('');
  const [copied, setCopied] = useState('');
  const length = [...script.trim()].length;
  const over = length - LIMITS.scriptChars;
  const suggested = suggestLanguage(script, language);
  const busy = work?.kind === 'analyze';
  const hasEpisode = Boolean(project.source);

  const openFile = async (picked: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!picked) return;
    setFileError('');
    try {
      if (picked.size > 500_000) throw new Error();
      const text = decodeText(await picked.arrayBuffer());
      if (!text.trim()) return setFileError(`${picked.name} is empty. Choose another file.`);
      const use = () => studio.setScript(text);
      if (script.trim()) ask({ title: 'Replace the script?', text: `The text in the box will be replaced with ${picked.name}.`, action: 'Replace', run: use });
      else use();
    } catch {
      setFileError(`${picked.name} is not a plain text file. Save the script as .txt, or paste it here.`);
    }
  };

  const find = () => {
    const run = () => void studio.analyze();
    if (!hasEpisode) return run();
    ask({
      title: 'Find characters again?', action: 'Start again from the script', run,
      text: 'This replaces the cast, your edits, every language and the voices made so far.',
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

  return (
    <div className="script-box">
      <label className="script-label" htmlFor="script">Your script</label>
      <textarea id="script" className="script" lang={language} value={script} readOnly={busy} spellCheck={false}
        aria-describedby="script-count" aria-invalid={over > 0}
        placeholder={'Paste your story here.\n\nWriting each line as “Name: words” helps, but any story text works.'}
        onChange={(event) => studio.setScript(event.target.value)} />
      <div className="script-tools">
        <p id="script-count" className={over > 0 ? 'count over' : 'count'}>
          {length.toLocaleString('en-IN')} of {LIMITS.scriptChars.toLocaleString('en-IN')} characters
          {over > 0 && `. Remove ${over.toLocaleString('en-IN')} to continue.`}
        </p>
        <button type="button" className="quiet" disabled={busy} onClick={() => file.current?.click()}>Open a .txt file</button>
        <input ref={file} type="file" accept=".txt,text/plain" hidden onChange={(event) => void openFile(event.target.files?.[0])} />
        <button type="button" className="quiet" onClick={() => void copyPrompt()}>Copy a prompt for ChatGPT or Claude</button>
      </div>
      <p className="hint" role="status">{copied}</p>
      {fileError && <Problem>{fileError}</Problem>}
      <div className="script-go">
        <Field label="Script language">
          <select value={language} disabled={busy} onChange={(event) => studio.setScriptLanguage(event.target.value as Language)}>
            {languageCodes.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
          </select>
        </Field>
        <button type="button" className="main" disabled={!length || over > 0 || Boolean(work)} onClick={find}>
          {busy ? <><Spinner /> Reading</> : hasEpisode ? 'Find characters again' : 'Find characters'}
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
    </div>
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
