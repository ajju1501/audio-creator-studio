'use client';
import type { RefObject } from 'react';
import type { State } from '../lib/client/studio';
import { studio } from './use-studio';
import type { Question } from './use-studio';

export function Notices({ notice }: { notice: State['notice'] }) {
  return (
    <div className="notices" role="status">
      {notice && (
        <div className="notice" data-bad={notice.bad || undefined} key={notice.id}>
          <p>{notice.text}</p>
          {notice.undo && <button type="button" onClick={notice.undo}>Undo</button>}
          <button type="button" onClick={studio.dismissNotice}>Close</button>
        </div>
      )}
    </div>
  );
}

export function Ask({ question, dialog, close }: { question: Question | null; dialog: RefObject<HTMLDialogElement | null>; close: () => void }) {
  return (
    <dialog ref={dialog} onClose={close} aria-labelledby="question-title">
      {question && (
        <>
          <h2 id="question-title">{question.title}</h2>
          <p>{question.text}</p>
          <div className="row">
            <button type="button" autoFocus onClick={close}>Keep my work</button>
            <button type="button" className="danger" onClick={() => { const { run } = question; close(); run(); }}>{question.action}</button>
          </div>
        </>
      )}
    </dialog>
  );
}
