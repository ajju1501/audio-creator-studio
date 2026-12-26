// Adds a light tremble and softens the bright top end, so a voice sounds older.
import { spawn } from 'node:child_process';

const FILTER = 'vibrato=f=5.5:d=0.1,tremolo=f=4.8:d=0.2,highpass=f=110,treble=g=-5:f=4500,alimiter=limit=0.95';

export function ageVoice(audio) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-af', FILTER, '-f', 'wav', '-bitexact', 'pipe:1']);
    const chunks = [];
    let problem = '';
    ffmpeg.stdout.on('data', (d) => chunks.push(d));
    ffmpeg.stderr.on('data', (d) => (problem += d));
    ffmpeg.stdin.on('error', () => {});
    ffmpeg.on('error', () => reject(new Error('ffmpeg is needed for the older voice effect.')));
    ffmpeg.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg failed. ${problem}`));
      const wav = Buffer.concat(chunks);
      // A piped WAV has unknown sizes in its header, so write the real ones.
      const data = wav.indexOf('data');
      wav.writeUInt32LE(wav.length - 8, 4);
      wav.writeUInt32LE(wav.length - data - 8, data + 4);
      resolve(wav);
    });
    ffmpeg.stdin.end(audio);
  });
}
