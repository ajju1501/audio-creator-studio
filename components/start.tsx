'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Icon } from './bits';
import { ScriptBox } from './script-box';
import { Ask, Notices } from './shared';
import { useQuestion, useStudio } from './use-studio';

/** The start box on the home page. It is the studio's own box, so work begun here carries on in the studio. */
export function Start() {
  const state = useStudio();
  const { question, dialog, ask, close } = useQuestion();
  const router = useRouter();
  const { active, versions } = state.project;
  const episode = active ? versions[active]?.episode : undefined;
  const going = state.work?.kind === 'analyze';
  useEffect(() => { router.prefetch('/studio'); }, [router]);
  useEffect(() => { if (going) router.push('/studio'); }, [going, router]);
  return (
    <div className="start-card" id="start">
      {episode && <Link className="resume" href="/studio"><Icon name="play" /><span>Go on with <strong lang={episode.language}>{episode.title}</strong></span></Link>}
      <ScriptBox state={state} ask={ask} home />
      <Notices notice={state.notice} />
      <Ask {...{ question, dialog, close }} />
    </div>
  );
}
