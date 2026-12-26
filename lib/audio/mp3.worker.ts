import { makeEncoder, type Mp3Format } from './mp3-encoder';

export type ToWorker = { format: Mp3Format } | { chunk: Int16Array<ArrayBuffer>[] } | { end: true };
const scope = self as unknown as { onmessage: (e: MessageEvent<ToWorker>) => void; postMessage: (m: unknown, t?: Transferable[]) => void };
let encoder: ReturnType<typeof makeEncoder>;

scope.onmessage = ({ data }) => {
  if ('format' in data) encoder = makeEncoder(data.format);
  else if ('chunk' in data) encoder.add(data.chunk[0], data.chunk[1]);
  else { const parts = encoder.finish(); scope.postMessage({ parts }, parts.map((p) => p.buffer)); return; }
  scope.postMessage({ ready: true });
};
