'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as api from '../lib/client/api';
import { audioEngine } from '../lib/client/audio';
import { Player } from '../lib/client/player';
import { clipStore, loadProject, saveProject } from '../lib/client/storage';
import { Studio, firstState } from '../lib/client/studio';

export function download(file: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export const player = new Player();
export const studio: Studio = new Studio({
  api, player, download, engine: audioEngine, load: loadProject, save: saveProject,
  clips: clipStore(() => studio.notify('This browser is not saving the voices. Download your files before you close this page.', { bad: true })),
});

export function useStudio() {
  const state = useSyncExternalStore(studio.subscribe, studio.getState, () => firstState);
  useEffect(() => {
    void studio.start();
    window.addEventListener('pagehide', studio.saveNow);
    return () => window.removeEventListener('pagehide', studio.saveNow);
  }, [studio]); // Not constant while developing: a hot reload makes a new one.
  // Leaving now would lose work that is still running, or text the browser refused to save.
  const risky = Boolean(state.work) || Boolean(state.packing) || (state.notSaving && Boolean(state.project.script || state.project.active));
  useEffect(() => {
    if (!risky) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [risky]);
  return state;
}

/** Re-renders only when the picked value changes, so the clock does not redraw the whole page. */
export const usePlayer = <T extends string | number | boolean | undefined>(pick: (player: Player) => T): T =>
  useSyncExternalStore(player.subscribe, () => pick(player), () => pick(player));

export interface Question { title: string; text: string; action: string; run: () => void }

/** Asks before losing work. */
export function useQuestion() {
  const [question, setQuestion] = useState<Question | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (question) dialog.current?.showModal(); }, [question]);
  return { question, dialog, ask: setQuestion, close: () => { dialog.current?.close(); setQuestion(null); } };
}
