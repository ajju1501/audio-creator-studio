import Link from 'next/link';
import { Icon } from '../components/bits';
import { Demo } from '../components/demo';
import { Film } from '../components/film';
import { NATIVE } from '../lib/client/words';
import { LANGUAGES } from '../lib/types';
import type { Language } from '../lib/types';

const FILES = [
  ['Final episode', 'Voices, music and effects, mixed and ready to publish.'],
  ['Voices only', 'Clean speech for lip-sync and animation.'],
  ['Music only', 'The full score, the same length as the episode.'],
  ['Effects only', 'Wind, thunder and bells, already in place.'],
  ['A track for each character', 'In one ZIP, with subtitles for your video editor.'],
];

export default function Page() {
  return (
    <div className="landing">
      <header className="top">
        <div className="wide">
          <p className="brand">Audio Creator Studio</p>
          <nav aria-label="On this page"><a href="#how">How it works</a><a href="#languages">Languages</a><a href="#files">Your files</a></nav>
          <Link className="button main" href="/studio">Launch studio</Link>
        </div>
      </header>

      <main>
        <section className="wide opening">
          <h1>Paste a story.<br />Hear the whole cast.</h1>
          <div>
            <p className="lead">Turn a script into a full audio episode for your YouTube videos. Grandmother sounds like a grandmother, the boy sounds like a boy, and Indian music plays behind them.</p>
            <div className="row"><Link className="button main" href="/studio">Launch studio</Link><a className="button" href="#how">How it works</a></div>
          </div>
        </section>

        <Film />

        <Demo />

        <section className="wide how" id="how" aria-labelledby="how-title">
          <h2 id="how-title">From script to episode in three steps</h2>
          <ol>
            <li>
              <h3>Paste or upload your script</h3>
              <p>Bring a story from ChatGPT, Claude or your own notes, as text, Word or PDF. Write each line as a name and what they say.</p>
              <div className="shot script-shot" aria-hidden="true">
                <p data-dye="1"><b>Ramu</b> Then why did it leave the second one?</p>
                <p data-dye="2"><b>Grandma</b> Come here, I’ll tell you the story of that tree.</p>
                <p data-dye="0"><b>Vasanti</b> The tree really did laugh!</p>
              </div>
            </li>
            <li>
              <h3>Check the cast</h3>
              <p>The studio finds each character and picks a voice. Change any voice, line or scene music before you make it.</p>
              <div className="shot cast-shot" aria-hidden="true">
                <p data-dye="0"><b>Vasanti</b><span>Girl</span></p>
                <p data-dye="1"><b>Ramu</b><span>Boy</span></p>
                <p data-dye="2"><b>Grandma</b><span>Grandmother</span></p>
              </div>
            </li>
            <li>
              <h3>Make it and download</h3>
              <p>Every voice is listened to again for wrong words. Fix a line, make one more language, then take your files.</p>
              <div className="shot file-shot" aria-hidden="true">
                <p><Icon name="save" /><b>Final episode</b><span>MP3</span></p>
                <p><Icon name="save" /><b>Voices only</b><span>MP3</span></p>
                <p><Icon name="save" /><b>Everything</b><span>ZIP</span></p>
              </div>
            </li>
          </ol>
        </section>

        <section className="wide tongue-wall" id="languages" aria-labelledby="languages-title">
          <div>
            <h2 id="languages-title">One story, eleven languages</h2>
            <p className="lead">The whole story is translated together, so the jokes and the plot stay whole. Each language gets its own voices and its own style of music.</p>
          </div>
          <ul>
            {(Object.keys(LANGUAGES) as Language[]).map((code) => (
              <li key={code}><span lang={code}>{NATIVE[code]}</span>{code !== 'en-IN' && <small>{LANGUAGES[code]}</small>}</li>
            ))}
          </ul>
        </section>

        <section className="wide take" id="files" aria-labelledby="files-title">
          <div>
            <h2 id="files-title">Files your video editor will like</h2>
            <p className="lead">All tracks start together and have the same length. Drop them on the timeline and they line up.</p>
          </div>
          <dl>{FILES.map(([name, about]) => <div key={name}><dt>{name}</dt><dd>{about}</dd></div>)}</dl>
        </section>

        <section className="wide closing">
          <h2>Your next story is one paste away.</h2>
          <Link className="button main" href="/studio">Launch studio</Link>
        </section>
      </main>
      <footer className="wide"><span>Voices, listening and language by Sarvam AI</span><span>The voices are AI-generated.</span></footer>
    </div>
  );
}
