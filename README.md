# Audio Creator Studio

**Try it live: https://audio-creator-studio.vercel.app**

Paste a story script, pick a language, and get a full-cast Indian audio episode: a fitting voice for every character, regional background music, sound effects, and files ready for your video editor.

Built with [Sarvam AI](https://www.sarvam.ai) for the Sarvam Year-End Hackathon, December 2026.

## What it does

1. **Reads your script.** It finds the characters, scenes and moods, and gives each character a voice: a girl, a boy, a grandmother, a narrator and so on.
2. **Makes the voices.** Each voice is listened to again, and lines with wrong or missing words are pointed out.
3. **Adds music and effects.** The music is original and made in your browser. Its style follows the language and the mood of each scene.
4. **Makes other languages.** The same episode can be made in Telugu, Hindi, Tamil, English, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi and Odia.
5. **Gives you files.** Download the final MP3, voices only, music only or effects only, or a ZIP with a track for each character and subtitles.

Two sample stories play at once in four languages, without using any credits.

## How it uses Sarvam

| Step | Sarvam service |
| --- | --- |
| Finding characters, scenes and moods | Sarvam 105B |
| Character voices | Bulbul v4 Flash |
| Listening back for wrong words | Saaras v4 |
| Reading scripts from PDF files, including scans | Document AI |
| Translating the whole story in context | Gemma 4, an open model on Sarvam's Token Factory |

## Run it

You need Node.js 22.9 or newer and a [Sarvam API key](https://indus.sarvam.ai/key-management).

1. Copy `.env.example` to `.env` and add your key. The key stays on the server and is never sent to the browser.
2. `npm install`
3. `npm run build`
4. `npm start`, then open http://localhost:3000. The home page shows what the app does; **Launch studio** opens the studio, where you can paste a script or upload up to three PDF, .docx or .txt files. A PDF can have up to 20 pages. The studio first reads the whole document: spoken lines are kept, notes and repeats are left out, and directions such as “frightened whisper” set how each line sounds. An episode holds up to 8,000 characters; a longer script, up to 60,000, is divided into parts at its scene breaks, and each character keeps the same voice in every part.

Scripts, edits and voices are saved in your browser. The server keeps finished results for up to a day, so the same line is not paid for twice.

### Spending limits

`DAILY_SPEND_CAP_RUPEES` (150) limits what the whole site spends in a day, and `VISITOR_DAILY_CAP_RUPEES` (25) limits one visitor. Addresses in `OWNER_NETWORKS` are only held to the daily total. On the live site the totals are kept in a shared Redis database, so every server counts together. Set `KV_REST_API_URL` and `KV_REST_API_TOKEN` to do the same; without them the totals are kept in memory and start again when the server restarts.

## Checks

- `npm test` uses a local stand-in for Sarvam. It needs no key and uses no credits.
- `npm run typecheck`

## Sample stories and voice test

- `npm run samples` makes the ready-made sample voices in `public/samples`. It uses credits and needs [ffmpeg](https://ffmpeg.org).
- `npm run voice-test` makes the clips we used to choose the Telugu voices. See the cost first with `npm run voice-test:dry`.

The voices are AI-generated. Please say so where you publish.
