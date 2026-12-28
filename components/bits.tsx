'use client';
import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties, ReactNode, TextareaHTMLAttributes } from 'react';
import type { Role } from '../lib/types';

const SHAPES = {
  play: <path d="M7 4.5v15l12-7.5z" />,
  pause: <path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z" />,
  stop: <path d="M6 6h12v12H6z" />,
  make: <path d="M14.8 6.1l3.1 3.1L6.6 20.5l-3.1-3.1zm-1 3.9L5.6 17.4l1 1 7.5-7.4zM18 2l.8 2.2L21 5l-2.2.8L18 8l-.8-2.2L15 5l2.2-.8zM8 3l.6 1.9L10.500 5.500 8.600 6.100 8 8l-.6-1.900L5.500 5.500 7.400 4.900zM19.500 13l.6 1.900 1.900.6-1.900.6-.6 1.900-.6-1.900-1.900-.6 1.900-.6z" fillRule="evenodd" />,
  upload: <path d="M12 3l5.700 5.700-1.400 1.400L13 6.800V16h-2V6.800L7.700 10.100 6.300 8.700zM4 15h2v4h12v-4h2v6H4z" />,
  save: <path d="M11 3h2v9.200l3.300-3.300 1.400 1.400L12 16l-5.700-5.700 1.400-1.400 3.300 3.300zM4 15h2v4h12v-4h2v6H4z" />,
  voice: <path d="M3 9v6h4l5 4.500v-15L7 9zm11.500-.5v7a4 4 0 0 0 0-7zm0-3.900v2a6 6 0 0 1 0 10.800v2a8 8 0 0 0 0-14.800z" />,
  mic: <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11h2a4.500 4.500 0 0 0 9 0h2a6.500 6.500 0 0 1-5.500 6.420V21h-2v-3.580A6.500 6.500 0 0 1 5.500 11z" />,
  text: <path d="M4 5h16v2H4zm0 6h16v2H4zm0 6h10v2H4z" />,
  music: <path d="M8 4l12-2v14.500a3 3 0 1 1-2-2.800V7.400l-8 1.300v9.800a3 3 0 1 1-2-2.800z" />,
  spark: <path d="M13 2L4 14h6l-1 8 9-12h-6z" />,
  start: <path d="M5 5h2v14H5zm14 0v14L8.500 12z" />,
  again: <path d="M12 5a7 7 0 1 0 6.7 9h-2.1A5 5 0 1 1 12 7c1.4 0 2.6.6 3.5 1.5L13 11h7V4l-3 3a7 7 0 0 0-5-2z" />,
  film: <path d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm3 6v8l6-4z" fillRule="evenodd" />,
  plus: <path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" />,
  more: <path d="M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />,
  bin: <path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zm4 2v8h1.5v-8zm2.5 0v8H14v-8z" fillRule="evenodd" />,
} as const;

export const Icon = ({ name }: { name: keyof typeof SHAPES }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">{SHAPES[name]}</svg>
);

export const Spinner = () => <span className="spinner" aria-hidden="true" />;

/** A text box that grows with its text, also in browsers without field-sizing. */
export function GrowingText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || CSS.supports('field-sizing', 'content')) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight + 2}px`;
  }, [props.value]);
  return <textarea ref={box} rows={1} {...props} />;
}

export function Field({ label, children, className = '' }: { label: ReactNode; children: ReactNode; className?: string }) {
  return <label className={`field ${className}`}><span>{label}</span>{children}</label>;
}

export function Slider({ icon, label, value, shown, min, max, step, onChange }: {
  icon?: keyof typeof SHAPES; label: string; value: number; shown: string; min: number; max: number; step: number; onChange: (value: number) => void;
}) {
  return (
    <label className="slider">
      <span className="slider-name">{icon && <Icon name={icon} />}{label}</span><span className="shown" aria-hidden="true">{shown}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown}
        onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export function Problem({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="problem" role="alert"><p>{children}</p>{action}</div>;
}

export const Logo = () => <span className="logo"><span>Audio</span> <span>Creator</span> <span>Studio</span></span>;

/** Letters cut out of magazines. Read aloud by the heading around it, not letter by letter. */
export const Ransom = ({ text, from = 0 }: { text: string; from?: number }) => (
  <span className="ransom" aria-hidden="true">{[...text].map((letter, i) => (letter === ' ' ? <i key={i} /> : <b key={i} style={{ '--n': from + i } as CSSProperties}>{letter}</b>))}</span>
);

const RAYS = Array.from({ length: 40 }, (_, i) => {
  const r = i % 2 ? 76 : 100;
  const a = (i * Math.PI) / 20;
  return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
export const Burst = () => <svg className="burst" viewBox="-100 -100 200 200" aria-hidden="true"><polygon points={RAYS} /></svg>;

/** A member of the cast. The mouth moves while they speak. A second person with the same role looks the other way. */
export const Face = ({ role, twin }: { role: Role; twin?: boolean }) => (
  <span className="face" data-twin={twin || undefined}>
    <img src={`/art/faces/${role}.webp`} alt="" draggable={false} /><img className="talk" src={`/art/faces/${role}-talk.webp`} alt="" draggable={false} />
  </span>
);

/** Our own paper cut-outs, in public/art. They only decorate. */
export const Art = ({ name, className = '' }: { name: string; className?: string }) => <img className={`art ${className}`} src={`/art/${name}.webp`} alt="" draggable={false} />;
