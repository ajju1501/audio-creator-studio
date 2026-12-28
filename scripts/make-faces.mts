// Draws the paper cut-out faces of the cast, one for each role, with a closed and an open mouth.
//   node scripts/make-faces.mts    writes public/art/faces/*.webp
// The faces are our own drawings, printed as newspaper dots and cut out with a paper edge, like the rest of the collage.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const W = 600;
const H = 660;
const OUT = new URL('../public/art/faces/', import.meta.url).pathname;

interface Look { skin?: string; back?: string; front?: string; body: string; eyes?: number; brows?: string; age?: boolean; top?: string; jaw?: number }

const eye = (x: number, size: number) => `
  <ellipse cx="${x}" cy="300" rx="${size * 1.25}" ry="${size}" fill="#fff" stroke="#111" stroke-width="7"/>
  <circle cx="${x + 2}" cy="302" r="${size * 0.68}" fill="#0a0a0a"/><circle cx="${x + size * 0.32}" cy="${302 - size * 0.32}" r="${size * 0.22}" fill="#fff"/>
  <path d="M${x - size * 1.45} ${300 - size * 0.35}Q${x} ${300 - size * 1.75} ${x + size * 1.45} ${300 - size * 0.35}" fill="none" stroke="#0a0a0a" stroke-width="11" stroke-linecap="round"/>`;
const mouth = (open: boolean) => (open
  ? `<path d="M238 402Q300 384 362 402Q358 486 300 488Q242 486 238 402Z" fill="#0a0a0a" stroke="#0a0a0a" stroke-width="8" stroke-linejoin="round"/>
     <path d="M250 405Q300 392 350 405L346 424Q300 414 254 424Z" fill="#fff"/><path d="M262 466Q300 438 338 466Q322 484 300 484Q278 484 262 466Z" fill="#8a8a8a"/>`
  : `<path d="M240 410Q300 458 360 410" fill="none" stroke="#0a0a0a" stroke-width="13" stroke-linecap="round"/><path d="M276 452Q300 462 324 452" fill="none" stroke="#777" stroke-width="7" stroke-linecap="round"/>`);
const glasses = `<g fill="none" stroke="#0a0a0a" stroke-width="13"><circle cx="236" cy="302" r="52"/><circle cx="364" cy="302" r="52"/><path d="M288 296Q300 284 312 296M184 292L158 280M416 292L442 280"/></g>`;
const jhumka = (x: number) => `<circle cx="${x}" cy="352" r="12" fill="#fff" stroke="#0a0a0a" stroke-width="6"/><path d="M${x - 19} 392Q${x} 354 ${x + 19} 392Z" fill="#fff" stroke="#0a0a0a" stroke-width="6"/><circle cx="${x}" cy="400" r="6" fill="#0a0a0a"/>`;
const bindi = (y = 236, r = 11) => `<circle cx="300" cy="${y}" r="${r}" fill="#0a0a0a"/>`;
const shoulders = (fill: string) => `<path d="M60 680Q70 548 214 522Q300 560 386 522Q530 548 540 680Z" fill="${fill}"/>`;

function face({ skin = 'url(#skin)', back = '', front = '', body, eyes = 25, brows = '', age, top = '', jaw = 455 }: Look, open: boolean) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="skin" cx="0.4" cy="0.38" r="0.75"><stop offset="0" stop-color="#e4e4e4"/><stop offset="0.55" stop-color="#c2c2c2"/><stop offset="1" stop-color="#7c7c7c"/></radialGradient>
    <linearGradient id="hair" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#3a3a3a"/><stop offset="0.35" stop-color="#0c0c0c"/><stop offset="1" stop-color="#050505"/></linearGradient>
    <linearGradient id="grey" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="0.6" stop-color="#d0d0d0"/><stop offset="1" stop-color="#8f8f8f"/></linearGradient>
    <linearGradient id="cloth" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="#f4f4f4"/><stop offset="1" stop-color="#a0a0a0"/></linearGradient>
    <linearGradient id="dark" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="#4a4a4a"/><stop offset="1" stop-color="#0c0c0c"/></linearGradient>
  </defs>
  ${back}
  <path d="M242 420H358V540Q300 590 242 540Z" fill="#8a8a8a"/>
  ${body}
  <ellipse cx="160" cy="312" rx="27" ry="40" fill="#a6a6a6" stroke="#0a0a0a" stroke-width="6"/><ellipse cx="440" cy="312" rx="27" ry="40" fill="#7c7c7c" stroke="#0a0a0a" stroke-width="6"/>
  <path d="M160 270Q160 118 300 118Q440 118 440 270Q444 380 392 ${jaw - 10}Q352 502 300 502Q248 502 208 ${jaw - 10}Q156 380 160 270Z" fill="${skin}" stroke="#0a0a0a" stroke-width="7"/>
  <path d="M440 270Q444 380 392 ${jaw - 10}Q352 502 300 502Q380 440 396 330Q402 270 392 210Q436 230 440 270Z" fill="#555" opacity="0.35"/>
  ${eye(236, eyes)}${eye(364, eyes)}
  ${brows || '<path d="M194 246Q234 222 272 244M328 244Q366 222 406 246" fill="none" stroke="#0a0a0a" stroke-width="14" stroke-linecap="round"/>'}
  <path d="M302 312Q318 350 316 358Q302 372 282 362" fill="none" stroke="#2a2a2a" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  ${age ? '<path d="M206 372Q214 398 208 424M394 372Q386 398 392 424M250 196Q300 184 350 196M262 172Q300 164 338 172M176 330L198 338M424 330L402 338" fill="none" stroke="#4a4a4a" stroke-width="6" stroke-linecap="round"/>' : ''}
  ${mouth(open)}${top}${front}</svg>`;
}

const braid = (side: 1 | -1) => [0, 1, 2, 3].map((n) => `<ellipse cx="${300 + side * (182 + n * 5)}" cy="${388 + n * 52}" rx="36" ry="35" fill="url(#hair)" stroke="#777" stroke-width="5"/>`).join('')
  + `<path d="M${300 + side * 198} 592l-46 -26v52zm0 0l46 -26v52z" fill="#fff" stroke="#0a0a0a" stroke-width="7" stroke-linejoin="round"/>`;

const FACES: Record<string, Look> = {
  girl: {
    back: '<path d="M126 330Q104 74 300 74Q496 74 474 330Q474 400 440 420H160Q126 400 126 330Z" fill="url(#hair)"/>',
    body: shoulders('url(#cloth)') + '<path d="M214 522Q300 640 386 522" fill="none" stroke="#0a0a0a" stroke-width="16"/>' + [120, 190, 410, 480].map((x) => `<circle cx="${x}" cy="610" r="13" fill="#0a0a0a"/>`).join(''),
    front: '<path d="M300 110Q176 128 156 292Q208 252 236 214Q276 178 300 122Q324 178 364 214Q392 252 444 292Q424 128 300 110Z" fill="url(#hair)"/><path d="M190 172Q222 130 270 120" fill="none" stroke="#8a8a8a" stroke-width="8" stroke-linecap="round"/>' + bindi(232, 10) + braid(1) + braid(-1),
    eyes: 31,
  },
  boy: {
    body: shoulders('url(#dark)') + '<path d="M206 526L300 620L394 526L420 566L330 664H270L180 566Z" fill="#fff" stroke="#0a0a0a" stroke-width="7" stroke-linejoin="round"/>',
    front: '<path d="M146 292Q112 120 214 104Q226 58 286 82Q330 36 366 82Q440 74 436 136Q486 180 454 292Q436 236 408 214Q380 222 352 196Q316 226 278 198Q248 228 214 208Q166 236 146 292Z" fill="url(#hair)" stroke="#0a0a0a" stroke-width="6" stroke-linejoin="round"/><path d="M200 160Q232 124 280 122M330 120Q372 112 400 144" fill="none" stroke="#8a8a8a" stroke-width="8" stroke-linecap="round"/>',
    eyes: 30,
  },
  woman: {
    back: '<path d="M120 580Q90 440 122 260Q140 72 300 72Q460 72 478 260Q510 440 480 580Q440 620 400 580H200Q160 620 120 580Z" fill="url(#hair)"/>',
    body: shoulders('url(#cloth)') + '<path d="M386 522Q300 610 150 680H330Q440 620 470 552Z" fill="#111"/><path d="M400 540Q316 622 210 680" fill="none" stroke="#fff" stroke-width="9" stroke-dasharray="16 12"/>',
    front: '<path d="M300 106Q160 122 150 330Q180 300 204 236Q260 190 300 116Q340 190 396 236Q420 300 450 330Q440 122 300 106Z" fill="url(#hair)"/><path d="M182 190Q210 136 268 120" fill="none" stroke="#8a8a8a" stroke-width="8" stroke-linecap="round"/>' + bindi(230, 12) + jhumka(152) + jhumka(448),
    eyes: 27,
  },
  man: {
    body: shoulders('url(#cloth)') + '<path d="M212 520L300 610L388 520L424 556L334 680H266L176 556Z" fill="#e9e9e9" stroke="#0a0a0a" stroke-width="8" stroke-linejoin="round"/><path d="M300 612V680" stroke="#0a0a0a" stroke-width="8"/>',
    front: '<path d="M148 300Q124 100 274 84Q450 64 456 190Q466 240 452 300Q436 262 432 216Q330 232 226 182Q174 220 148 300Z" fill="url(#hair)" stroke="#0a0a0a" stroke-width="6"/><path d="M236 150Q316 184 414 178" fill="none" stroke="#8a8a8a" stroke-width="8" stroke-linecap="round"/>',
    top: '<path d="M300 380Q258 360 222 398Q258 408 300 398Q342 408 378 398Q342 360 300 380Z" fill="#0a0a0a"/>',
    brows: '<path d="M190 248Q234 222 276 246M324 246Q366 222 410 248" fill="none" stroke="#0a0a0a" stroke-width="20" stroke-linecap="round"/>', eyes: 23, jaw: 468,
  },
  grandmother: {
    back: '<circle cx="300" cy="70" r="58" fill="url(#grey)" stroke="#0a0a0a" stroke-width="7"/><path d="M262 60Q300 30 338 60M258 84Q300 56 342 84" fill="none" stroke="#777" stroke-width="6"/>',
    body: shoulders('url(#cloth)') + '<path d="M130 680Q160 560 214 522Q260 600 420 680Z" fill="#161616"/><path d="M196 548Q250 624 380 680" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="18 12"/>',
    front: '<path d="M300 104Q152 108 148 320Q190 290 210 226Q266 188 300 114Q334 188 390 226Q410 290 452 320Q448 108 300 104Z" fill="url(#grey)" stroke="#0a0a0a" stroke-width="7" stroke-linejoin="round"/><path d="M186 226Q214 156 284 126M414 226Q386 156 316 126M172 262Q190 200 216 172M428 262Q410 200 384 172" fill="none" stroke="#777" stroke-width="6" stroke-linecap="round"/>' + bindi(222, 15) + glasses + jhumka(152) + jhumka(448),
    brows: '<path d="M200 238Q234 224 268 238M332 238Q366 224 400 238" fill="none" stroke="#777" stroke-width="11" stroke-linecap="round"/>', age: true, eyes: 21,
  },
  grandfather: {
    body: shoulders('url(#cloth)') + '<path d="M214 522Q300 600 386 522L398 552Q300 640 202 552Z" fill="#fff" stroke="#0a0a0a" stroke-width="7"/><path d="M300 606V680" stroke="#0a0a0a" stroke-width="8"/>',
    front: '<path d="M170 216Q104 210 116 300Q112 350 158 366Q148 290 184 232ZM430 216Q496 210 484 300Q488 350 442 366Q452 290 416 232Z" fill="url(#grey)" stroke="#0a0a0a" stroke-width="7" stroke-linejoin="round"/><path d="M230 150Q262 130 300 130" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/>' + glasses,
    top: '<path d="M300 378Q250 350 188 414Q178 436 194 440Q246 424 300 406Q354 424 406 440Q422 436 412 414Q350 350 300 378Z" fill="url(#grey)" stroke="#0a0a0a" stroke-width="8" stroke-linejoin="round"/>',
    brows: '<path d="M194 242Q234 216 274 240M326 240Q366 216 406 242" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round"/><path d="M194 252Q234 228 274 250M326 250Q366 228 406 252" fill="none" stroke="#0a0a0a" stroke-width="6" stroke-linecap="round"/>', age: true, eyes: 21, jaw: 464,
  },
  narrator: {
    body: shoulders('url(#dark)') + '<path d="M214 520Q300 590 386 520L394 556Q300 634 206 556Z" fill="#0a0a0a" stroke="#777" stroke-width="6"/>',
    front: '<path d="M152 280Q138 96 300 92Q462 96 448 280Q430 214 388 196Q300 214 212 196Q170 214 152 280Z" fill="url(#hair)" stroke="#0a0a0a" stroke-width="6"/><path d="M130 300Q104 40 300 40Q496 40 470 300" fill="none" stroke="#0a0a0a" stroke-width="40"/><path d="M144 230Q150 60 300 54" fill="none" stroke="#bbb" stroke-width="10" stroke-linecap="round"/><rect x="92" y="240" width="74" height="140" rx="34" fill="url(#cloth)" stroke="#0a0a0a" stroke-width="10"/><rect x="434" y="240" width="74" height="140" rx="34" fill="url(#cloth)" stroke="#0a0a0a" stroke-width="10"/><path d="M130 380Q140 500 214 512" fill="none" stroke="#0a0a0a" stroke-width="12"/><ellipse cx="222" cy="514" rx="34" ry="24" fill="#0a0a0a" stroke="#ddd" stroke-width="6"/>',
    eyes: 25,
  },
};

/** Newspaper dots at 45 degrees. Black and white areas stay solid, greys become dots. */
async function print(svg: string) {
  const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(W * H * 4);
  const turn = Math.PI / (3.6 * 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = (y * W + x) * 4;
    const u = x * Math.cos(Math.PI / 4) + y * Math.sin(Math.PI / 4);
    const v = y * Math.cos(Math.PI / 4) - x * Math.sin(Math.PI / 4);
    const screen = (Math.cos(u * turn * 2) * Math.cos(v * turn * 2) + 1) / 2;
    const ink = data[at] / 255 - (0.16 + screen * 0.68); // Dark where the grey is darker than the screen.
    const shade = Math.max(0, Math.min(1, 0.5 + ink * 4));
    out[at] = 16 + shade * 228; out[at + 1] = 16 + shade * 226; out[at + 2] = 16 + shade * 220;
    out[at + 3] = data[at + 3];
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}

/** A paper edge around the shape, a little uneven, as if cut with scissors. */
async function cutOut(picture: Buffer) {
  const edge = 13;
  const alpha = await sharp(picture).extractChannel(3).raw().toBuffer();
  const mask = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const reach = edge + 2.5 * Math.sin(x / 31 + y / 47) + 2 * Math.sin(y / 19 - x / 53);
    for (let a = 0; a < 24 && !mask[y * W + x]; a++) for (const r of [0, reach / 2, reach]) {
      const px = Math.round(x + r * Math.cos((a * Math.PI) / 12));
      const py = Math.round(y + r * Math.sin((a * Math.PI) / 12));
      if (px >= 0 && py >= 0 && px < W && py < H && alpha[py * W + px] > 127) { mask[y * W + x] = 255; break; }
    }
  }
  const soft = await sharp(mask, { raw: { width: W, height: H, channels: 1 } }).blur(0.8).extractChannel(0).raw().toBuffer();
  const paper = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) paper.set([246, 243, 234, soft[i]], i * 4);
  return sharp(paper, { raw: { width: W, height: H, channels: 4 } }).composite([{ input: picture }]).png().toBuffer();
}

mkdirSync(OUT, { recursive: true });
for (const [role, look] of Object.entries(FACES)) {
  for (const open of [false, true]) {
    const cut = await cutOut(await print(face(look, open)));
    await sharp(cut).resize(420).webp({ quality: 74, alphaQuality: 90 }).toFile(`${OUT}${role}${open ? '-talk' : ''}.webp`);
  }
}
console.log('Faces written to public/art/faces');
