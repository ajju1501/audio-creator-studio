import Link from 'next/link';
import { Art, Face, Icon, Logo, Ransom } from '../components/bits';
import { Demo } from '../components/demo';
import { Film } from '../components/film';
import { Pile } from '../components/pile';
import { Start } from '../components/start';
import { NATIVE } from '../lib/client/words';
import { LANGUAGES } from '../lib/types';
import type { Language } from '../lib/types';

const FILES = [
  ['Full episode', 'Voices, music and effects, mixed and ready to publish.'],
  ['A Short for YouTube and Reels', 'A vertical video of your cast, with every word lit up as it is spoken.'],
  ['Voices only', 'Clean speech for lip-sync and animation.'],
  ['Music only', 'The full score, the same length as the episode.'],
  ['Effects only', 'Wind, thunder and bells, already in place.'],
  ['A track for each character', 'In one ZIP, with subtitles for your video editor.'],
  ['Subtitles in 23 languages', 'From Assamese to Urdu, timed to your episode.'],
];

const WAVE = [22, 38, 64, 48, 80, 58, 34, 20, 46, 72, 92, 66, 40, 28, 54, 84, 70, 44, 24, 36, 62, 88, 74, 50, 30, 18, 42, 68, 56, 32, 48, 76, 60, 38, 26, 16];

const TICKER = ['11 languages', 'No sign up', 'Original music', 'Every feeling', 'Free to try', 'Subtitles in 23'];

export default function Page() {
  return (
    <div className="landing">
      <div className="poster">
        <header className="top">
          <div className="wide">
            <p className="brand"><Logo /></p>
            <nav aria-label="On this page"><a href="#film">Film</a><a href="#sample">Sample</a><a href="#how">How it works</a><a href="#languages">Languages</a></nav>
            <Link className="button ink" href="/studio">Open studio</Link>
          </div>
        </header>
        <div className="wide opening">
          <h1><span className="unseen">Tell a story. Hear the whole cast.</span><Ransom text="Tell a" /><Ransom text="story" from={6} /><span className="strip" aria-hidden="true">Hear the whole cast.</span></h1>
          <Pile />
        </div>
        <div className="wide"><Start /></div>
      </div>
      <div className="ticker" aria-hidden="true"><div>{[0, 1, 2, 3].map((n) => <p key={n}>{TICKER.map((word) => <span key={word}>{word}</span>)}</p>)}</div></div>

      <main>
        <Film />

        <Demo />

        <section className="wide short-promo" aria-labelledby="short-title">
          <video src="/video/short.mp4" poster="/video/short.jpg" controls playsInline preload="none" width={540} height={960} aria-label="A Short made in this studio, in English" />
          <div>
            <h2 id="short-title">One press. One Short.</h2>
            <p className="lead">Your cast comes to life in a vertical video for YouTube Shorts and Reels. Faces talk, words light up, and nobody opens a video editor. This one was made here, exactly as you see it.</p>
            <Link className="button main" href="/studio?story=anklet"><Icon name="film" /> Try it with this story</Link>
          </div>
        </section>

        <section className="wide told" id="tell" aria-labelledby="told-title">
          <div>
            <h2 id="told-title">Your grandmother’s stories deserve a cast</h2>
            <p className="lead">Many of our best stories were never written down. Record one, or bring a voice note from the family group. The studio writes it down, gives each character their own lines, and turns it into an episode your children can play again.</p>
            <Link className="button main" href="/studio?start=tell"><Icon name="mic" /> Tell a story</Link>
          </div>
          <div className="told-shot">
            <p className="note" aria-label="A voice note, 28 seconds"><Icon name="play" />
              <span aria-hidden="true">{WAVE.map((height, i) => <i key={i} style={{ height: `${height}%` }} />)}</span><code>0:28</code></p>
            <p className="heard" lang="te">ఒకరోజు రాత్రి రాజు పరిగెత్తుకుంటూ వచ్చి, అమ్మమ్మ అమ్మమ్మ, బావిలోంచి ఎవరో పిలుస్తున్నారు అని భయంగా అన్నాడు…</p>
            <ul lang="te">
              <li data-dye="7"><b lang="en">Narrator</b> ఒకరోజు రాత్రి రాజు పరిగెత్తుకుంటూ వచ్చి భయంగా అన్నాడు.</li>
              <li data-dye="1"><b>రాజు</b> అమ్మమ్మ, అమ్మమ్మ! బావిలోంచి ఎవరో పిలుస్తున్నారు! <small lang="en">Scared</small></li>
              <li data-dye="2"><b>ముసలమ్మ</b> ఒరేయ్, అది నీ గొంతేరా! బావి తిరిగి చెప్తోంది. <small lang="en">Happy</small></li>
            </ul>
          </div>
        </section>

        <section className="wide dub-promo" aria-labelledby="dub-title">
          <Art name="tv" />
          <div>
            <h2 id="dub-title">Got a video? Make it speak Hindi</h2>
            <p className="lead">Or Tamil, Bengali, Odia… Drop in a short video and get it back in another language, with subtitles. The picture never leaves your device.</p>
            <Link className="button main" href="/dub"><Icon name="voice" /> Dub my video</Link>
          </div>
        </section>

        <section className="wide how" id="how" aria-labelledby="how-title">
          <h2 id="how-title">Three steps. That’s it.</h2>
          <ol>
            <li>
              <h3>Drop your story</h3>
              <p>Tell it aloud, paste it, or upload text, Word or PDF. Plain stories are turned into dialogue. Notes to the editor are left out.</p>
              <div className="shot script-shot" aria-hidden="true">
                <p data-dye="1"><b>Ramu</b> Then why did it leave the second one?</p>
                <p data-dye="2"><b>Grandma</b> Come here, I’ll tell you the story of that tree.</p>
                <p data-dye="0"><b>Vasanti</b> The tree really did laugh!</p>
              </div>
            </li>
            <li>
              <h3>Meet the cast</h3>
              <p>The studio finds each character, picks a voice, and decides if a line is whispered, scared or happy. Change any voice, line or scene music before you make it.</p>
              <div className="shot cast-shot" aria-hidden="true">
                <p data-dye="0"><Face role="girl" /><b>Vasanti</b><span>Girl</span></p>
                <p data-dye="1"><Face role="boy" /><b>Ramu</b><span>Boy</span></p>
                <p data-dye="2"><Face role="grandmother" /><b>Grandma</b><span>Grandmother</span></p>
              </div>
            </li>
            <li>
              <h3>Take it home</h3>
              <p>Every voice is listened to again for wrong words. Fix a line, make one more language, then take your files.</p>
              <div className="shot file-shot" aria-hidden="true">
                <p><Icon name="save" /><b>Full episode</b><span>MP3</span></p>
                <p><Icon name="film" /><b>Short video</b><span>MP4</span></p>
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
          <h2>Whose story will you keep?</h2>
          <Link className="button main" href="/studio">Make my episode</Link>
          <Art name="bulb" />
        </section>
      </main>
      <footer className="wide"><span>Voices, listening and language by Sarvam AI</span><span>The voices are AI-generated.</span></footer>
    </div>
  );
}
