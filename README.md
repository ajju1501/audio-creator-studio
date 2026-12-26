# Audio Creator Studio

Turn one story script into a full-cast Indian audio episode: a fitting voice for every character, regional background music, and files ready for video editing.

Built with [Sarvam AI](https://www.sarvam.ai) for the Sarvam Year-End Hackathon, December 2026.

**Status:** early build. The voice test works today; the web app comes next.

## Run the voice test

You need Node.js 22.9 or newer and a [Sarvam API key](https://indus.sarvam.ai/key-management). The older-voice effect also needs [ffmpeg](https://ffmpeg.org).

1. Copy `.env.example` to `.env` and add your key.
2. Check the cost without using credits: `npm run voice-test:dry`
3. Create the clips: `npm run voice-test`
4. Open `output/voice-test/index.html`, choose a voice for each character and press **Play scene**.

Finished clips are saved, so running it again does not pay for the same line twice.

## Run the checks

`npm test` uses a local stand-in server. It needs no key and uses no credits.

## Planned

- Find the characters, moods and scenes in a pasted script (Sarvam 105B)
- Create the same episode in other languages (Sarvam Translate)
- Listen back to every clip for wrong words (Saaras)
- Regional music, mixing, subtitles and a ZIP download
