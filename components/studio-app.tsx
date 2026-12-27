'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { linesOf, tally } from '../lib/client/project';
import type { Version } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { NATIVE, count } from '../lib/client/words';
import { SAMPLES } from '../lib/samples';
import { LANGUAGES } from '../lib/types';
import type { Language } from '../lib/types';
import { Cast } from './cast';
import { Confetti } from './confetti';
import { Cooking } from './cooking';
import { Download, Languages, Listen, MainAction, PlayerBar, useTiming } from './listen';
import { GrowingText, Icon, Logo } from './bits';
import { Samples, ScriptBox } from './script-box';
import { Scenes } from './scenes';
import { Ask, Notices } from './shared';
import { studio, useQuestion, useStudio } from './use-studio';

function Hero({ state, version }: { state: State; version: Version }) {
  const { project } = state;
  const { episode } = version;
  const { track, duration } = useTiming(state, version);
  const versions = Object.keys(project.versions) as Language[];
  const { none, outdated } = tally(project, version, state.have);
  const finished = Boolean(track) && !state.work && none + outdated === 0;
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
        <p className="facts">{count(episode.scenes.length, 'scene')} · {count(linesOf(episode).length, 'line')} · {track ? '' : 'about '}{Math.round(duration)} seconds</p>
      </div>
      <div className="title-row">
        <GrowingText className="title" lang={episode.language} value={episode.title} maxLength={120} aria-label="Episode title"
          onChange={(event) => studio.edit((old) => ({ ...old, title: event.target.value.replace(/\n/g, ' ') }))} />
        {finished && <span className="scrawl">it’s ready!</span>}
      </div>
      {!track && (state.work || none + outdated > 0) && (
        <div className="hero-end">
          <p className="lead">Meet the cast and check the lines, then make the voices. Music and effects are added for you.</p>
          <MainAction state={state} version={version} />
        </div>
      )}
    </div>
  );
}

export function StudioApp() {
  const state = useStudio();
  const { question, dialog, ask, close } = useQuestion();
  const { project, notice, ready, notSaving } = state;
  const version = project.active ? project.versions[project.active] : undefined;
  const opened = version && project.source;
  const cooking = state.cooking || state.work?.kind === 'analyze';
  const track = version && state.renders[version.episode.language]?.track;
  const left = version ? tally(project, version, state.have) : null;
  const finished = Boolean(track) && !state.work && !cooking && left!.none + left!.outdated === 0;
  const fresh = useRef(false); // A new episode is on its way, so its arrival is celebrated. Opening a saved one is not.
  const [party, setParty] = useState(false);
  const starting = state.cooking || (state.work?.kind === 'make' && !version?.voiced);
  useEffect(() => {
    if (starting) fresh.current = true;
    else if (!version && !state.work) fresh.current = false;
    else if (finished && fresh.current) {
      fresh.current = false;
      setParty(true);
    }
  }, [starting, version, state.work, finished]);
  useEffect(() => {
    if (!party) return;
    const timer = setTimeout(() => setParty(false), 2600);
    return () => clearTimeout(timer);
  }, [party]);
  const [replacing, setReplacing] = useState(false); // The script box, open above the episode.

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => studio.dismissNotice(), notice.undo || notice.bad ? 12_000 : 6_000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => { if (opened) window.scrollTo({ top: 0 }); }, [opened, cooking]);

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
    title: 'Start a new story?', action: 'Start new story',
    run: () => {
      studio.startOver();
      setReplacing(false);
    },
    text: version
      ? 'This clears the episode on screen: its script, your edits, every language and all voices. Download what you want to keep first.'
      : 'This clears the text in the script box.',
  });

  const replace = () => {
    setReplacing(true);
    window.scrollTo({ top: 0 });
  };
  const saved = ready && (version || project.script.trim());

  return (
    <div className="app" data-open={(version && !cooking) || undefined}>
      <header className="top">
        <div className="wide">
          <h1 className="brand"><Link href="/" aria-label="Audio Creator Studio, home"><Logo /></Link></h1>
          {!cooking && saved && (
            <div className="top-end">
              <button type="button" onClick={newScript}><Icon name="plus" /> New story</button>
              {version && <a className="button ink" href="#downloads"><Icon name="save" /> Download</a>}
            </div>
          )}
        </div>
      </header>

      {cooking ? <Cooking state={state} /> : version ? (
        <main className="wide work">
          <ScriptBox state={state} ask={ask} open={replacing} setOpen={setReplacing} />
          <div className="stage">
            <Hero state={state} version={version} />
            <nav className="jump" aria-label="On this page"><a href="#lines">Script</a><a href="#cast">Cast</a><a href="#downloads">Download</a><a href="#languages">Languages</a></nav>
            <Listen state={state} version={version} />
          </div>
          <div className="side">
            <Cast state={state} version={version} />
            <Download state={state} version={version} />
          </div>
          <Scenes state={state} version={version} onReplace={replace} />
          <Languages state={state} version={version} ask={ask} />
        </main>
      ) : (
        <main className="wide begin">
          <h2>What’s your story?</h2>
          <ScriptBox state={state} ask={ask} />
          <Samples state={state} ask={ask} />
        </main>
      )}

      {!cooking && (
        <footer className="wide">
          <span>Built with Sarvam AI</span>
          {saved && (
            <span className={notSaving ? 'save bad' : 'save'} role={notSaving ? 'alert' : undefined}>
              {notSaving ? 'Not saved: this browser is out of space or blocks saving' : 'Saved in this browser'}
            </span>
          )}
        </footer>
      )}
      {version && !cooking && <PlayerBar state={state} version={version} />}
      {party && <Confetti />}
      <Notices notice={cooking ? null : notice} />
      <Ask {...{ question, dialog, close }} />
    </div>
  );
}
