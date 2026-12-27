'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { changedSinceTranslation, languageCodes, linesOf, tally } from '../lib/client/project';
import type { Version } from '../lib/client/project';
import type { FileKind, State } from '../lib/client/studio';
import { count, studioClock } from '../lib/client/words';
import { POINTS, guessTimeline, wavePath } from '../lib/client/waves';
import { LANGUAGES, SUBTITLE_LANGUAGES } from '../lib/types';
import type { Language, SubtitleLanguage } from '../lib/types';
import { Icon, Problem, Slider, Spinner } from './bits';
import { player, studio, usePlayer } from './use-studio';
import type { Question } from './use-studio';

const dyeOf = (version: Version, characterId: string) => version.episode.characters.findIndex((character) => character.id === characterId);

/** Real times once the episode is mixed, and a guess before that. */
export function useTiming(state: State, version: Version) {
  const track = state.renders[version.episode.language]?.track;
  const { gapSeconds } = state.project.mix;
  const guess = useMemo(() => guessTimeline(version.episode, gapSeconds), [version.episode, gapSeconds]);
  const { timeline, duration } = track ?? guess;
  return { track, timeline, duration };
}

export function Clock() {
  const now = usePlayer((p) => Math.floor(p.position * 10) / 10);
  return <>{studioClock(now)}</>;
}

/** The one gold button: makes what is missing, then plays. It is in the page and in the header, so it is always in reach. */
export function MainAction({ state, version }: { state: State; version: Version }) {
  const { project, have, work, renders } = state;
  const { language } = version.episode;
  const { none, outdated, empty, total } = tally(project, version, have);
  const playing = usePlayer((p) => p.playing);
  const toMake = none + outdated;
  const failed = Object.entries(state.lines).filter(([ref, status]) => ref.startsWith(`${language}:`) && status.error).length;
  if (work && work.kind !== 'analyze') {
    return <button type="button" onClick={studio.cancel}><Spinner />
      {work.kind === 'make' ? `Stop, ${work.done} of ${work.total}` : 'Cancel translation'}</button>;
  }
  if (toMake > 0) {
    return (
      <button type="button" className="main" onClick={() => { player.unlock(); void studio.makeVoices(); }}><Icon name="make" />
        {failed === toMake ? `Retry ${count(failed, 'line')}` : version.voiced ? `Update ${count(toMake, 'voice')}` : `Make ${LANGUAGES[language]} voices`}
      </button>
    );
  }
  return (
    <button type="button" className="main" disabled={!renders[language]} onClick={() => (playing ? player.pause() : player.play())}>
      {renders[language] || total === empty ? <Icon name={playing ? 'pause' : 'play'} /> : <Spinner />}{playing ? 'Pause' : 'Play mix'}
    </button>
  );
}

function Timeline({ state, version }: { state: State; version: Version }) {
  const { track, timeline, duration } = useTiming(state, version);
  const box = useRef<HTMLDivElement>(null);
  const speaking = usePlayer((p) => p.lineId);
  const at = usePlayer((p) => Math.round(p.position * 10) / 10);
  useEffect(() => {
    const move = () => box.current?.style.setProperty('--at', String(track ? player.position / duration : 0));
    move();
    return player.subscribe(move);
  }, [track, duration]);
  const jump = (event: PointerEvent<HTMLDivElement>) => {
    if (!track || (event.type === 'pointermove' && !event.buttons)) return;
    const area = event.currentTarget.getBoundingClientRect();
    player.seek(((event.clientX - area.left) / area.width) * duration);
  };
  const step = [5, 10, 15, 30, 60, 120].find((seconds) => duration / seconds <= 11) ?? 300;
  const marks = Array.from({ length: Math.ceil(duration / step) }, (_, i) => i * step);
  const shapes = useMemo(() => track && {
    voice: track.timeline.map((line) => wavePath(track.waves.voice, (line.start / track.duration) * POINTS, (line.end / track.duration) * POINTS)),
    music: wavePath(track.waves.music), effects: wavePath(track.waves.effects),
  }, [track]);
  const x = (seconds: number) => (seconds / duration) * POINTS;
  const pending = track ? '' : ' · not made yet';
  const silent = (peaks: number[]) => (Math.max(...peaks) ? '' : ' · none');
  return (
    <div className="timeline" ref={box} data-ready={track ? true : undefined} onPointerDown={jump} onPointerMove={jump}>
      <div className="ruler" aria-hidden="true">{marks.map((mark) => <span key={mark} style={{ left: `${(mark / duration) * 100}%` }}>{mark}s</span>)}</div>
      <div className="tracks" aria-hidden="true">
        {marks.map((mark) => <i className="mark" key={mark} style={{ left: `${(mark / duration) * 100}%` }} />)}
        <div className="track tall">
          <svg viewBox={`0 0 ${POINTS} 100`} preserveAspectRatio="none">
            {timeline.map((line, i) => (
              <g key={line.lineId} data-dye={dyeOf(version, line.characterId)} data-now={(track && line.lineId === speaking) || undefined}>
                <rect x={x(line.start)} width={Math.max(1, x(line.end - line.start))} height="100" />
                {shapes && <path d={shapes.voice[i]} />}
              </g>
            ))}
          </svg>
          <b>Voice{pending}</b>
        </div>
        <div className="track music"><svg viewBox={`0 0 ${POINTS} 100`} preserveAspectRatio="none">{shapes && <path d={shapes.music} />}</svg><b>Music{pending}</b></div>
        <div className="track effects"><svg viewBox={`0 0 ${POINTS} 100`} preserveAspectRatio="none">{shapes && <path d={shapes.effects} />}</svg>
          <b>Effects{pending || silent(track!.waves.effects)}</b></div>
        {track && <span className="playhead" />}
      </div>
      {track && <input className="seek" type="range" min={0} max={duration} step={0.1} value={Math.min(at, duration)} aria-label="Position in the episode"
        aria-valuetext={`${studioClock(at)} of ${studioClock(duration)}`} onChange={(event) => player.seek(Number(event.target.value))}
        onKeyDown={(event) => {
          const seconds = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[event.key]; // One slider step would only be 0.1 seconds.
          if (!seconds) return;
          event.preventDefault();
          player.seek(player.position + seconds);
        }} />}
    </div>
  );
}

function SceneChips({ state, version }: { state: State; version: Version }) {
  const { track, timeline } = useTiming(state, version);
  const speaking = usePlayer((p) => p.lineId);
  return (
    <ul className="chips">
      {version.episode.scenes.map((scene, i) => {
        const own = timeline.filter((line) => scene.lines.some((other) => other.id === line.lineId));
        if (!own.length) return null;
        const now = Boolean(track) && own.some((line) => line.lineId === speaking);
        return (
          <li key={scene.id}>
            <button type="button" disabled={!track} aria-current={now || undefined} onClick={() => player.seek(own[0].start)}>
              <small>{!track && '~'}{Math.floor(own[0].start)}–{Math.ceil(own.at(-1)!.end)}s</small>
              <span lang={version.episode.language}>{scene.title || `Scene ${i + 1}`}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function NowSaying({ version }: { version: Version }) {
  const lineId = usePlayer((p) => p.lineId);
  const line = linesOf(version.episode).find((other) => other.id === lineId) ?? linesOf(version.episode)[0];
  const dye = line ? dyeOf(version, line.characterId) : -1;
  if (!line || dye < 0) return null;
  return <p className="now" data-dye={dye} lang={version.episode.language}><strong>{version.episode.characters[dye].name}</strong> {line.text}</p>;
}

export function Listen({ state, version }: { state: State; version: Version }) {
  const { project, have, renders, rendering, renderError, checking, work } = state;
  const { language } = version.episode;
  const track = renders[language]?.track;
  const { duration } = useTiming(state, version);
  const { mix } = project;
  const { none, empty, outdated } = tally(project, version, have);
  const percent = (level: number) => (level ? `${Math.round(level * 100)}%` : 'Muted');
  const playing = usePlayer((p) => p.playing);
  const making = work?.kind === 'make' && work.language === language ? work : null;
  return (
    <section id="studio" aria-label="Listen and mix">
      <div className="transport">
        <button type="button" className="play" disabled={!track} onClick={() => (playing ? player.pause() : player.play())}><Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Pause' : 'Play mix'}</button>
        <button type="button" className="only-icon" disabled={!track} aria-label="Back to the start" title="Back to the start" onClick={() => player.seek(0)}><Icon name="start" /></button>
        <p className="clock"><Clock /> <span>/ {!track && '~'}{studioClock(duration)}</span></p>
        <p className="status" role="status">
          {making ? <><Spinner /> Making voices, {making.done} of {making.total}{making.failed > 0 && `, ${making.failed} failed`}</>
            : rendering === language ? <><Spinner /> {track ? 'Updating the mix' : 'Mixing voices, music and effects'}</> : ''}
        </p>
      </div>
      <Timeline state={state} version={version} />
      <SceneChips state={state} version={version} />
      {track && <NowSaying version={version} />}
      {track && (none + empty > 0 || outdated > 0) && (
        <p className="hint">
          {none + empty > 0 && `${count(none + empty, 'line')} without a voice ${none + empty === 1 ? 'is' : 'are'} left out. `}
          {outdated > 0 && `${count(outdated, 'changed line')} still ${outdated === 1 ? 'plays its' : 'play their'} old recording.`}
        </p>
      )}
      {renderError && <Problem action={<button type="button" onClick={studio.retryRender}>Try again</button>}>{renderError}</Problem>}
      <fieldset className="levels">
        <legend className="unseen">Levels</legend>
        <Slider icon="voice" label="Voice level" value={mix.voice} shown={percent(mix.voice)} min={0} max={1} step={0.05} onChange={(voice) => studio.setMix({ voice })} />
        <Slider icon="music" label="Music level" value={mix.music} shown={percent(mix.music)} min={0} max={1} step={0.05} onChange={(music) => studio.setMix({ music })} />
        <Slider icon="spark" label="Effects level" value={mix.effects} shown={percent(mix.effects)} min={0} max={1} step={0.05} onChange={(effects) => studio.setMix({ effects })} />
        <Slider label="Gap between lines" value={mix.gapSeconds} shown={`${mix.gapSeconds.toFixed(2)} s`} min={0} max={2} step={0.05} onChange={(gapSeconds) => studio.setMix({ gapSeconds })} />
      </fieldset>
      <CheckSummary version={version} checking={checking} />
    </section>
  );
}

function CheckSummary({ version, checking }: { version: Version; checking: State['checking'] }) {
  const { language } = version.episode;
  if (checking) return <p className="hint"><Spinner /> Listening back for wrong words, {checking.done} of {checking.total}. You can keep working.</p>;
  if (!version.voiced) return null;
  const { flagged, unchecked } = studio.checkCounts(language);
  if (!flagged.length && !unchecked) return <p className="hint">Listened back to every voice. No words left to check.</p>;
  return (
    <div className="check-summary">
      {flagged.length > 0 && (
        <p>{count(flagged.length, 'line')} may have wrong words.{' '}
          <button type="button" className="link" onClick={() => document.getElementById(flagged[0])?.focus()}>Go to the first one</button></p>
      )}
      {unchecked > 0 && (
        <p>{count(unchecked, 'line')} could not be checked for wrong words. Your audio is not affected.{' '}
          <button type="button" className="link" onClick={() => void studio.checkVoices(language)}>Check again</button></p>
      )}
    </div>
  );
}

export function Languages({ state, version, ask }: { state: State; version: Version; ask: (question: Question) => void }) {
  const { project, work, workError } = state;
  const { language } = version.episode;
  const left = languageCodes.filter((code) => !project.versions[code]);
  const [picked, setPicked] = useState<Language>('hi-IN');
  const to = left.includes(picked) ? picked : left[0];
  const changed = changedSinceTranslation(project, language);
  const translating = work?.kind === 'translate';
  const redo = () => ask({
    title: `Translate to ${LANGUAGES[language]} again?`, action: 'Translate again', run: () => void studio.translate(language),
    text: `Your edits to the ${LANGUAGES[language]} text and cast will be replaced. Lines that change will need new voices.`,
  });
  return (
    <section id="languages" aria-labelledby="languages-title">
      <div className="section-top">
        <div>
          <h2 id="languages-title">Other languages</h2>
          <p className="hint">Same story and characters, with voices and music for the new language. Read the text before you make the voices.</p>
        </div>
        {to && (
          <div className="row">
            <select value={to} disabled={Boolean(work)} aria-label="Make this episode in" onChange={(event) => setPicked(event.target.value as Language)}>
              {left.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
            </select>
            <button type="button" disabled={Boolean(work)} onClick={() => void studio.translate(to).then(() => window.scrollTo({ top: 0 }))}>
              {translating ? <><Spinner /> Translating</> : 'Translate'}
            </button>
          </div>
        )}
      </div>
      {!to && <p className="hint">This episode is in every language we support.</p>}
      {workError && !work && <Problem>{workError}</Problem>}
      {changed > 0 && (
        <p className="hint">{count(changed, 'line')} changed in {LANGUAGES[project.source!]} after this translation.{' '}
          <button type="button" className="link" disabled={Boolean(work)} onClick={redo}>Translate again</button></p>
      )}
      {language !== project.source && (
        <button type="button" className="quiet" disabled={Boolean(work)} onClick={() => ask({
          title: `Remove ${LANGUAGES[language]}?`, text: 'Its text and voices will be deleted from this browser.', action: 'Remove', run: () => studio.removeLanguage(language),
        })}><Icon name="bin" /> Remove the {LANGUAGES[language]} version</button>
      )}
    </section>
  );
}

export function Download({ state, version }: { state: State; version: Version }) {
  const { packing, packError, renders, work } = state;
  const { language, characters } = version.episode;
  const [picked, setPicked] = useState<SubtitleLanguage | null>(null);
  const subtitles = picked ?? language;
  const ready = Boolean(renders[language]);
  const blocked = !ready || Boolean(packing) || work?.kind === 'make';
  const files: { kind: FileKind; name: string; about: string }[] = [
    { kind: 'mp3', name: 'Final episode', about: 'Voices, music and effects together. Music gets quieter under speech.' },
    { kind: 'voices', name: `${LANGUAGES[language]} voices only`, about: `For lip-sync. ${characters.map((character) => character.name).join(', ')}.` },
    { kind: 'music', name: 'Music only', about: 'Original background music, the same length as the episode.' },
    { kind: 'effects', name: 'Sound effects only', about: 'Wind, thunder, bells and other effects, already in place.' },
    { kind: 'zip', name: 'Everything for video editing', about: 'The final MP3, a track for each character, music, effects and subtitles.' },
  ];
  return (
    <section id="downloads" aria-labelledby="download-title">
      <div className="section-top">
        <div>
          <h2 id="download-title">Downloads</h2>
          <p className="hint">Take the final episode, or keep voices, music and effects apart for your video editor.</p>
        </div>
      </div>
      <ul className="files">
        {files.map(({ kind, name, about }) => (
          <li key={kind} data-first={kind === 'mp3' || undefined}>
            <span className="file-icon"><Icon name={kind === 'music' ? 'music' : kind === 'voices' ? 'voice' : kind === 'effects' ? 'spark' : kind === 'zip' ? 'save' : 'play'} /></span>
            <div><strong>{name}</strong>{!ready && <small>Not made yet</small>}<p>{about}</p></div>
            <button type="button" className={kind === 'mp3' ? 'main' : ''} disabled={blocked} aria-label={`Download ${name}`} onClick={() => void studio.download(kind)}>
              {packing === kind ? <Spinner /> : <Icon name="save" />} {kind === 'zip' ? 'ZIP' : 'MP3'}
            </button>
          </li>
        ))}
        <li className="subtitles">
          <span className="file-icon"><Icon name="text" /></span>
          <div><strong>Subtitles</strong>{!ready && <small>Not made yet</small>}
            <p>Timed to this episode, ready for YouTube. {subtitles === language ? 'Pick another language to reach more viewers.' : 'Translated by Sarvam. Ask someone who speaks it to read them first.'}</p>
          </div>
          <div className="row">
            <select value={subtitles} disabled={Boolean(packing)} aria-label="Subtitle language" onChange={(event) => setPicked(event.target.value as SubtitleLanguage)}>
              {Object.entries(SUBTITLE_LANGUAGES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
            <button type="button" disabled={blocked} aria-label={`Download ${SUBTITLE_LANGUAGES[subtitles]} subtitles`} onClick={() => void studio.downloadSubtitles(subtitles)}>
              {packing === 'srt' ? <Spinner /> : <Icon name="save" />} SRT
            </button>
          </div>
        </li>
      </ul>
      {packError && <Problem>{packError}</Problem>}
      <p className="hint">The voices are AI-generated. Say so where you publish.</p>
    </section>
  );
}
