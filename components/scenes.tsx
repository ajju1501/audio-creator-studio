'use client';
import { useEffect, useRef, useState } from 'react';
import { clipKey, clipState, linesOf, setLine, setScene } from '../lib/client/project';
import type { Version } from '../lib/client/project';
import { lineRef } from '../lib/client/studio';
import type { State } from '../lib/client/studio';
import { EFFECT_NAMES, EMOTION_NAMES, MOOD_NAMES } from '../lib/client/words';
import { EFFECTS, EMOTIONS, LANGUAGES, LIMITS, MOODS } from '../lib/types';
import type { Effect, Emotion, Line, Mood, Scene } from '../lib/types';
import { Field, GrowingText, Icon, Spinner } from './bits';
import { useTiming } from './listen';
import { studio, usePlayer } from './use-studio';

type RowProps = { state: State; version: Version; scene: Scene; line: Line; number: number; original?: string; onAdd: () => void; canAdd: boolean };

function Row({ state, version, scene, line, number, original, onAdd, canAdd }: RowProps) {
  const { project, have } = state;
  const { episode } = version;
  const status = state.lines[lineRef(episode.language, line.id)];
  const clip = clipState(project, version, line, have);
  const key = clipKey(project, episode, line);
  const check = key && clip === 'current' ? project.checks[key] : undefined;
  const flagged = check && !check.ok && !check.dismissed;
  const long = line.text.trim().length > LIMITS.lineChars;
  const speaking = usePlayer((player) => player.playing && player.lineId === line.id);
  const dye = episode.characters.findIndex((character) => character.id === line.characterId);
  const label = `line ${number}`;
  const [more, setMore] = useState(false);
  const word = status?.busy === 'making' ? 'Making' : clip === 'outdated' ? 'Out of date' : clip === 'current' ? 'Ready' : clip === 'empty' ? 'No text' : version.voiced ? 'Not made yet' : '';
  return (
    <li className="line" data-dye={dye} data-speaking={speaking || undefined} aria-current={speaking || undefined}>
      <select className="speaker" value={line.characterId} aria-label={`Who says ${label}`}
        onChange={(event) => studio.edit(setLine(line.id, { characterId: event.target.value }))}>
        {episode.characters.map((character) => <option key={character.id} value={character.id}>{character.name || 'Unnamed'}</option>)}
      </select>
      <div className="line-text">
      <GrowingText id={line.id} lang={episode.language} value={line.text} aria-label={`Text of ${label}`} aria-invalid={long || undefined}
        placeholder="What do they say?" onChange={(event) => studio.edit(setLine(line.id, { text: event.target.value }))} />
      {original !== undefined && original !== line.text && <p className="original" lang={project.source ?? undefined}>{original}</p>}
      {long && <p className="line-problem">This line is over {LIMITS.lineChars} characters. Split it into two lines.</p>}
      {status?.error && (
        <div className="line-problem" role="alert"><p>{status.error}</p>
          {clip !== 'empty' && <button type="button" onClick={() => void studio.makeAgain(line.id)}>Try this line again</button>}
        </div>
      )}
      {flagged && !status && (
        <div className="line-check">
          <p>This may not sound right.{check.transcript ? <> We heard: <q lang={episode.language}>{check.transcript}</q></> : ' We could not hear any words.'}</p>
          {check.missing.length > 0 && <p>Not heard: <span lang={episode.language}>{check.missing.join(', ')}</span></p>}
          <div className="row">
            <button type="button" onClick={() => void studio.makeAgain(line.id)}>Make again</button>
            <button type="button" className="quiet" onClick={() => studio.acceptLine(line.id)}>It sounds fine</button>
          </div>
        </div>
      )}
      </div>
      <div className="line-tools">
        {word && word !== 'Ready' && <span className="clip" data-clip={status?.busy ? 'busy' : clip}>{word}</span>}
        <button type="button" className="only-icon hear" disabled={status?.busy === 'making' || clip === 'empty'} onClick={() => void studio.hearLine(line.id)}
          aria-label={status?.busy === 'playing' ? `Stop ${label}` : `Hear ${label}`}>
          {status?.busy === 'making' ? <Spinner /> : <Icon name={status?.busy === 'playing' ? 'stop' : 'play'} />}
        </button>
        <select value={line.emotion ?? ''} aria-label={`How to say ${label}`} title="How to say it"
          onChange={(event) => studio.edit(setLine(line.id, { emotion: (event.target.value || undefined) as Emotion | undefined }))}>
          <option value="">Normal</option>
          {EMOTIONS.map((emotion) => <option key={emotion} value={emotion}>{EMOTION_NAMES[emotion]}</option>)}
        </select>
        <button type="button" className="quiet only-icon" aria-expanded={more} onClick={() => setMore(!more)} aria-label={`More for ${label}`} title="More"><Icon name="more" /></button>
      </div>
      {more && (
        <div className="line-more">
          <select value={line.effect ?? ''} aria-label={`Sound effect for ${label}`}
            onChange={(event) => studio.edit(setLine(line.id, { effect: (event.target.value || undefined) as Effect | undefined }))}>
            <option value="">No effect</option>
            {EFFECTS.map((effect) => <option key={effect} value={effect}>{EFFECT_NAMES[effect]}</option>)}
          </select>
          {clip === 'current' && !flagged && (
            <button type="button" className="quiet" disabled={Boolean(status?.busy)} onClick={() => void studio.makeAgain(line.id)}
              aria-label={`Make ${label} again`} title="Make this voice again"><Icon name="again" /> New take</button>
          )}
          <button type="button" className="quiet" disabled={!canAdd} onClick={onAdd} aria-label={`Add a line after ${label}`} title="Add a line below"><Icon name="plus" /> Add line</button>
          <button type="button" className="quiet" onClick={() => studio.deleteLine(scene.id, line)} aria-label={`Delete ${label}`} title="Delete this line"><Icon name="bin" /> Delete</button>
        </div>
      )}
    </li>
  );
}

export function Scenes({ state, version, onReplace }: { state: State; version: Version; onReplace: () => void }) {
  const { episode } = version;
  const added = useRef('');
  const source = state.project.source;
  const originals = version.from && source && source !== episode.language
    ? new Map(linesOf(state.project.versions[source]!.episode).map((line) => [line.id, line.text])) : undefined;
  const canAdd = linesOf(episode).length < LIMITS.lines;
  const add = (scene: Scene, index: number, characterId: string) => { added.current = studio.addLine(scene.id, index, characterId); };
  useEffect(() => {
    if (added.current) document.getElementById(added.current)?.focus();
    added.current = '';
  });
  const { track, timeline } = useTiming(state, version);
  const span = (scene: Scene) => {
    const own = timeline.filter((line) => scene.lines.some((other) => other.id === line.lineId));
    return own.length ? `${track ? '' : '~'}${Math.floor(own[0].start)}–${Math.ceil(own.at(-1)!.end)}s` : '';
  };
  let number = 0;
  return (
    <section id="lines" aria-labelledby="lines-title">
      <div className="section-top">
        <div><h2 id="lines-title">The script</h2><p className="hint">Change any words, voice or feeling. Only changed lines need a new voice.</p></div>
        <button type="button" className="quiet" onClick={onReplace}><Icon name="text" /> Use another script</button>
      </div>
      {originals && !version.voiced && (
        <p className="review">Read the {LANGUAGES[episode.language]} text and fix anything that sounds wrong. The original is under each line. No voices have been made yet.</p>
      )}
      {episode.scenes.map((scene, index) => (
        <div className="scene" key={scene.id} role="group" aria-label={`Scene ${index + 1}`}>
          <div className="scene-top">
            <p className="scene-number">Scene {index + 1} <code>{span(scene)}</code></p>
            <GrowingText className="scene-title" value={scene.title} maxLength={120} lang={episode.language} aria-label={`Title of scene ${index + 1}`}
              onChange={(event) => studio.edit(setScene(scene.id, { title: event.target.value.replace(/\n/g, ' ') }))} />
            <Field label="Music">
              <select value={scene.mood} onChange={(event) => studio.edit(setScene(scene.id, { mood: event.target.value as Mood }))}>
                {MOODS.map((mood) => <option key={mood} value={mood}>{MOOD_NAMES[mood]}</option>)}
              </select>
            </Field>
          </div>
          <ol className="lines">
            {scene.lines.map((line, at) => (
              <Row key={line.id} {...{ state, version, scene, line, canAdd }} number={++number} original={originals?.get(line.id)}
                onAdd={() => add(scene, at + 1, line.characterId)} />
            ))}
          </ol>
          {!scene.lines.length && (
            <button type="button" disabled={!canAdd} onClick={() => add(scene, 0, episode.characters[0].id)}><Icon name="plus" /> Add a line to this scene</button>
          )}
        </div>
      ))}
      {!canAdd && <p className="hint">{LIMITS.lines} lines is the limit for one episode.</p>}
    </section>
  );
}
