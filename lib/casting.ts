import type { Voice } from './types';

// Telugu voices chosen by ear on Dec 26, 2026.
export const APPROVED_TELUGU = {
  girl: { speaker: 'sravani_te_companion', pace: 1.05, pitch: 0.2 },
  boy: { speaker: 'charan_te_companion', pace: 1.1, pitch: 0.35 },
  grandmother: { speaker: 'roopa_hi_narration', pace: 0.8, pitch: -0.3, aged: true },
} satisfies Record<string, Voice>;
