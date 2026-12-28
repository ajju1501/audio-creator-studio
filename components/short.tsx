'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Version } from '../lib/client/project';
import type { Track } from '../lib/client/player';
import { SHORT_SECONDS, cutFor, makeShort } from '../lib/client/short';
import { fileName } from '../lib/client/studio';
import { LANGUAGES } from '../lib/types';
import { Field, Icon, Problem } from './bits';
import { download, player } from './use-studio';

/** Makes the vertical video as soon as it opens. The frames are shown while they are drawn. */
export function ShortMaker({ version, track, close }: { version: Version; track: Track; close: () => void }) {
  const { episode } = version;
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [from, setFrom] = useState(0);
  const [again, setAgain] = useState(0);
  const [part, setPart] = useState(0);
  const [film, setFilm] = useState<{ file: File; url: string } | null>(null);
  const [problem, setProblem] = useState('');
  const starts = useMemo(() => episode.scenes.map((scene, i) => ({
    title: scene.title || `Scene ${i + 1}`, line: track.timeline.find((timed) => scene.lines.some(({ id }) => id === timed.lineId))?.lineId,
  })).filter(({ line }) => line), [episode, track]);
  const cut = cutFor(track.timeline, track.duration, starts[from]?.line);
  const long = track.duration > SHORT_SECONDS;

  useEffect(() => {
    player.pause();
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    const stop = new AbortController();
    setFilm(null);
    setPart(0);
    setProblem('');
    makeShort({ episode, track, cut, canvas: canvas.current!, small: matchMedia('(max-width: 47.99rem)').matches, signal: stop.signal, onProgress: setPart })
      .then((video) => {
        if (stop.signal.aborted) return;
        const file = new File([video], `${fileName(episode)} - Short (${LANGUAGES[episode.language]}).mp4`, { type: 'video/mp4' });
        setFilm({ file, url: URL.createObjectURL(file) });
      })
      .catch((error: unknown) => { if (!stop.signal.aborted) setProblem(error instanceof Error && error.message ? error.message : 'The video could not be made. Please try again.'); });
    return () => stop.abort();
  }, [episode, track, cut.start, cut.end, again]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (film) URL.revokeObjectURL(film.url); }, [film]);

  const canShare = film && typeof navigator.canShare === 'function' && navigator.canShare({ files: [film.file] });
  const share = () => void navigator.share({ files: [film!.file], title: episode.title }).catch(() => { /* Closed without sharing. */ });
  return (
    <dialog ref={dialog} className="short" aria-labelledby="short-title" onClose={close}>
      <div className="short-top">
        <h2 id="short-title">{film ? 'Your Short is ready' : 'Making your Short'}</h2>
        <button type="button" className="quiet" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <div className="short-screen">
        <canvas ref={canvas} hidden={Boolean(film)} aria-hidden="true" />
        {film && <video src={film.url} controls playsInline aria-label={`Short video of ${episode.title}`} />}
      </div>
      <div className="short-side">
        {problem ? <Problem action={<button type="button" onClick={() => setAgain(again + 1)}>Try again</button>}>{problem}</Problem>
          : film ? (
            <div className="row">
              <button type="button" className="main" onClick={() => download(film.file, film.file.name)}><Icon name="save" /> Download</button>
              {canShare && <button type="button" onClick={share}><Icon name="upload" /> Share</button>}
            </div>
          ) : <><progress value={part} max={1} aria-label="Making the video" /><p className="hint">{Math.round(part * 100)}%. It is made on your device, so keep this page open.</p></>}
        {long && starts.length > 1 && (
          <Field label="Start from">
            <select value={from} onChange={(event) => setFrom(Number(event.target.value))}>{starts.map(({ title, line }, i) => <option key={line} value={i}>{title}</option>)}</select>
          </Field>
        )}
        <p className="hint">{Math.round(cut.end - cut.start)} seconds, vertical, for YouTube Shorts and Reels.{long && ` A Short holds up to ${SHORT_SECONDS} seconds, so the story is cut at the end of a line.`} The voices are AI-generated. Say so where you post it.</p>
      </div>
    </dialog>
  );
}
