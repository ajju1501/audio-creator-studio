'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { PointerEvent } from 'react';
import { sampleClip, samplePack } from '../lib/client/api';
import { audioEngine } from '../lib/client/audio';
import { Player } from '../lib/client/player';
import type { Track } from '../lib/client/player';
import { DEFAULT_MIX, linesOf } from '../lib/client/project';
import { POINTS, guessTimeline, wavePath, wavesOf, wordAt } from '../lib/client/waves';
import { NATIVE, studioClock } from '../lib/client/words';
import { SAMPLES } from '../lib/samples';
import type { Pack } from '../lib/samples';
import type { Episode, Language } from '../lib/types';
import { LANGUAGES } from '../lib/types';
import { Face, Icon, Spinner } from './bits';
import { Words } from './words';

const SAMPLE = SAMPLES[0];
const READY: Language[] = ['te-IN', 'hi-IN', 'ta-IN', 'en-IN'];
interface Take { episode: Episode; track: Track }

/** A real episode, mixed in the visitor's browser from the ready-made voices. Switching language keeps the place in the story. */
export function Demo() {
  const [player] = useState(() => new Player());
  const [language, setLanguage] = useState<Language>('te-IN');
  const [takes, setTakes] = useState<Partial<Record<Language, Take>>>({});
  const [failed, setFailed] = useState(false);
  const wanted = useRef(false); // Play was pressed before the audio was ready.
  const pack = useRef<Promise<Pack> | undefined>(undefined);
  const loading = useRef(new Set<Language>());
  const lanes = useRef<HTMLDivElement>(null);

  const pick = <T extends string | number | boolean | undefined>(get: () => T) => useSyncExternalStore(player.subscribe, get, get);
  const playing = pick(() => player.playing);
  const speaking = pick(() => player.lineId);
  const seconds = pick(() => Math.floor(player.position * 10) / 10);

  const load = useCallback(async (to: Language) => {
    if (loading.current.has(to)) return;
    loading.current.add(to);
    setFailed(false);
    try {
      const { episodes, clips } = await (pack.current ??= samplePack(SAMPLE.id));
      const episode = episodes[to]!;
      const [{ renderEpisode }, audio] = await Promise.all([
        audioEngine(), Promise.all(linesOf(episode).map(async (line) => [line.id, await sampleClip(clips[to]![line.id].file)] as const)),
      ]);
      const rendered = await renderEpisode(episode, Object.fromEntries(audio), DEFAULT_MIX);
      const track: Track = { audio: rendered.mix, timeline: rendered.timeline, duration: rendered.duration, waves: wavesOf(rendered) };
      setTakes((old) => ({ ...old, [to]: { episode, track } }));
    } catch {
      loading.current.delete(to);
      pack.current = undefined;
      wanted.current = false;
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(language); }, [language, load]);
  useEffect(() => () => player.reset(), [player]); // Leaving the page stops the sound.

  const take = takes[language];
  useEffect(() => {
    if (!take) return;
    player.load(take.track);
    if (wanted.current) player.play();
    wanted.current = false;
  }, [take, player]);

  const shown = take?.episode ?? SAMPLE.episode;
  const guess = useMemo(() => guessTimeline(SAMPLE.episode, DEFAULT_MIX.gapSeconds), []);
  const { timeline, duration } = take?.track ?? guess;
  useEffect(() => {
    const move = () => lanes.current?.style.setProperty('--at', String(take ? player.position / take.track.duration : 0));
    move();
    return player.subscribe(move);
  }, [player, take]);

  const shapes = useMemo(() => take && {
    voice: take.track.timeline.map((line) => wavePath(take.track.waves.voice, (line.start / duration) * POINTS, (line.end / duration) * POINTS)),
    music: wavePath(take.track.waves.music),
  }, [take, duration]);
  const line = linesOf(shown).find((other) => other.id === speaking) ?? linesOf(shown)[0];
  const spoken = take?.track.timeline.find((other) => other.lineId === speaking);
  const word = pick(() => (spoken ? wordAt(line.text, spoken.start, spoken.end, player.position) : -1));
  const dye = (id: string) => shown.characters.findIndex((character) => character.id === id);
  const x = (at: number) => (at / duration) * POINTS;

  const toggle = () => {
    if (playing) return player.pause();
    player.unlock();
    if (take) return player.play();
    wanted.current = true;
    void load(language);
  };
  const change = (to: Language) => {
    if (to === language) return;
    if (playing) {
      player.pause();
      wanted.current = true;
    }
    setLanguage(to);
  };
  const jump = (event: PointerEvent<HTMLDivElement>) => {
    if (!take || (event.type === 'pointermove' && !event.buttons)) return;
    const box = event.currentTarget.getBoundingClientRect();
    player.seek(((event.clientX - box.left) / box.width) * duration);
  };

  return (
    <section className="wide demo" id="sample" aria-labelledby="sample-title">
      <h2 id="sample-title">Press play. Switch language.</h2>
      <div className="demo-box">
        <div className="demo-top">
          <button type="button" className="play" onClick={toggle}>
            {!take && !failed ? <Spinner /> : <Icon name={playing ? 'pause' : 'play'} />} {playing ? 'Pause' : 'Play episode'}
          </button>
          <p className="clock">{studioClock(seconds)} <span>/ {!take && '~'}{studioClock(duration)}</span></p>
          <div className="tabs" role="group" aria-label="Language">
            {READY.map((code) => (
              <button key={code} type="button" aria-pressed={code === language} onClick={() => change(code)}>
                <span lang={code}>{NATIVE[code]}</span>{code !== 'en-IN' && <small>{LANGUAGES[code]}</small>}
              </button>
            ))}
          </div>
        </div>
        <div className="demo-line" data-dye={dye(line.characterId)} data-speaking={(playing && word >= 0) || undefined}>
          <Face key={line.characterId} role={shown.characters[dye(line.characterId)].role} />
          <p lang={shown.language}><strong>{shown.characters[dye(line.characterId)].name}</strong><Words text={line.text} now={word} /></p>
        </div>
        <div className="timeline" ref={lanes} data-ready={take ? true : undefined} onPointerDown={jump} onPointerMove={jump} aria-hidden="true">
          <div className="tracks">
            <div className="track tall">
              <svg viewBox={`0 0 ${POINTS} 100`} preserveAspectRatio="none">
                {timeline.map((part, i) => (
                  <g key={part.lineId} data-dye={dye(part.characterId)} data-now={(take && part.lineId === speaking) || undefined}>
                    <rect x={x(part.start)} width={x(part.end - part.start)} height="100" />{shapes && <path d={shapes.voice[i]} />}
                  </g>
                ))}
              </svg>
            </div>
            <div className="track music"><svg viewBox={`0 0 ${POINTS} 100`} preserveAspectRatio="none">{shapes && <path d={shapes.music} />}</svg></div>
            {take && <span className="playhead" />}
          </div>
        </div>
        <div className="demo-end">
          <p className="hint">{failed ? 'The sample did not load. Check your internet connection and press play again.' : <><span lang={shown.language}>{shown.title}</span>, made in this studio. Change the language while it plays.</>}</p>
          <Link href={`/studio?story=${SAMPLE.id}`}>Open this story in the studio</Link>
        </div>
      </div>
    </section>
  );
}
