'use client';
import { Fragment, useEffect, useRef } from 'react';

/** A line whose words light up as they are spoken. The box follows the lit word when the line is longer than the screen. */
export function Words({ text, now }: { text: string; now: number }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const line = box.current;
    if (!line) return;
    const word = line.children[now] as HTMLElement | undefined;
    line.scrollLeft = word ? word.offsetLeft - line.offsetLeft - line.clientWidth / 2 : 0;
  }, [now, text]);
  return <span className="words" ref={box}>{text.trim().split(/\s+/).map((word, i) => <Fragment key={i}><span data-lit={i === now || undefined}>{word}</span>{' '}</Fragment>)}</span>;
}
