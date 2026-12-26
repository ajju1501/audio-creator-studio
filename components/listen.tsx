'use client';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { changedSinceTranslation, languageCodes, linesOf, tally } from '../lib/client/project';
import type { Version } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { clock, count } from '../lib/client/words';
import { LANGUAGES } from '../lib/types';
import type { Language, TimedLine } from '../lib/types';
import { Field, Icon, Problem, Slider, Spinner } from './bits';
import { player, studio, usePlayer } from './use-studio';
import type { Question } from './use-studio';

function NowSaying({ version }: { version: Version }) {
  const lineId = usePlayer((p) => p.lineId);
  const line = linesOf(version.episode).find((other) => other.id === lineId) ?? linesOf(version.episode)[0];
  const at = version.episode.characters.findIndex((character) => character.id === line?.characterId);
  if (!line || at < 0) return null;
  return (
    <div className="now" data-dye={at}>
      <strong>{version.episode.characters[at].name}</strong>
      <p lang={version.episode.language}>{line.text}</p>
    </div>
  );
}

/** One row per character. Tap anywhere on it to jump; the slider in the player does the same by keyboard. */
function Timeline({ version, timeline, duration }: { version: Version; timeline: TimedLine[]; duration: number }) {
  const lanes = useRef<HTMLDivElement>(null);
  const speaking = usePlayer((p) => p.lineId);
  useEffect(() => {
    const move = () => lanes.current?.style.setProperty('--at', String(duration ? player.position / duration : 0));
    move();
    return player.subscribe(move);
  }, [duration]);
  const jump = (event: PointerEvent<HTMLDivElement>) => {
    if (event.type === 'pointermove' && !event.buttons) return;
    const box = event.currentTarget.getBoundingClientRect();
    player.seek(((event.clientX - box.left) / box.width) * duration);
  };
  const people = version.episode.characters.map((character, dye) => ({ character, dye })).filter(({ character }) => timeline.some((line) => line.characterId === character.id));
  return (
    <div className="timeline" aria-hidden="true">
      <div className="lane-names">{people.map(({ character }) => <span key={character.id}>{character.name}</span>)}</div>
      <div className="lanes" ref={lanes} onPointerDown={jump} onPointerMove={jump}>
        {people.map(({ character, dye }) => (
          <div className="lane" key={character.id} data-dye={dye}>
            {timeline.filter((line) => line.characterId === character.id).map((line) => (
              <i key={line.lineId} data-now={line.lineId === speaking || undefined}
                style={{ '--from': line.start / duration, '--to': line.end / duration } as CSSProperties} />
            ))}
          </div>
        ))}
        <b className="playhead" />
      </div>
    </div>
  );
}

export function Listen({ state, version }: { state: State; version: Version }) {
  const { project, have, renders, rendering, renderError, checking } = state;
  const { language } = version.episode;
  const track = renders[language]?.track;
  const { mix } = project;
  const { none, empty, outdated } = tally(project, version, have);
  const percent = (level: number) => `${Math.round(level * 100)}%`;
  return (
    <section id="listen" aria-labelledby="listen-title">
      <h2 id="listen-title">Listen</h2>
      {track ? (
        <>
          <NowSaying version={version} />
          <Timeline version={version} timeline={track.timeline} duration={track.duration} />
        </>
      ) : !renderError && (
        <p className="empty">{rendering === language || version.voiced
          ? <><Spinner /> Mixing the voices, music and effects.</>
          : 'Make the voices, and your episode will play here with music and effects.'}</p>
      )}
      {track && (none + empty > 0 || outdated > 0) && (
        <p className="hint">
          {none + empty > 0 && `${count(none + empty, 'line')} without a voice ${none + empty === 1 ? 'is' : 'are'} left out. `}
          {outdated > 0 && `${count(outdated, 'changed line')} still ${outdated === 1 ? 'plays its' : 'play their'} old recording.`}
        </p>
      )}
      {renderError && <Problem action={<button type="button" onClick={studio.retryRender}>Try again</button>}>{renderError}</Problem>}
      {version.voiced && (
        <fieldset className="levels">
          <legend>Levels{rendering === language && track && <span className="soft" role="status"> Updating</span>}</legend>
          <Slider label="Voices" value={mix.voice} shown={percent(mix.voice)} min={0} max={1} step={0.05} onChange={(voice) => studio.setMix({ voice })} />
          <Slider label="Music" value={mix.music} shown={percent(mix.music)} min={0} max={1} step={0.05} onChange={(music) => studio.setMix({ music })} />
          <Slider label="Effects" value={mix.effects} shown={percent(mix.effects)} min={0} max={1} step={0.05} onChange={(effects) => studio.setMix({ effects })} />
          <Slider label="Gap between lines" value={mix.gapSeconds} shown={`${mix.gapSeconds.toFixed(2)} s`} min={0} max={2} step={0.05} onChange={(gapSeconds) => studio.setMix({ gapSeconds })} />
        </fieldset>
      )}
      <CheckSummary state={state} version={version} checking={checking} />
    </section>
  );
}

function CheckSummary({ state, version, checking }: { state: State; version: Version; checking: State['checking'] }) {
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
  const translating = work?.kind === 'translate' ? work.to : null;
  const redo = () => ask({
    title: `Translate to ${LANGUAGES[language]} again?`, action: 'Translate again', run: () => void studio.translate(language),
    text: `Your edits to the ${LANGUAGES[language]} text and cast will be replaced. Lines that change will need new voices.`,
  });
  return (
    <section id="languages" aria-labelledby="languages-title">
      <h2 id="languages-title">Languages</h2>
      {to ? (
        <>
          <p className="hint">Same story and characters, with voices and music for the new language. You can read the text before any voices are made.</p>
          <div className="row end">
            <Field label="Make this episode in">
              <select value={to} disabled={Boolean(work)} onChange={(event) => setPicked(event.target.value as Language)}>
                {left.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
              </select>
            </Field>
            <button type="button" className={version.voiced ? 'main' : ''} disabled={Boolean(work)} onClick={() => void studio.translate(to)}>
              {translating ? <><Spinner /> Translating</> : 'Translate'}
            </button>
          </div>
        </>
      ) : <p className="hint">This episode is in every language we support.</p>}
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
  const { language } = version.episode;
  const ready = Boolean(renders[language]);
  const blocked = !ready || Boolean(packing) || work?.kind === 'make';
  return (
    <section id="download" aria-labelledby="download-title">
      <h2 id="download-title">Download {ready ? LANGUAGES[language] : ''}</h2>
      {!ready && <p className="empty">Your files will be here once the voices are made.</p>}
      <div className="row">
        <button type="button" className="main" disabled={blocked} onClick={() => void studio.download('mp3')}>{packing === 'mp3' ? <><Spinner /> Making the MP3</> : 'MP3'}</button>
        <button type="button" disabled={blocked} onClick={() => void studio.download('zip')}>{packing === 'zip' ? <><Spinner /> Packing the ZIP</> : 'ZIP for video editing'}</button>
      </div>
      <p className="hint">The ZIP has the final MP3, a track for each character, music, effects and subtitles.</p>
      <p className="hint">The voices are AI-generated. Say so where you publish.</p>
      {packError && <Problem>{packError}</Problem>}
    </section>
  );
}

export function Clock() {
  const now = usePlayer((p) => Math.floor(p.position));
  const total = usePlayer((p) => p.duration);
  return <span className="clock">{clock(now)} / {clock(total)}</span>;
}
