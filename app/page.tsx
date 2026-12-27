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
  ['Subtitles in 23 languages', 'From Assamese to Urdu, timed to your episode.'],
];

const WAVE = [22, 38, 64, 48, 80, 58, 34, 20, 46, 72, 92, 66, 40, 28, 54, 84, 70, 44, 24, 36, 62, 88, 74, 50, 30, 18, 42, 68, 56, 32, 48, 76, 60, 38, 26, 16];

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
          <h1>Tell a story.<br />Hear the whole cast.</h1>
          <div>
            <p className="lead">Speak it, paste it or upload it, in any of 11 languages. Grandmother sounds like a grandmother, the boy sounds like a boy, and Indian music plays behind them. Then download it for your YouTube video.</p>
            <div className="row"><Link className="button main" href="/studio">Launch studio</Link><Link className="button" href="/studio?start=tell"><Icon name="mic" /> Tell a story</Link></div>
          </div>
        </section>

        <Film />

        <Demo />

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

        <section className="wide how" id="how" aria-labelledby="how-title">
          <h2 id="how-title">From story to episode in three steps</h2>
          <ol>
            <li>
              <h3>Bring your story</h3>
              <p>Tell it aloud, paste it, or upload text, Word or PDF. Plain stories are turned into dialogue. Notes to the editor are left out.</p>
              <div className="shot script-shot" aria-hidden="true">
                <p data-dye="1"><b>Ramu</b> Then why did it leave the second one?</p>
                <p data-dye="2"><b>Grandma</b> Come here, I’ll tell you the story of that tree.</p>
                <p data-dye="0"><b>Vasanti</b> The tree really did laugh!</p>
              </div>
            </li>
            <li>
              <h3>Check the cast</h3>
              <p>The studio finds each character, picks a voice, and decides if a line is whispered, scared or happy. Change any voice, line or scene music before you make it.</p>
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
          <h2>Whose story will you keep?</h2>
          <Link className="button main" href="/studio">Launch studio</Link>
        </section>
      </main>
      <footer className="wide"><span>Voices, listening and language by Sarvam AI</span><span>The voices are AI-generated.</span></footer>
    </div>
  );
}
