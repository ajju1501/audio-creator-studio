(() => {
  const $ = (id) => document.getElementById(id), put = (id, html) => { $(id).innerHTML = html; };
  const clamp = (v) => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
  const E = { out: (k) => 1 - (1 - k) ** 4, in: (k) => k ** 3, io: (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), back: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2 };
  const seg = (t, a, d, e = 'out') => E[e](clamp((t - a) / d));
  const tf = (id, x = 0, y = 0, r = 0, sx = 1, sy = sx) => $(id).setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${r.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`);
  const css = (id, o, x = 0, y = 0, s = 1, r = 0) => { const st = $(id).style; st.opacity = o.toFixed(3); st.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)}) rotate(${r.toFixed(2)}deg)`; };
  const op = (id, o) => $(id).setAttribute('opacity', clamp(o).toFixed(3));
  const words = (id, text, hot = '') => put(id, text.split(' ').map((w) => `<span${hot.split(' ').includes(w) ? ' class="hot"' : ''}>${w}${' '}</span>`).join(''));
  // Words land one after another, then hold still, then leave together.
  const say = (id, t, a, b, gap = 0.08) => [...$(id).children].forEach((w, i) => { const k = seg(t, a + i * gap, 0.34), z = 1 - seg(t, b, 0.2, 'in'); w.style.opacity = (k * z).toFixed(3); w.style.transform = `translateY(${((1 - k) * 46).toFixed(1)}px) rotate(${((1 - k) * 5).toFixed(2)}deg)`; });
  const loud = (n, t) => { const [at] = CUES[n], f = (t - at) * 30, w = WAVES[n]; if (f < 0 || f >= w.length) return 0; const i = Math.floor(f); return mix(w[i], w[Math.min(w.length - 1, i + 1)], f - i); };
  const CUES = [[13.2], [16.9], [20.1], [25.5], [26.7], [28.1], [29.2]];
  const bars = (wave, x, w, y, h, step, fill) => { const n = Math.floor(w / step); return Array.from({ length: n }, (_, i) => { const v = Math.max(0.05, wave[Math.floor(i / n * wave.length)]) * h; return `<rect x="${(x + i * step).toFixed(1)}" y="${(y - v / 2).toFixed(1)}" width="${(step * 0.58).toFixed(1)}" height="${v.toFixed(1)}" rx="2" fill="${fill}"/>`; }).join(''); };
  const DYE = ['#86c77f', '#e6a940', '#5fbccb'];

  words('p1', 'Your story has a whole cast.'); words('p2', 'One voice reads them all.'); words('p3', 'So paste it here.');
  words('c1', 'It finds and voices every character.'); words('e1', 'One story, eleven languages'); words('f1', 'Drop the tracks into your video'); words('g1', 'Audio Creator Studio'); words('g2', 'Paste a story. Hear the whole cast.');
  const flat = Array.from({ length: 90 }, (_, i) => 0.42 + 0.16 * Math.sin(i * 0.9));
  put('lines', [['రాము', 'ష్ష్! విను... చింతచెట్టు మీద ఘల్లు ఘల్లుమంటోంది.'], ['అమ్మమ్మ', 'దెయ్యమూ లేదు, భూతమూ లేదు.'], ['వాసంతి', 'గజ్జె నా ఒళ్ళో పడింది! అమ్మమ్మా, చెట్టు నిజంగానే నవ్వింది!']].map(([n, l], i) => `<div class="ln" id="l${i}" style="top:${i * 112}px"><b id="b${i}">${n}</b>${l}<svg width="830" height="16" id="fw${i}" viewBox="0 0 830 16">${bars(flat, 0, 830, 8, 22, 12, '#7c7f88')}</svg></div>`).join(''));
  put('gV', ART.vasanthi('V')); put('gR', ART.ramu('R')); put('gA', ART.ammamma('A')); put('treeG', ART.tree('T')); put('ankG', ART.anklet('K')); put('toran', ART.toran()); put('toran2', ART.toran());
  put('eV', ART.vasanthi('Ve')); put('eR', ART.ramu('Re')); put('eA', ART.ammamma('Ae')); put('big', ART.vasanthi('B'));
  put('mandala', ART.kolam(300, 16) + ART.kolam(400, 24) + ART.kolam(500, 32)); put('mandala2', ART.kolam(300, 16) + ART.kolam(400, 24) + ART.kolam(500, 32) + ART.kolam(600, 40)); put('rays', ART.kolam(330, 18) + ART.kolam(440, 26) + ART.kolam(560, 34) + ART.kolam(690, 42));
  put('burst', Array.from({ length: 14 }, (_, i) => `<path d="M0,-70 V-112" transform="rotate(${i * 360 / 14})" stroke="#ffe2a0" stroke-width="8" stroke-linecap="round"/>`).join(''));
  // The film's own voice track, drawn like the studio's timeline.
  const X = (s) => 160 + (s - 13) * (1600 / 11.6);
  put('strip', `<rect x="150" y="900" width="1620" height="56" rx="6" fill="#1c1518"/>` + [0, 1, 2].map((n) => { const d = WAVES[n].length / 30, x = X(CUES[n][0]); return `<rect x="${x}" y="902" width="${d * 1600 / 11.6}" height="52" rx="5" fill="${DYE[n]}" opacity=".2"/>${bars(WAVES[n], x + 3, d * 1600 / 11.6 - 6, 928, 46, 6, DYE[n])}`; }).join('') + `<rect id="phead" x="0" y="894" width="5" height="68" fill="#f7efdc"/>`);
  const RING = ['తెలుగు', 'हिन्दी', 'தமிழ்', 'ಕನ್ನಡ', 'മലയാളം', 'मराठी', 'বাংলা', 'ગુજરાતી', 'ਪੰਜਾਬੀ', 'ଓଡ଼ିଆ', 'English'];
  put('ringL', RING.map((w, i) => `<div class="ring" id="rg${i}">${w}</div>`).join(''));
  const RY = [340, 500, 660, 820], all = WAVES[0].concat(Array(14).fill(0.02), WAVES[1], Array(18).fill(0.02), WAVES[2]);
  const fx = all.map((_, i) => (i > 18 && i < 95 ? 0.5 * Math.sin((i - 18) / 77 * Math.PI) * (0.7 + 0.3 * Math.sin(i * 1.7)) : i > 205 && i < 250 ? 0.9 * Math.exp(-(i - 205) / 14) : 0));
  const music = all.map((_, i) => Math.min(0.95, MUSIC[Math.floor(i / all.length * 100)] * 1.5 + 0.1));
  const full = all.map((v, i) => Math.min(1, v * 0.8 + music[i] * 0.3 + fx[i] * 0.3));
  const parts = [0, WAVES[0].length + 14, WAVES[0].length + WAVES[1].length + 32].map((s, n) => [s, WAVES[n]]), W = 1110, U = W / all.length;
  put('rows', RY.map((y, i) => `<g id="row${i}"><rect x="500" y="-58" width="${W}" height="116" rx="8" fill="#16181f" stroke="#26282f" stroke-width="2"/>${i === 0 ? bars(full, 504, W - 8, 0, 100, 8, '#f0b654') : i === 1 ? parts.map(([s, w], n) => `<rect x="${500 + s * U}" y="-54" width="${w.length * U}" height="108" rx="6" fill="${DYE[n]}" opacity=".18"/>${bars(w, 502 + s * U, w.length * U - 4, 0, 96, 8, DYE[n])}`).join('') : bars(i === 2 ? music : fx, 504, W - 8, 0, 90, 8, i === 2 ? '#c9913a' : '#e5746f')}</g>`).join(''));

  // Poses: every joint of a puppet at one moment.
  const pose = (id, p) => {
    const set = (n, r) => $(`${id}-${n}`) && tf(`${id}-${n}`, 0, 0, r || 0);
    set('armf', p.af); set('armf-fore', p.ff); set('armb', p.ab); set('armb-fore', p.fb); set('head', p.head);
    if ($(`${id}-jaw`)) $(`${id}-jaw`).setAttribute('transform', `rotate(${(Math.min(1, (p.jaw || 0) * 1.25) * 21).toFixed(2)} 4 -30)`);
    if ($(`${id}-plait`)) $(`${id}-plait`).setAttribute('transform', `translate(-52 -86) rotate(${(p.plait || 0).toFixed(2)})`);
    set('leg1', p.l1); set('leg2', p.l2); op(`${id}-lid`, p.blink || 0); $(`${id}-brow`).setAttribute('transform', `translate(0 ${(-(p.brow || 0) * 12).toFixed(1)})`); $(`${id}-pupil`).setAttribute('transform', `translate(${((p.look || 0) * 7).toFixed(1)} ${((p.up || 0) * -6).toFixed(1)})`);
  };
  const sway = (t, f, a, o) => a * Math.sin(t * f + o), blink = (t, o) => (((t + o) % 2.9) < 0.12 ? 1 : 0);

  const render = (t) => {
    // Page
    if (t < 7.6) {
      say('p1', t, 0.15, 2.15); say('p2', t, 2.45, 4.3); say('p3', t, 4.6, 6.75);
      const grey = seg(t, 2.4, 0.4, 'io') * (1 - seg(t, 4.5, 0.4, 'io')), toCard = seg(t, 4.5, 0.6, 'io');
      css('card', 1, mix(215, 0, toCard), mix(20, 0, toCard), mix(1.66, 1, toCard)); css('chrome', toCard);
      [0, 1, 2].forEach((i) => { const k = seg(t, -0.25 + i * 0.22, 0.4); const e = $(`l${i}`).style; e.opacity = (mix(0.35, 1, k) * mix(1, 0.55, grey)).toFixed(3); e.transform = `translateX(${((1 - k) * 60).toFixed(1)}px)`;
        $(`b${i}`).style.color = grey > 0.5 ? '#a3a39f' : DYE[i]; $(`fw${i}`).style.opacity = grey.toFixed(3); $(`fw${i}`).style.clipPath = `inset(0 ${(100 - 100 * clamp((t - 2.5 - i * 0.55) / 0.75)).toFixed(1)}% 0 0)`; });
      const press = seg(t, 6.62, 0.1, 'io') * (1 - seg(t, 6.74, 0.1, 'io')), grow = seg(t, 6.84, 0.5, 'in');
      const g = $('go').style; g.opacity = toCard.toFixed(3); g.color = `rgba(26,19,6,${(1 - clamp(grow * 6)).toFixed(3)})`; g.transform = `scale(${(1 - press * 0.07 + grow * 12).toFixed(3)},${(1 - press * 0.07 + grow * 34).toFixed(3)})`;
      const c = seg(t, 5.35, 1.1, 'io'); css('cursor', clamp((t - 5.3) * 8) * (1 - clamp(grow * 5)), mix(2000, 985, c), mix(1000, 832, c) - 130 * Math.sin(c * Math.PI), 1 - press * 0.12);
    }
    // Stage
    if (t > 6.7 && t < 25.4) {
      const night = seg(t, 12.75, 0.7, 'io') * (1 - seg(t, 22.35, 0.6, 'io')), show = seg(t, 12.75, 0.8, 'io'), joy = seg(t, 22.4, 0.4), leave = seg(t, 24.75, 0.4, 'in');
      $('stageIn').style.opacity = clamp((t - 7.22) / 0.16).toFixed(3); $('stageIn').style.transformOrigin = '53% 40%'; $('stageIn').style.transform = `scale(${mix(1, 1.9, leave).toFixed(4)})`; $('stageIn').style.filter = leave > 0.02 ? 'none' : 'none';
      op('nightR', night); op('moon', night); op('mandala', 0.5 * (1 - show) + 0.25 * joy); tf('mandala', 960, 500, t * 5, mix(0.75, 1, seg(t, 7.3, 1.4)));
      tf('toran', 0, 0, 0, 1, mix(0, 0.86, seg(t, 7.35, 0.7, 'back'))); document.querySelectorAll('#toran .leaf').forEach((l, i) => l.setAttribute('transform', `rotate(${sway(t, 2.1, 5, i * 0.7).toFixed(2)})`));
      say('c1', t, 7.7, 12.55);
      const talk = [loud(0, t), loud(1, t), loud(2, t)], who = t < 13.1 ? -1 : t < 16.7 ? 0 : t < 19.9 ? 1 : 2, rise = (a) => mix(950, 0, seg(t, a, 0.8));
      const tag = (i, a) => css(`tg${i}`, seg(t, a + 0.3, 0.3) * (1 - seg(t, 12.6, 0.2, 'in')), 0, mix(60, 0, seg(t, a + 0.3, 0.4, 'back')));
      tag(0, 8.1); tag(1, 9.1); tag(2, 10.1);
      const hop = (n) => (who === n ? 18 * Math.abs(Math.sin((t - CUES[n][0]) * 7)) * talk[n] : 0), wave = (a) => { const k = seg(t, a + 0.5, 0.4) * (1 - seg(t, a + 1.7, 0.4)); return k; };
      const laugh = joy * Math.abs(Math.sin(t * 13));
      // Ramu: listens, points at the tree, and his knees shake.
      const point = seg(t, 13.9, 0.35, 'back') * (1 - seg(t, 16.6, 0.4)), scared = seg(t, 13.1, 0.3) * (1 - seg(t, 19.2, 0.5)), hr = wave(9.1), bonk = 0;
      tf('gR', mix(960, 330, show), 683 + rise(9.1) - hop(0) + 40 * bonk, sway(t, 1.7, 1.6, 1) + laugh * 3, 0.82, 0.82 * (1 - 0.12 * bonk));
      pose('R', { af: mix(-18, -112, point) - 55 * hr - 95 * joy, ff: mix(-24, 4, point) - 62 * hr + sway(t, 9, 14, 0) * hr - 22 * laugh, ab: mix(16, -62, seg(t, 13.2, 0.3) * (1 - point)) + 20, fb: mix(-20, -78, seg(t, 13.2, 0.3) * (1 - point)), head: sway(t, 1.9, 2, 0) - 7 * point - 9 * joy + 4 * talk[0], jaw: Math.max(talk[0], laugh, hr * 0.4), l1: sway(t, 38, 6, 0) * scared + 3, l2: sway(t, 38, 6, 2) * scared - 3, blink: blink(t, 0.4), brow: scared + joy, up: point });
      // Ammamma: turns to Ramu and calms him.
      const calm = seg(t, 16.9, 0.45) * (1 - seg(t, 19.7, 0.5)), ha = wave(10.1), turn = mix(1, -1, seg(t, 12.9, 0.5, 'io')) * mix(1, -1, seg(t, 19.8, 0.4, 'io'));
      tf('gA', mix(1440, 690, show), 648 + rise(10.1) - hop(1), sway(t, 1.3, 1.2, 2) + laugh * 2, 0.9 * (Math.abs(turn) < 0.08 ? 0.08 : turn), 0.9);
      pose('A', { af: -22 - 62 * calm - 52 * ha - 40 * joy, ff: -30 - 44 * calm + sway(t, 5, 16, 0) * calm - 58 * ha + sway(t, 7, 12, 0) * ha, ab: 12 - 20 * joy, fb: -34 - 30 * joy, head: sway(t, 1.5, 2, 1) + sway(t, 7, 5, 0) * calm - 5 * joy, jaw: Math.max(talk[1], laugh * 0.8, ha * 0.3), blink: Math.max(blink(t, 1.7), joy * 0), brow: calm * 0.5 + joy });
      // Vasanthi: catches the anklet and lifts it up.
      const reach = seg(t, 19.75, 0.35, 'back'), lift = seg(t, 21.7, 0.5, 'back'), hv = wave(8.1);
      const vx = mix(480, 1050, show), vy = 627 + rise(8.1) - hop(2) - 26 * laugh;
      tf('gV', vx, vy, sway(t, 1.5, 1.4, 0) + laugh * 2, 0.92);
      pose('V', { af: -20 - 55 * hv - 48 * reach - 62 * lift, ff: -26 - 60 * hv + sway(t, 8, 14, 0) * hv - 34 * reach + 40 * lift, ab: 14 - 78 * reach - 44 * lift, fb: -20 - 20 * reach + 20 * lift, head: sway(t, 1.7, 2, 2) - 8 * reach + 4 * lift, jaw: Math.max(talk[2], laugh * 0.6, hv * 0.4), plait: sway(t, 2, 5, 0) + 10 * laugh - 6, blink: blink(t, 2.3), brow: reach, up: reach * (1 - lift) });
      ['gR', 'gA', 'gV'].forEach((g, i) => { const d = [13.1, 16.7, 19.9, 22.4], on = (n) => seg(t, d[n], 0.25, 'io') * (1 - seg(t, d[n + 1], 0.25, 'io')), v = mix(mix(1, 0.58, seg(t, 13.1, 0.3) * (1 - joy)), 1, on(i)); $(g).style.filter = v > 0.995 ? 'none' : `brightness(${v.toFixed(3)})`; });
      // The tree sleeps, lets go of the anklet, then laughs.
      tf('treeG', mix(2500, 1470, show), 896, 0, 0.98); $('T-canopy').setAttribute('transform', `rotate(${(sway(t, 1.2, 1, 0) + sway(t, 17, 2.6, 0) * joy + sway(t, 26, 1.2, 0) * scared).toFixed(2)} 20 -380)`); op('T-sleep', 1 - joy); op('T-laugh', joy);
      const pf = (n, a, fall) => { const k = clamp((t - a) / 0.42); $(`T-pod${n}`).setAttribute('transform', `translate(0 ${(k * k * fall).toFixed(1)}) rotate(${(sway(t, 3, 6, n) + k * 200).toFixed(1)})`); };
      pf(1, 23.3, 420); pf(2, 23.0, 430); pf(3, 23.6, 490);
      const f = clamp((t - 20.2) / 0.55), held = f >= 1, fall = f * f, cx = vx + 118 + 20 * lift, cy = vy - 226 - 170 * lift;
      tf('ankG', held ? cx : mix(mix(2280, 1235, show), cx, f), held ? cy + 8 * laugh : mix(318, cy, fall), held ? 0 : sway(t, 11, 16 * (1 - f), 0), 0.92);
      const b = clamp((t - 20.75) / 0.45); op('burst', t > 20.75 ? 1 - b : 0); tf('burst', cx, cy + 34, 0, 0.6 + b * 1.1);
      op('strip', show); $('phead').setAttribute('x', X(Math.max(13, t)).toFixed(1));
      [[13.15, 16.6], [16.8, 19.8], [20.0, 24.7]].forEach(([a, z], i) => css(`s${i}`, seg(t, a, 0.18) * (1 - seg(t, z, 0.15, 'in')), 0, 0));
    }
    // One call in four languages
    if (t > 24.6 && t < 32.8) {
      const start = [25.15, 26.6, 28.0, 29.1], ring = seg(t, 30.1, 0.5, 'io'); $('callIn').style.clipPath = t > 25.4 ? 'none' : `circle(${(1700 * seg(t, 24.88, 0.42, 'io')).toFixed(0)}px at 1090px 380px)`;
      const r = [2400 * seg(t, 24.95, 0.2), 2400 * seg(t, 26.55, 0.38, 'io'), 2400 * seg(t, 27.95, 0.38, 'io'), 2400 * seg(t, 29.05, 0.38, 'io'), 2400 * seg(t, 30.05, 0.45, 'io')];
      r.forEach((v, i) => { $(`flood${i}`).style.clipPath = `circle(${i ? v.toFixed(0) : 2400}px at ${i === 4 ? '960px 540px' : '800px 640px'})`; });
      tf('rays', mix(560, 960, ring), mix(560, 540, ring), t * 9, mix(1, 0.62, ring)); op('rays', mix(0.24, 0.3, ring));
      const v = Math.max(loud(3, t), loud(4, t), loud(5, t), loud(6, t));
      tf('big', mix(mix(620, 450, seg(t, 24.9, 0.55)), -900, seg(t, 30.0, 0.4, 'in')), 1500 - v * 24, sway(t, 2, 1.2, 0) - v * 2, 2.85); pose('B', { af: -52, ff: -112 + v * 8, ab: 10, fb: -10, head: -5 - v * 6, jaw: v, plait: sway(t, 3, 5, 0), blink: blink(t, 0.9), brow: v, up: 0.5 });
      start.forEach((a, i) => { const k = seg(t, a + 0.1, 0.3, 'back'), z = 1 - seg(t, i < 3 ? start[i + 1] - 0.05 : 30.0, 0.14, 'in'); css(`w${i}`, clamp((t - a - 0.1) / 0.08) * z, 0, 0, mix(0.45, 1, k) + 0.07 * loud(3 + i, t), (1 - k) * -7); css(`n${i}`, seg(t, a + 0.25, 0.2) * z); });
      const go = seg(t, 32.2, 0.35, 'in');
      RING.forEach((_, i) => { const k = seg(t, 30.35 + i * 0.05, 0.5, 'back'), a = -Math.PI / 2 + i / 11 * TAU + (t - 30) * 0.07; css(`rg${i}`, clamp((t - 30.35 - i * 0.05) / 0.12) * (1 - go), 780 + Math.cos(a) * 690 * k * (1 + go), 495 + Math.sin(a) * 405 * k * (1 + go), mix(0.4, 1, k)); });
      say('e1', t, 30.7, 32.15);
    }
    // Tracks
    if (t > 32.1 && t < 36.5) {
      const out = seg(t, 35.95, 0.35, 'in'); css('filesIn', clamp((t - 32.25) / 0.2)); say('f1', t, 32.5, 35.85, 0.07);
      RY.forEach((y, i) => { const k = seg(t, 33.05 + i * 0.12, 0.5, 'back'), a = i ? k : seg(t, 32.35, 0.4); tf(`row${i}`, 0, i ? mix(RY[0], y, k) : mix(580, y, seg(t, 32.95, 0.45, 'io')), 0, 1, i ? clamp(k) : a); op(`row${i}`, i ? clamp(k * 3) : 1); css(`r${i}`, seg(t, 33.2 + i * 0.2, 0.3), mix(-50, 0, seg(t, 33.2 + i * 0.2, 0.35)), 0); $(`r${i}`).style.top = `${y - 24}px`; css(`m${i}`, clamp((t - 33.2 - i * 0.25) / 0.08), 0, 0, mix(0.3, 1, seg(t, 33.2 + i * 0.25, 0.3, 'back'))); $(`m${i}`).style.top = `${y - 28}px`; });
      $('ph').setAttribute('x', mix(500, 1610, clamp((t - 33.4) / 2.6)).toFixed(1)); op('ph', seg(t, 33.4, 0.2)); css('zip', seg(t, 34.2, 0.3), 0, mix(26, 0, seg(t, 34.2, 0.35)));
    }
    // Curtain call
    if (t > 35.8) {
      const o = seg(t, 35.95, 0.55, 'io'); $('endIn').style.clipPath = `circle(${(o * 1200).toFixed(0)}px at 960px 500px)`; tf('mandala2', 960, 480, t * 5, 1); tf('toran2', 0, 0, 0, 1, 0.86); document.querySelectorAll('#toran2 .leaf').forEach((l, i) => l.setAttribute('transform', `rotate(${sway(t, 2.1, 5, i * 0.7).toFixed(2)})`));
      const up = (a) => mix(900, 0, seg(t, a, 0.7, 'back')), bow = (a) => Math.sin(clamp((t - a) / 1.1) * Math.PI), wv = (a) => seg(t, a, 0.3) * 1;
      const p = (id, g, x, y, s, a, dir) => { const b = bow(a + 0.9), w = wv(a + 2.1); tf(g, x, y + up(a), (13 * b) * dir + sway(t, 1.6, 1.2, a), s * dir, s); pose(id, { af: -20 - 60 * b - 52 * w, ff: -30 - 20 * b - 54 * w + sway(t, 9, 16, a) * w, ab: 14 - 50 * b, fb: -20, head: 14 * b + sway(t, 1.8, 2, a), jaw: 0.45 * w, plait: -10 * b + sway(t, 2, 4, 0), l1: 3, l2: -3, blink: Math.max(b > 0.6 ? 1 : 0, blink(t, a)), brow: w }); };
      p('Ve', 'eV', 210, 690, 0.88, 36.2, 1); p('Re', 'eR', 1500, 748, 0.76, 36.5, -1); p('Ae', 'eA', 1730, 712, 0.88, 36.35, -1);
      say('g1', t, 36.7, 99, 0.13); say('g2', t, 37.4, 99, 0.06); css('pill', clamp((t - 38.1) / 0.1), 0, 0, mix(0.6, 1, seg(t, 38.1, 0.4, 'back'))); css('fine', seg(t, 38.6, 0.3));
    }
  };
  const clock = { v: 0, get t() { return this.v; }, set t(v) { this.v = v; render(v); } };
  render(0);
  const tl = gsap.timeline({ paused: true }); tl.fromTo(clock, { t: 0 }, { t: 41, duration: 41, ease: 'none' }, 0);
  window.__timelines = window.__timelines || {}; window.__timelines.main = tl; window.__render = render;
})();
