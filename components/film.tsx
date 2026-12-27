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
    <section className="wide film" id="film" aria-labelledby="film-title">
      <h2 id="film-title">See it in 52 seconds</h2>
      <div>
        <video ref={video} controls={started} tabIndex={-1} playsInline preload="none" onPlay={() => setStarted(true)} poster="/video/welcome.jpg" width="1920" height="1080" src="/video/welcome.mp4" aria-label="A paper-collage film: drop in a story or say it aloud, and the studio gives each character a voice, adds music and sound effects, and gives you files to download" />
        {!started && <button className="main" onClick={play}><Icon name="play" />Watch the film</button>}
      </div>
      <p>Turn the sound on. The narrator is a Sarvam Bulbul voice.</p>
    </section>
  );
}
