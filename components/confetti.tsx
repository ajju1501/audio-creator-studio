import type { CSSProperties } from 'react';

const COLOURS = ['var(--yellow)', 'var(--blue)', 'var(--red)', 'var(--pink)', 'var(--green)', '#fff'];
const PIECES = Array.from({ length: 44 }, (_, i) => {
  const spread = (n: number) => ((i * n) % 101) / 100; // Looks random, but is the same every time.
  return {
    '--to-x': `${(spread(37) - 0.5) * 90}vw`, '--to-y': `${-15 - spread(61) * 50}vh`, '--spin': `${(spread(23) - 0.5) * 1400}deg`,
    '--size': `${0.75 + spread(47) * 1.25}rem`, '--late': `${spread(71) * 0.18}s`, background: COLOURS[i % COLOURS.length],
  } as CSSProperties;
});

/** A burst of torn paper, once, when a new episode is ready. */
export const Confetti = () => <div className="confetti" aria-hidden="true">{PIECES.map((style, i) => <i key={i} style={style} />)}</div>;
