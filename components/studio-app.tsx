'use client';
import { useEffect } from 'react';
import { Cast } from './cast';
import { Dock } from './dock';
import { Download, Languages, Listen } from './listen';
import { Samples, ScriptBox } from './script-box';
import { Scenes } from './scenes';
import { studio, useQuestion, useStudio } from './use-studio';

export function StudioApp() {
  const state = useStudio();
  const { question, dialog, ask, close } = useQuestion();
  const { project, notice, ready, notSaving, work } = state;
  const version = project.active ? project.versions[project.active] : undefined;
  const opened = version && project.source;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => studio.dismissNotice(), notice.undo || notice.bad ? 12_000 : 6_000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => { if (opened) window.scrollTo({ top: 0 }); }, [opened]);

  const startOver = () => ask({
    title: 'Start over?', action: 'Delete and start over', run: () => studio.startOver(),
    text: 'The script, your edits, every language and all voices will be deleted from this browser. Download what you want to keep first.',
  });

  return (
    <div className="app" data-open={version ? true : undefined}>
      <header className="top">
        <h1>Audio Creator Studio</h1>
        {ready && (version || project.script.trim()) && (
          <div className="top-tools">
            <span className={notSaving ? 'save bad' : 'save'} role={notSaving ? 'alert' : undefined}>
              {notSaving ? 'Not saved: this browser is out of space or blocks saving' : 'Saved in this browser'}
            </span>
            <button type="button" className="quiet" onClick={startOver}>Start over</button>
          </div>
        )}
      </header>

      {version ? (
        <main className="work">
          <div className="work-head">
            <input className="title" lang={version.episode.language} value={version.episode.title} maxLength={120} aria-label="Episode title"
              onChange={(event) => studio.edit((episode) => ({ ...episode, title: event.target.value }))} />
            <nav aria-label="On this page">
              <a href="#cast">Cast</a><a href="#lines">Script</a><a href="#listen">Listen</a><a href="#languages">Languages</a><a href="#download">Download</a>
            </nav>
            <details className="source-script">
              <summary>Original script</summary>
              <ScriptBox state={state} ask={ask} />
            </details>
          </div>
          <div className="work-main">
            <Cast state={state} version={version} />
            <Scenes state={state} version={version} />
          </div>
          <aside className="side" aria-label="Finish the episode">
            <Listen state={state} version={version} />
            <Languages state={state} version={version} ask={ask} />
            <Download state={state} version={version} />
          </aside>
        </main>
      ) : (
        <main className="begin">
          <p className="lead">Paste a story. Each character gets a voice, each scene gets music, and you get files for your video editor.</p>
          <ScriptBox state={state} ask={ask} />
          <Samples state={state} ask={ask} />
        </main>
      )}

      <footer>Built with Sarvam AI</footer>
      {version && work?.kind !== 'analyze' && <Dock state={state} version={version} />}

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
