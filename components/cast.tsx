'use client';
import { addCharacter, languageCodes, linesOf, removeCharacter, setCharacter } from '../lib/client/project';
import type { Version } from '../lib/client/project';
import { lineRef } from '../lib/client/studio';
import type { State } from '../lib/client/studio';
import { speakerLabel, speakersFor } from '../lib/client/voices';
import { ROLES, count } from '../lib/client/words';
import { LANGUAGES, LIMITS } from '../lib/types';
import type { Character, Language, Role, Voice } from '../lib/types';
import { Face, Field, Icon, Slider, Spinner } from './bits';
import { studio, usePlayer } from './use-studio';

function VoicePicker({ language, voice, onPick }: { language: Language; voice: Voice; onPick: (speaker: string) => void }) {
  const groups = [language, ...languageCodes.filter((code) => code !== language)];
  const listed = groups.some((code) => speakersFor(code).includes(voice.speaker));
  return (
    <select value={voice.speaker} onChange={(event) => onPick(event.target.value)}>
      {!listed && <option value={voice.speaker}>{speakerLabel(voice.speaker)}</option>}
      {groups.map((code) => (
        <optgroup key={code} label={`${LANGUAGES[code]} voices`}>
          {speakersFor(code).map((speaker) => <option key={speaker} value={speaker}>{speakerLabel(speaker)}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function Person({ character, index, version, state }: { character: Character; index: number; version: Version; state: State }) {
  const { episode } = version;
  const { voice } = character;
  const lines = linesOf(episode).filter((line) => line.characterId === character.id);
  const first = lines.find((line) => line.text.trim());
  const busy = first && state.lines[lineRef(episode.language, first.id)]?.busy;
  const inEpisode = usePlayer((player) => player.playing && lines.some((line) => line.id === player.lineId));
  const speaking = inEpisode || lines.some((line) => state.lines[lineRef(episode.language, line.id)]?.busy === 'playing');
  const setVoice = (patch: Partial<Voice>) => studio.edit(setCharacter(character.id, { voice: { ...voice, ...patch } }));
  const name = character.name || 'Unnamed';
  const twin = episode.characters.slice(0, index).filter(({ role }) => role === character.role).length % 2 === 1;
  return (
    <li className="person" data-dye={index} data-speaking={speaking || undefined}>
      <div className="person-top">
        <Face role={character.role} twin={twin} />
        <p><strong>{name}</strong><span>{ROLES[character.role] ?? character.role}, {count(lines.length, 'line')}</span></p>
        {first && (
          <button type="button" className="only-icon hear" disabled={busy === 'making'} onClick={() => void studio.hearLine(first.id)}
            aria-label={busy === 'playing' ? `Stop ${name}` : `Hear ${name}`}>
            {busy === 'making' ? <Spinner /> : <Icon name={busy === 'playing' ? 'stop' : 'play'} />}
          </button>
        )}
      </div>
      <details>
        <summary>Voice: {speakerLabel(voice.speaker)}{voice.aged ? ', older' : ''}</summary>
        <div className="person-fields">
          <Field label="Name"><input value={character.name} maxLength={60} onChange={(event) => studio.edit(setCharacter(character.id, { name: event.target.value }))} /></Field>
          <Field label="Role">
            <select value={character.role} onChange={(event) => studio.edit(setCharacter(character.id, { role: event.target.value as Role }))}>
              {Object.entries(ROLES).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
            </select>
          </Field>
          <Field label="Voice" className="wide"><VoicePicker language={episode.language} voice={voice} onPick={(speaker) => setVoice({ speaker })} /></Field>
          <Slider label="Speed" value={voice.pace} shown={`${voice.pace.toFixed(2)}x`} min={0.5} max={2} step={0.01} onChange={(pace) => setVoice({ pace })} />
          <Slider label="Pitch" value={voice.pitch} shown={voice.pitch > 0 ? `+${voice.pitch.toFixed(2)}` : voice.pitch.toFixed(2)} min={-0.5} max={0.5} step={0.01} onChange={(pitch) => setVoice({ pitch })} />
          <label className="switch wide">
            <input type="checkbox" role="switch" checked={Boolean(voice.aged)} onChange={(event) => setVoice({ aged: event.target.checked })} />
            <span>Older voice<small>Adds a light tremble. No new recording is needed.</small></span>
          </label>
          {!lines.length && episode.characters.length > 1 && (
            <button type="button" className="quiet wide" onClick={() => studio.edit(removeCharacter(character.id))}><Icon name="bin" /> Remove {name}</button>
          )}
        </div>
      </details>
    </li>
  );
}

export function Cast({ state, version }: { state: State; version: Version }) {
  const { characters } = version.episode;
  const full = characters.length >= LIMITS.characters;
  return (
    <section id="cast" aria-labelledby="cast-title">
      <div className="section-top">
        <div><h2 id="cast-title">The cast</h2><p className="hint">Tap play to hear a voice. Tap its name to change it.</p></div>
      </div>
      <ul className="people">
        {characters.map((character, index) => <Person key={character.id} {...{ character, index, version, state }} />)}
      </ul>
      <button type="button" className="quiet" disabled={full} onClick={() => studio.edit(addCharacter({
        id: `person-${crypto.randomUUID().slice(0, 8)}`, name: 'New character', role: 'narrator',
        voice: { speaker: speakersFor(version.episode.language)[0], pace: 1, pitch: 0 },
      }))}><Icon name="plus" /> {full ? `${LIMITS.characters} characters is the limit` : 'Add a character'}</button>
    </section>
  );
}
