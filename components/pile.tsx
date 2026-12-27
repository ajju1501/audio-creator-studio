'use client';
import { useEffect, useRef } from 'react';
import { Art, Burst } from './bits';

/** The cut-outs on the home page. They lean a little towards the mouse, the near ones more than the far ones. */
export function Pile() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const lean = (event: PointerEvent) => {
      box.current?.style.setProperty('--x', (event.clientX / innerWidth - 0.5).toFixed(3));
      box.current?.style.setProperty('--y', (event.clientY / innerHeight - 0.5).toFixed(3));
    };
    window.addEventListener('pointermove', lean, { passive: true });
    return () => window.removeEventListener('pointermove', lean);
  }, []);
  return <div className="pile" aria-hidden="true" ref={box}><Burst /><Art name="mic" /><Art name="horn" /><Art name="phones" /></div>;
}
