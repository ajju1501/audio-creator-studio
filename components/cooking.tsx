'use client';
import { linesOf } from '../lib/client/project';
import type { State } from '../lib/client/studio';
import { count } from '../lib/client/words';
import { Art, Burst } from './bits';
import { studio } from './use-studio';

/** Shown while an episode is made. Every step is real work, never a pretend progress bar. */
export function Cooking({ state }: { state: State }) {
  const { work, project, cooking } = state;
  const version = project.active ? project.versions[project.active] : undefined;
  const reading = work?.kind === 'analyze';
  const making = work?.kind === 'make' ? work : null;
  const now = reading ? 0 : making ? 1 : 2;
  const names = !reading && version ? version.episode.characters.map((character) => character.name).join(', ') : '';
  const steps = [
    { name: 'Reading your story', about: reading ? 'Who speaks, and how each line should feel. A long story can take a minute.' : `${version ? count(linesOf(version.episode).length, 'line') : ''}${names && `: ${names}`}` },
    ...(cooking ? [
      { name: 'Recording the voices', about: making ? `${making.done} of ${making.total} lines${making.failed ? `, ${making.failed} failed` : ''}` : now > 1 ? 'Done' : 'One voice for each character' },
      { name: 'Adding music and effects', about: 'Mixed right here in your browser' },
    ] : []),
  ];
  return (
    <main className="cooking">
      <div className="wide">
        <div className="spin" aria-hidden="true"><Burst /><Art name="vinyl" /><span className="strip">{['Reading', 'Recording', 'Mixing'][now]}</span></div>
        <div className="steps">
          <h2>{cooking ? <>Cooking your episode…</> : <>Finding your cast…</>}</h2>
          <ol>
            {steps.map(({ name, about }, i) => (
              <li key={name} data-step={i < now ? 'done' : i === now ? 'now' : 'next'} aria-current={i === now ? 'step' : undefined}>
                <b aria-hidden="true">{i < now ? '✓' : i + 1}</b>
                <div><strong>{name}</strong><span>{about}</span>
                  {i === 1 && making && <progress value={making.done + making.failed} max={making.total} aria-label="Voices recorded" />}</div>
                {i === now && <i className="beat" aria-hidden="true"><i /><i /><i /><i /><i /></i>}
              </li>
            ))}
          </ol>
          <p className="unseen" role="status">{steps[now]?.name}</p>
          <div className="row">
            {work && <button type="button" onClick={studio.cancel}>{making ? 'Stop' : 'Cancel'}</button>}
            {cooking && !reading && <button type="button" onClick={studio.showStudio}>Open the studio now</button>}
          </div>
        </div>
      </div>
    </main>
  );
}
