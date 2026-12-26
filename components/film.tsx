'use client';
import { useRef, useState } from 'react';
import { Icon } from './bits';

export function Film() {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const play = () => {
    video.current?.focus();
    video.current?.play().catch(() => setStarted(true));
  };
  return (
    <section className="wide film" id="film" aria-label="Film: how Audio Creator Studio works">
      <div>
        <video ref={video} controls={started} tabIndex={-1} playsInline preload="none" onPlay={() => setStarted(true)} poster="/video/how-it-works.jpg" width="1920" height="1080" src="/video/how-it-works.mp4" aria-label="A shadow-puppet film showing how a pasted Telugu script becomes a story with three voices, music and eleven languages" />
        {!started && <button className="main" onClick={play}><Icon name="play" />Watch the film</button>}
      </div>
      <p>See how it works in 41 seconds, with sound. The studio made every voice and note in it.</p>
    </section>
  );
}
