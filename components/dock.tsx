'use client';
import { isListenable, tally } from '../lib/client/project';
import type { Version } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { NATIVE, clock, count } from '../lib/client/words';
import { LANGUAGES } from '../lib/types';
import type { Language } from '../lib/types';
import { Icon, Spinner } from './bits';
import { Clock } from './listen';
import { player, studio, usePlayer } from './use-studio';

function Seek() {
  const at = usePlayer((p) => Math.round(p.position * 10) / 10);
  const total = usePlayer((p) => p.duration);
  return <input className="seek" type="range" min={0} max={total || 1} step={0.1} value={at} aria-label="Position in the episode"
    aria-valuetext={`${clock(at)} of ${clock(total)}`} onChange={(event) => player.seek(Number(event.target.value))}
    onKeyDown={(event) => {
      const jump = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[event.key]; // One slider step would only be 0.1 seconds.
      if (!jump) return;
      event.preventDefault();
      player.seek(player.position + jump);
    }} />;
}

function PlayButton() {
  const playing = usePlayer((p) => p.playing);
  return (
    <button type="button" className="play" onClick={() => (playing ? player.pause() : player.play())} aria-label={playing ? 'Pause' : 'Play'}>
      <Icon name={playing ? 'pause' : 'play'} />
    </button>
  );
}

/** Always in reach: switch language, make the voices, play. */
export function Dock({ state, version }: { state: State; version: Version }) {
  const { project, have, work, renders } = state;
  const { language } = version.episode;
  const versions = Object.keys(project.versions) as Language[];
  const { none, outdated, empty, total, characters } = tally(project, version, have);
  const toMake = none + outdated;
  const track = renders[language]?.track;
  const here = work?.kind === 'make' && work.language === language;
  const playable = track && isListenable(project, version, have);
  const failed = Object.entries(state.lines).filter(([ref, status]) => ref.startsWith(`${language}:`) && status.error).length;

  return (
    <div className="dock" role="region" aria-label="Player">
      {versions.length > 1 && (
        <div className="tongues" role="group" aria-label="Language">
          {versions.map((code) => (
            <button key={code} type="button" aria-pressed={code === language} onClick={() => studio.show(code)}>
              <span lang={code}>{NATIVE[code]}</span>{code !== 'en-IN' && <small>{LANGUAGES[code]}</small>}
            </button>
          ))}
        </div>
      )}
      {work && work.kind !== 'analyze' ? (
        <div className="dock-row">
          {work.kind === 'make' ? (
            <div className="progress">
              <p><Spinner /> Making {LANGUAGES[work.language]} voices, {work.done} of {work.total}{work.failed > 0 && `, ${work.failed} failed`}</p>
              <progress max={work.total} value={work.done + work.failed} aria-label="Voices made" />
            </div>
          ) : <p className="dock-text"><Spinner /> Translating to {LANGUAGES[work.to]}. This can take a minute.</p>}
          {playable && !here && <PlayButton />}
          <button type="button" onClick={studio.cancel}>{work.kind === 'make' ? 'Stop' : 'Cancel'}</button>
        </div>
      ) : (
        <div className="dock-row">
          {playable && <><PlayButton /><div className="seek-box"><Seek /><Clock /></div></>}
          {!playable && toMake === 0 && <p className="dock-text">{total === empty ? 'Write at least one line to make voices.' : <><Spinner /> Mixing your episode.</>}</p>}
          {toMake > 0 && (
            <>
              {!playable && <p className="dock-text">{count(toMake, 'line')}, {count(characters, 'character')} to voice{failed > 0 && total > toMake + empty && '. Finished voices are kept.'}</p>}
              <button type="button" className={playable ? '' : 'main'} disabled={Boolean(work)} onClick={() => { player.unlock(); void studio.makeVoices(); }}>
                {failed === toMake ? `Retry ${count(failed, 'failed line')}` : playable ? `Update ${count(toMake, 'voice')}` : `Make ${LANGUAGES[language]} voices`}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
