'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { linesOf, tally } from '../lib/client/project';
import type { Version } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { speakerLabel } from '../lib/client/voices';
import { NATIVE, count } from '../lib/client/words';
import { SAMPLES } from '../lib/samples';
import { LANGUAGES } from '../lib/types';
import type { Language } from '../lib/types';
import { Cast } from './cast';
import { Download, Languages, Listen, MainAction, useTiming } from './listen';
import { GrowingText, Icon } from './bits';
import { Samples, ScriptBox } from './script-box';
import { Scenes } from './scenes';
import { studio, useQuestion, useStudio } from './use-studio';

function Hero({ state, version }: { state: State; version: Version }) {
  const { project } = state;
  const { episode } = version;
  const { track, duration } = useTiming(state, version);
  const versions = Object.keys(project.versions) as Language[];
  const { none, outdated } = tally(project, version, state.have);
  const finished = Boolean(track) && !state.work && none + outdated === 0; // Then the player just below has the play button.
  return (
    <div className="hero">
      <div className="hero-top">
        <div className="tabs" role="group" aria-label="Language">
          {versions.map((code) => (
            <button key={code} type="button" aria-pressed={code === episode.language} onClick={() => studio.show(code)}>
              <span lang={code}>{NATIVE[code]}</span>{code !== 'en-IN' && <small>{LANGUAGES[code]}</small>}
            </button>
          ))}
          <a href="#languages"><Icon name="plus" /> Language</a>
        </div>
        <ul className="cast-line">
          {episode.characters.map((character, dye) => (
            <li key={character.id} data-dye={dye}><strong>{character.name}</strong> <code>{speakerLabel(character.voice.speaker).split(',')[0]}</code></li>
          ))}
        </ul>
      </div>
      <p className="facts">{count(episode.scenes.length, 'scene')}<i />{count(linesOf(episode).length, 'line')}<i /><code>{track ? '' : '~'}{Math.round(duration)}s</code></p>
      <GrowingText className="title" lang={episode.language} value={episode.title} maxLength={120} aria-label="Episode title"
        onChange={(event) => studio.edit((old) => ({ ...old, title: event.target.value.replace(/\n/g, ' ') }))} />
      <div className="hero-end">
        <p className="lead">{version.voiced
          ? 'Your episode is ready to play. Change any line, voice or level, and download the files you need.'
          : 'Check the cast and the lines below, then make the voices. Music and effects are added for you.'}</p>
        <div className="row">{!finished && <MainAction state={state} version={version} />}<a className={finished ? 'button main' : 'button'} href="#downloads"><Icon name="save" /> Downloads</a></div>
      </div>
    </div>
  );
}

export function StudioApp() {
  const state = useStudio();
  const { question, dialog, ask, close } = useQuestion();
  const { project, notice, ready, notSaving } = state;
  const version = project.active ? project.versions[project.active] : undefined;
  const opened = version && project.source;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => studio.dismissNotice(), notice.undo || notice.bad ? 12_000 : 6_000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => { if (opened) window.scrollTo({ top: 0 }); }, [opened]);

  // The landing page links here with a story to open.
  useEffect(() => {
    if (!ready) return;
    const story = SAMPLES.find(({ id }) => id === new URLSearchParams(location.search).get('story'));
    if (!story) return;
    history.replaceState(null, '', location.pathname);
    const run = () => void studio.openSample(story);
    const { source, script } = studio.getState().project;
    if (source && script === story.script) return; // It is already open, perhaps with their own edits.
    if (!source && !script.trim()) run();
    else ask({ title: 'Open the sample story?', action: 'Open the story', run, text: 'It replaces the script and episode you were working on in this browser.' });
  }, [ready, ask]);

  const newScript = () => ask({
    title: 'Start a new script?', action: 'Start new script',
    run: () => {
      studio.startOver();
      requestAnimationFrame(() => document.getElementById('script')?.focus());
    },
    text: version
      ? 'This clears the episode on screen: its script, your edits, every language and all voices. Download what you want to keep first.'
      : 'This clears the text in the script box.',
  });

  return (
    <div className="app" data-open={version ? true : undefined}>
      <header className="top">
        <div className="wide">
          <h1 className="brand"><Link href="/">Audio Creator Studio</Link></h1>
          {version && (
            <nav aria-label="On this page">
              <a href="#studio">Studio</a><a href="#cast">Cast</a><a href="#downloads">Downloads</a><a href="#lines">Script</a><a href="#languages">Languages</a>
            </nav>
          )}
          <div className="top-end">
            {ready && (version || project.script.trim()) && (
              <button type="button" className="new-script" onClick={newScript}><Icon name="plus" /> New script</button>
            )}
            {version && <MainAction state={state} version={version} />}
          </div>
        </div>
      </header>

      {version ? (
        <main className="wide work">
          <ScriptBox state={state} ask={ask} onNew={newScript} />
          <Hero state={state} version={version} />
          <Listen state={state} version={version} />
          <Cast state={state} version={version} />
          <Download state={state} version={version} />
          <Scenes state={state} version={version} />
          <Languages state={state} version={version} ask={ask} />
        </main>
      ) : (
        <main className="wide begin">
          <div className="begin-top">
            <h2>Start with a story</h2>
            <p className="lead">Write it, upload it, or tell it aloud. You can check the cast and every line before any voice is made.</p>
          </div>
          <ScriptBox state={state} ask={ask} />
          <Samples state={state} ask={ask} />
        </main>
      )}

      <footer className="wide">
        <span>Built with Sarvam AI</span>
        {ready && (version || project.script.trim()) && (
          <span className={notSaving ? 'save bad' : 'save'} role={notSaving ? 'alert' : undefined}>
            {notSaving ? 'Not saved: this browser is out of space or blocks saving' : 'Saved in this browser'}
          </span>
        )}
      </footer>

      <div className="notices" role="status">
        {notice && (
          <div className="notice" data-bad={notice.bad || undefined} key={notice.id}>
            <p>{notice.text}</p>
            {notice.undo && <button type="button" onClick={notice.undo}>Undo</button>}
            <button type="button" onClick={studio.dismissNotice}>Close</button>
          </div>
        )}
      </div>

      <dialog ref={dialog} onClose={close} aria-labelledby="question-title">
        {question && (
          <>
            <h2 id="question-title">{question.title}</h2>
            <p>{question.text}</p>
            <div className="row">
              <button type="button" autoFocus onClick={close}>Keep my work</button>
              <button type="button" className="danger" onClick={() => { const { run } = question; close(); run(); }}>{question.action}</button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
