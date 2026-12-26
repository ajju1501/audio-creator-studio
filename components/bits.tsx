'use client';
import { useLayoutEffect, useRef } from 'react';
import type { ReactNode, TextareaHTMLAttributes } from 'react';

const SHAPES = {
  play: <path d="M7 4.5v15l12-7.5z" />,
  pause: <path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z" />,
  stop: <path d="M6 6h12v12H6z" />,
  again: <path d="M12 5a7 7 0 1 0 6.7 9h-2.1A5 5 0 1 1 12 7c1.4 0 2.6.6 3.5 1.5L13 11h7V4l-3 3a7 7 0 0 0-5-2z" />,
  plus: <path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" />,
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

export function Slider({ label, value, shown, min, max, step, onChange }: {
  label: string; value: number; shown: string; min: number; max: number; step: number; onChange: (value: number) => void;
}) {
  return (
    <label className="slider">
      <span>{label}</span><span className="shown" aria-hidden="true">{shown}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown}
        onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export function Problem({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="problem" role="alert"><p>{children}</p>{action}</div>;
}
