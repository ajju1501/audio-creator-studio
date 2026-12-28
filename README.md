# Audio Creator Studio

**Try it live: https://audio-creator-studio.vercel.app**

**Tell a story, hear the whole cast.** Speak it, paste it or upload it. Audio Creator Studio turns it into a full Indian audio episode, with a fitting voice for every character, regional background music, sound effects, and files ready for a YouTube video.

[Open the studio](https://audio-creator-studio.vercel.app/studio) · [Tell a story aloud](https://audio-creator-studio.vercel.app/studio?start=tell) · [Hear a finished sample](https://audio-creator-studio.vercel.app/studio?story=anklet) · [Dub a video](https://audio-creator-studio.vercel.app/dub) · [Watch the demo film](https://audio-creator-studio.vercel.app/video/welcome.mp4)

[![Watch the 52-second demo film: paper cut-outs of a microphone, a megaphone and headphones, with the words Welcome to Audio Creator Studio](public/video/welcome.jpg)](https://audio-creator-studio.vercel.app/video/welcome.mp4)

![The studio with a finished Telugu episode: voices, music and effects on a timeline, the cast beside it, and the player below](docs/studio.jpg)

Built with [Sarvam AI](https://www.sarvam.ai) for the Sarvam Year-End Hackathon, December 2026.

## Why

Many of the best Indian stories were only ever told aloud, and small creators cannot pay a cast of actors in several languages. This app takes a story the way people already have it, such as a script, a PDF, or a grandmother's voice note, and gives it a cast.

## What it does

1. **Takes your story in any form.** Tell it aloud, bring a voice note, paste text, or upload PDF, Word or text files. A told story becomes a script in which each character speaks for themselves, and one press of **Make my episode** turns it into finished audio.
2. **Understands it before speaking.** It finds the characters, scenes and moods, leaves out notes to the editor, and decides which lines are whispered, scared or happy. You can change every choice.
3. **Makes the voices.** A girl, a boy, a grandmother, a narrator and so on. Each voice is listened to again, and lines with wrong or missing words are pointed out.
4. **Adds music and effects.** The music is original and made in your browser. Its style follows the language and the mood of each scene.
5. **Makes other languages.** The same episode can be made in Telugu, Hindi, Tamil, English, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi and Odia.
6. **Gives you files.** The final MP3, voices, music or effects only, a ZIP with a track for each character, and subtitles in 23 languages.
7. **Makes a Short.** One press turns the episode into a vertical video, up to 60 seconds long, for YouTube Shorts and Reels. The cast talks, and each word lights up as it is spoken. It is drawn and encoded in your own browser, so it uses no credits. [Watch one](https://audio-creator-studio.vercel.app/video/short.mp4).
8. **Dubs a video.** Bring a short video and get it back speaking another language, with subtitles. The first 30 seconds are dubbed. Only the sound is sent: the new voice is put on your video in your own browser. The voices are ready-made, so nobody's voice is copied. The page has a ready example to play in English and Hindi.

Two sample stories play at once in four languages, without using any credits.

| Tell a story aloud | Take every file you need |
| --- | --- |
| ![The home page: Tell a story, hear the whole cast, with a microphone button, a choice of language, and a button to upload a voice note](docs/tell.jpg) | ![The script beside the downloads: full episode, voices, music, sound effects and everything in a ZIP](docs/downloads.jpg) |

## How it uses Sarvam

```mermaid
flowchart LR
  V[Voice or voice note] -->|Dictate| W[Words]
  P[PDF or scan] -->|Document AI| W
  T[Pasted text] --> W
  W -->|Gemma 4| S[Clean script]
  S -->|Sarvam 105B| C[Cast and scenes]
  C -->|Sarvam Prism| F[A feeling for each line]
  F -->|Bulbul v4| A[Voices]
  A -->|Saaras v4| K[Checked voices]
  K --> M[Mix with music and effects]
  M --> D[MP3, ZIP]
  M --> H[Short video, made in the browser]
  M -->|Sarvam Translate| U[Subtitles]
  X[Your video] -->|Content Studio dubbing| Y[Dubbed video, subtitles]
```

| Step | Sarvam service | Code |
| --- | --- | --- |
| Writing down a story told aloud, without the "um"s | Dictate | [`app/api/dictate`](app/api/dictate/route.ts) |
| Reading scripts from PDF files, including scans | Document AI | [`lib/server/pdf.ts`](lib/server/pdf.ts) |
| Dividing a told story between its characters, and finding the spoken lines in a long document | Gemma 4 on Token Factory | [`lib/server/shape.ts`](lib/server/shape.ts), [`understand.ts`](lib/server/understand.ts) |
| Finding characters, scenes and moods | Sarvam 105B | [`lib/server/analyze.ts`](lib/server/analyze.ts) |
| Choosing how each line should sound | Sarvam Prism | [`lib/server/feelings.ts`](lib/server/feelings.ts) |
| Character voices | Bulbul v4 Flash | [`lib/server/sarvam.ts`](lib/server/sarvam.ts) |
| Listening back for wrong words | Saaras v4 | [`app/api/check`](app/api/check/route.ts) |
| Translating the whole story in context | Gemma 4 on Token Factory | [`app/api/translate`](app/api/translate/route.ts) |
| Subtitles, also in 12 languages that have no voices here | Sarvam Translate | [`lib/server/subtitles.ts`](lib/server/subtitles.ts) |
| Dubbing a video into another language | Content Studio, through its Dubbing API | [`app/api/dub`](app/api/dub/route.ts), [`lib/server/sarvam.ts`](lib/server/sarvam.ts) |

Three choices we tested on real stories:

- **Prism only acts when it is sure.** It gives each feeling a probability. Below 60% the line stays normal, because a wrong feeling sounds worse than none. The author's own directions always win, and the narrator does not act.
- **The author's words are never rewritten.** When a script is read, the model only points to lines. The words are copied from the original, and words the model drops are put back.
- **Subtitles are translated in numbered groups.** One line at a time, the name Raju became "the king". With its neighbours, it stays Raju.

Machine translation still makes mistakes, so ask someone who speaks the language to read the subtitles before you publish.

## Run it

You need Node.js 22.9 or newer and a [Sarvam API key](https://indus.sarvam.ai/key-management).

1. Copy `.env.example` to `.env` and add your key. The key stays on the server and is never sent to the browser.
2. `npm install`
3. `npm run build`
4. `npm start`, then open http://localhost:3000. Start right on the home page, or press **Open studio**: tell a story, paste a script, or upload up to three PDF, .docx or .txt files. A PDF can have up to 20 pages. The studio first reads the whole document: spoken lines are kept, notes and repeats are left out, and directions such as “frightened whisper” set how each line sounds. An episode holds up to 8,000 characters; a longer script, up to 60,000, is divided into parts at its scene breaks, and each character keeps the same voice in every part.

Scripts, edits and voices are saved in your browser. The server keeps finished results for up to a day, so the same line is not paid for twice. A recording is sent to Sarvam to be written down; the server keeps only the words, not the sound. A told story can be up to five minutes long.

### Spending limits

`DAILY_SPEND_CAP_RUPEES` (150) limits what the whole site spends in a day, and `VISITOR_DAILY_CAP_RUPEES` (25) limits one visitor. Dubbing costs the most, so `DUB_DAILY_CAP_RUPEES` (60) limits how much of the daily total it may use. Addresses in `OWNER_NETWORKS` are only held to the daily total and the dubbing limit. On the live site the totals are kept in a shared Redis database, so every server counts together. Set `KV_REST_API_URL` and `KV_REST_API_TOKEN` to do the same; without them the totals are kept in memory and start again when the server restarts.

## Checks

- `npm test` runs 147 tests with a local stand-in for Sarvam. It needs no key and uses no credits.
- `npm run typecheck`

## Sample stories and voice test

- `npm run samples` makes the ready-made sample voices in `public/samples`. It uses credits and needs [ffmpeg](https://ffmpeg.org).
- `node scripts/make-faces.mts` draws the paper cut-out faces of the cast. They are our own drawings, made by code.
- `npm run voice-test` makes the clips we used to choose the Telugu voices. See the cost first with `npm run voice-test:dry`.

The voices are AI-generated. Please say so where you publish.
