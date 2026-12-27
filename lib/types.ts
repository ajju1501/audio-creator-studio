// The shared contract between the Sarvam engine, the audio engine and the web app.
// Change this file only from the main session.

export const LANGUAGES = {
  'te-IN': 'Telugu', 'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'en-IN': 'English',
  'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi', 'bn-IN': 'Bengali',
  'gu-IN': 'Gujarati', 'pa-IN': 'Punjabi', 'od-IN': 'Odia',
} as const;
export type Language = keyof typeof LANGUAGES;

/** Subtitles can also be written in these languages, which have no voices yet. */
export const SUBTITLE_LANGUAGES = {
  ...LANGUAGES,
  'as-IN': 'Assamese', 'brx-IN': 'Bodo', 'doi-IN': 'Dogri', 'ks-IN': 'Kashmiri', 'kok-IN': 'Konkani', 'mai-IN': 'Maithili',
  'mni-IN': 'Manipuri', 'ne-IN': 'Nepali', 'sa-IN': 'Sanskrit', 'sat-IN': 'Santali', 'sd-IN': 'Sindhi', 'ur-IN': 'Urdu',
} as const;
export type SubtitleLanguage = keyof typeof SUBTITLE_LANGUAGES;

export type Role = 'girl' | 'boy' | 'woman' | 'man' | 'grandmother' | 'grandfather' | 'narrator';
export const MOODS = ['calm', 'playful', 'spooky', 'tense', 'sad', 'devotional', 'heroic', 'happy'] as const;
export type Mood = (typeof MOODS)[number];
export const EFFECTS = ['wind', 'thunder', 'bell', 'conch', 'heartbeat', 'whoosh', 'pop'] as const;
export type Effect = (typeof EFFECTS)[number];

export const EMOTIONS = ['whisper', 'soft', 'sad', 'scared', 'angry', 'excited', 'happy', 'serious'] as const;
export type Emotion = (typeof EMOTIONS)[number];

export interface Voice {
  speaker: string; // Bulbul v4 Flash speaker ID
  pace: number; // 0.5 to 2
  pitch: number; // -0.5 to 0.5
  aged?: boolean; // The audio engine adds a light tremble in the browser.
}
export interface Character { id: string; name: string; role: Role; voice: Voice; tones?: ('deep' | 'soft' | 'bright' | 'slow' | 'fast')[] }
export interface Line { id: string; characterId: string; text: string; effect?: Effect; emotion?: Emotion }
export interface Scene { id: string; title: string; mood: Mood; lines: Line[] }
export interface Episode { title: string; language: Language; characters: Character[]; scenes: Scene[] }

export const LIMITS = { scriptChars: 8000, lineChars: 500, lines: 80, characters: 8 } as const;

/** Dubbing a video. These are Sarvam's ready-made dubbing voices. */
export const DUB_SECONDS = 30;
export const DUB_VOICES = {
  priya: 'Priya, cheerful woman', ishita: 'Ishita, clear woman', simran: 'Simran, mature woman',
  dev: 'Dev, easy-going man', shubh: 'Shubh, confident man', rahul: 'Rahul, deep man',
} as const;
export type DubVoice = keyof typeof DUB_VOICES;

// ---- HTTP API. Every failure is JSON: { error: string } in plain words, with a 4xx or 5xx status.
/** POST /api/analyze -> Episode */
export interface AnalyzeRequest { script: string; language: Language }
/** POST /api/understand -> the script with only its spoken lines, and how many lines of notes were left out */
export interface UnderstandRequest { script: string; language: Language }
export interface Understood { script: string; leftOut: number }
/** POST /api/dictate, multipart: audio (wav, up to 30 seconds), language -> the words that were told */
export interface Dictated { text: string }
/** POST /api/shape -> a told or written story as a script of "Name: words" lines */
export interface ShapeRequest { story: string; language: Language }
/** POST /api/subtitles -> the same lines in another language, in the same order */
export interface SubtitlesRequest { lines: string[]; from: Language; to: SubtitleLanguage }
/** POST /api/speak -> audio/wav body, 24 kHz mono, before the aged effect */
export interface SpeakRequest { text: string; language: Language; voice: Voice; emotion?: Emotion; take?: number } // take 1, 2... asks for a new recording
/** POST /api/translate -> Episode with the same ids, new text and voices suited to the language */
export interface TranslateRequest { episode: Episode; to: Language }
/** POST /api/check, multipart: audio (wav), text, language -> CheckResult */
export interface CheckResult { ok: boolean; transcript: string; missing: string[] }
/** POST /api/dub, multipart: audio (wav, up to 30 seconds), from, to, voice -> a ticket for the two calls below */
export interface DubRequest { audio: Blob; from: Language | 'auto'; to: Language; voice: DubVoice }
/** POST /api/dub/status with { ticket } -> how far it is, from 0 to 100. POST /api/dub/result with { ticket, kind } -> the file */
export interface DubProgress { ready: boolean; progress: number }

// ---- Audio engine, browser only. Exported from lib/audio/index.ts.
export interface MixOptions { voice: number; music: number; effects: number; gapSeconds: number } // levels 0 to 1
export interface TimedLine { lineId: string; characterId: string; text: string; start: number; end: number }
export interface RenderedEpisode {
  duration: number;
  timeline: TimedLine[];
  mix: AudioBuffer;
  music: AudioBuffer;
  effects: AudioBuffer;
  voices: Record<string, AudioBuffer>; // by character id, each the full episode length
}
export type RenderEpisode = (episode: Episode, clips: Record<string, ArrayBuffer>, options: MixOptions) => Promise<RenderedEpisode>;
export type ToMp3 = (audio: AudioBuffer) => Promise<Blob>;
export type ToSrt = (timeline: TimedLine[]) => string;
export type BuildZip = (episode: Episode, rendered: RenderedEpisode) => Promise<Blob>;
