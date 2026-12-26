/* Shadow-puppet artwork, drawn as SVG. All positions come from a seeded generator, so every render is the same. */
(() => {
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const INK = '#2a0d08', HOLE = '#ffe2a0', GOLD = '#f0b03c';
  const dots = (pts, r = 3.4, f = HOLE) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`).join('');
  const row = (x1, y1, x2, y2, n, r, f) => dots(Array.from({ length: n }, (_, i) => [x1 + (x2 - x1) * i / (n - 1), y1 + (y2 - y1) * i / (n - 1)].map((v) => +v.toFixed(1))), r, f);
  const rosette = (x, y, r, f = HOLE) => dots(Array.from({ length: 8 }, (_, i) => [x + r * Math.cos(i * Math.PI / 4), y + r * Math.sin(i * Math.PI / 4)].map((v) => +v.toFixed(1))), r * 0.22, f) + dots([[x, y]], r * 0.34, f);
  const o = (w = 5) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const rivet = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="${GOLD}" ${o(4)}/>`;

  // The face looks right. Origin is the neck joint.
  const face = (skin, id, extra = '') => `
    <path d="M4,-58 L74,-54 L72,-24 L10,-12 Z" fill="#5a1512"/>
    <g class="jaw" id="${id}-jaw"><path d="M-10,-50 L70,-48 C79,-42 75,-33 69,-30 C71,-16 58,-4 36,-4 C28,-4 26,0 26,6 L-26,6 Z" fill="${skin}"/><path d="M70,-47 C79,-42 75,-33 69,-30 C71,-16 58,-4 38,-4 C28,-4 26,0 26,6" fill="none" ${o()}/></g>
    <path d="M-28,6 C-34,-26 -64,-52 -64,-100 C-64,-152 -24,-178 18,-174 C54,-170 70,-144 70,-120 L72,-106 C82,-92 96,-80 93,-73 C90,-67 78,-68 75,-65 C79,-58 80,-52 71,-49 L34,-46 C22,-40 16,-20 14,6 Z" fill="${skin}"/>
    <path d="M-28,6 C-34,-26 -64,-52 -64,-100 C-64,-152 -24,-178 18,-174 C54,-170 70,-144 70,-120 L72,-106 C82,-92 96,-80 93,-73 C90,-67 78,-68 75,-65 C79,-58 80,-52 71,-49 Q58,-44 50,-50" fill="none" ${o()}/>
    <path d="M10,-108 Q38,-134 66,-108 Q40,-92 10,-108Z" fill="#fff4d6" ${o(4)}/><g id="${id}-pupil"><circle cx="43" cy="-109" r="9.500" fill="${INK}"/></g>
    <g id="${id}-lid" opacity="0"><path d="M10,-108 Q38,-134 66,-108 Q40,-92 10,-108Z" fill="${skin}" ${o(4)}/></g>
    <path id="${id}-brow" d="M12,-134 Q40,-152 66,-134" fill="none" ${o(7)}/>
    ${extra}`;
  // One arm: shoulder at 0,0 hanging down; elbow at 0,104.
  const arm = (id, sleeve, skin, bangle) => `<g id="${id}"><path d="M-19,-8 C-24,40 -17,80 -13,108 L13,108 C18,80 24,40 19,-8 Z" fill="${skin}" ${o()}/><path d="M-24,-14 C-30,18 -26,38 -22,52 L22,52 C27,38 30,18 24,-14 Z" fill="${sleeve}" ${o()}/>${row(-16, 42, 16, 42, 5, 3.2)}
    <g transform="translate(0 104)"><g id="${id}-fore"><path d="M-12,-6 C-14,34 -10,62 -8,86 L8,86 C12,62 14,34 12,-6 Z" fill="${skin}" ${o()}/><path d="M-9,84 C-20,98 -17,122 -4,132 C2,136 10,130 11,118 L24,104 C28,98 20,93 15,98 L9,104 L8,84 Z" fill="${skin}" ${o()}/>
    <path d="M-12,70 L12,70 L11,84 L-11,84 Z" fill="${bangle}" ${o(4)}/>${rivet(0, 0)}</g></g>${rivet(0, 0)}</g>`;
  const stick = (x, y, len = 700) => `<path d="M${x},${y} l0,${len}" stroke="#1c0a06" stroke-width="9" opacity=".75"/>`;

  const vasanthi = (id) => { const s = '#d9853b'; return `
    ${stick(0, 0, 900)}<g id="${id}-back">${arm(`${id}-armb`, '#17604f', s, GOLD).replace(`<g id="${id}-armb">`, `<g transform="translate(-14 -214)"><g id="${id}-armb">`)}</g></g>
    <path d="M-58,214 l-6,70 l44,0 l6,-70 Z M22,214 l4,70 l46,0 l-10,-70 Z" fill="${s}" ${o()}/><path d="M-66,262 h48 v14 h-48 Z" fill="${GOLD}" ${o(4)}/>${row(-60, 281, -24, 281, 5, 4, GOLD)}
    <path d="M-40,-60 C-70,40 -118,140 -128,226 Q0,262 132,226 C118,140 66,40 40,-60 Z" fill="#b3231f" ${o()}/>
    <path d="M-124,196 Q0,232 128,196 L132,226 Q0,262 -128,226 Z" fill="${GOLD}" ${o(4)}/>${row(-112, 214, -40, 229, 6, 4.2, INK)}${row(-20, 232, 40, 231, 5, 4.2, INK)}${row(60, 228, 114, 215, 5, 4.2, INK)}
    ${rosette(-52, 130, 19)}${rosette(12, 90, 17)}${rosette(62, 142, 19)}${rosette(4, 168, 17)}${rosette(-20, 30, 13)}${rosette(28, 20, 11)}
    <path d="M-44,-236 C-58,-160 -50,-100 -42,-56 L42,-56 C52,-110 54,-170 38,-236 Z" fill="#1c7a63" ${o()}/>
    <path d="M-46,-226 C-10,-190 34,-130 46,-58 L12,-56 C-2,-110 -30,-160 -52,-180 Z" fill="${GOLD}" ${o(4)}/>${row(-38, -196, 24, -72, 9, 4, '#a3201d')}
    <path d="M-46,-66 h92 v18 h-92 Z" fill="${GOLD}" ${o(4)}/>
    <g transform="translate(0 -238)"><g id="${id}-head">
      <g id="${id}-plait" transform="translate(-52 -86)">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<ellipse cx="${-16 - i * 2}" cy="${14 + i * 33}" rx="${21 - i * 1.4}" ry="21" fill="#33120d" ${o(3)}/>`).join('')}${row(-22, 6, -30, 180, 11, 5.4, '#fff1cf')}<path d="M-42,232 l28,0 l8,40 l-22,-14 l-22,14 Z" fill="#b3231f" ${o(4)}/></g>
      ${face(s, id, `<path d="M-66,-96 C-74,-168 -20,-200 26,-186 C56,-178 74,-152 71,-130 C48,-150 20,-152 4,-134 C-14,-114 -20,-80 -34,-58 C-56,-66 -64,-80 -66,-96 Z" fill="#33120d" ${o()}/><path d="M58,-150 q10,14 8,28" fill="none" stroke="${GOLD}" stroke-width="6"/><circle cx="68" cy="-126" r="6" fill="#d02a22"/>${row(-50, -140, 30, -178, 9, 5, '#fff1cf')}`)}
      <circle cx="-18" cy="-74" r="11" fill="${GOLD}" ${o(4)}/><path d="M-26,-60 h16 l-3,20 h-10 Z" fill="${GOLD}" ${o(4)}/><circle cx="84" cy="-68" r="4.500" fill="${GOLD}"/></g></g>
    <path d="M-34,-236 Q4,-204 36,-236" fill="none" stroke="${GOLD}" stroke-width="10"/>${row(-24, -222, 26, -222, 6, 4.5, '#d02a22')}
    <g transform="translate(10 -214)">${arm(`${id}-armf`, '#1c7a63', s, GOLD)}</g>`; };

  const ramu = (id) => { const s = '#c97636'; const leg = (n, x) => `<g transform="translate(${x} 34)"><g id="${id}-leg${n}"><path d="M-20,0 C-20,70 -16,130 -14,184 L16,184 C20,130 22,70 22,0 Z" fill="${s}" ${o()}/><path d="M-18,182 h40 q32,4 30,24 h-70 Z" fill="${s}" ${o()}/>${rivet(0, 96)}</g></g>`; return `
    ${stick(0, 0, 900)}<g transform="translate(-16 -186)">${arm(`${id}-armb`, '#2b5f93', s, '#a3201d')}</g>${leg(1, -32)}${leg(2, 26)}
    <path d="M-60,-26 C-72,40 -70,82 -66,116 L-6,116 L2,50 L12,116 L70,116 C74,80 72,30 58,-26 Z" fill="${GOLD}" ${o()}/>${row(-56, 98, -16, 98, 5, 4, '#a3201d')}${row(20, 98, 60, 98, 5, 4, '#a3201d')}
    <path d="M-52,-210 C-64,-140 -64,-70 -62,-18 L60,-18 C64,-80 62,-150 46,-210 Z" fill="#2f6ea8" ${o()}/>
    ${rosette(-24, -150, 14)}${rosette(24, -118, 14)}${rosette(-24, -78, 14)}${row(-50, -34, 50, -34, 11, 3.8)}<path d="M-60,-28 h120 v14 h-120 Z" fill="#a3201d" ${o(4)}/>
    <g transform="translate(0 -210)"><g id="${id}-head">${face(s, id, `<path d="M-66,-92 C-90,-120 -84,-150 -66,-156 C-74,-184 -42,-202 -26,-190 C-16,-214 20,-212 28,-194 C50,-208 78,-188 72,-166 C84,-154 78,-138 70,-134 C54,-150 24,-152 6,-138 C-14,-122 -22,-86 -36,-64 C-54,-66 -64,-78 -66,-92 Z" fill="#33120d" ${o()}/><path d="M-22,-196 q-6,-34 16,-40" fill="none" ${o(9)}/>`)}<path d="M-26,-88 q-20,8 -8,28 q12,6 18,-6" fill="${s}" ${o(4)}/></g></g>
    <g transform="translate(12 -186)">${arm(`${id}-armf`, '#2f6ea8', s, '#a3201d')}</g>`; };

  const ammamma = (id) => { const s = '#b9692f'; return `
    ${stick(0, 0, 900)}<g transform="translate(-14 -190)">${arm(`${id}-armb`, '#7a3d8a', s, '#2f8a5f')}</g>
    <path d="M-52,-40 C-92,60 -124,160 -126,256 L118,256 C116,150 88,40 50,-40 Z" fill="#7b2350" ${o()}/>
    <path d="M-126,228 h244 v28 h-244 Z" fill="${GOLD}" ${o(4)}/>${row(-112, 242, 104, 242, 15, 4.4, INK)}
    <path d="M-6,-36 L-26,228 L30,228 L22,-36 Z" fill="#9b2f63" ${o(4)}/>${[10, 60, 110, 160, 206].map((y) => row(-12 - y * 0.03, y, 18 + y * 0.03, y, 4, 3.6)).join('')}
    ${rosette(-70, 130, 18)}${rosette(72, 130, 18)}${rosette(-84, 192, 15)}${rosette(84, 192, 15)}${rosette(-50, 64, 14)}${rosette(52, 60, 14)}
    <path d="M-56,-214 C-76,-140 -66,-80 -56,-30 L54,-30 C60,-90 62,-160 42,-214 Z" fill="#7a3d8a" ${o()}/>
    <path d="M-60,-206 C-20,-170 40,-110 56,-32 L-2,-30 C-20,-90 -50,-130 -66,-150 Z" fill="#9b2f63" ${o(4)}/><path d="M-60,-206 C-16,-172 44,-112 58,-32" fill="none" stroke="${GOLD}" stroke-width="12"/>${row(-40, -140, 10, -50, 6, 4)}
    <g transform="translate(6 -212)"><g id="${id}-head"><circle cx="-66" cy="-118" r="37" fill="#e9e0cf" ${o()}/>${dots(Array.from({ length: 9 }, (_, i) => [-66 + 37 * Math.cos(i * 0.7), -118 + 37 * Math.sin(i * 0.7)]), 6, '#fff7e0')}
      ${face(s, id, `<path d="M-66,-96 C-72,-168 -20,-200 26,-186 C56,-178 72,-152 70,-132 C46,-150 18,-150 2,-132 C-16,-112 -22,-80 -36,-58 C-56,-66 -64,-80 -66,-96 Z" fill="#e9e0cf" ${o()}/><path d="M-50,-120 Q-20,-170 40,-172 M-54,-100 Q-34,-140 0,-156" fill="none" stroke="#a79a86" stroke-width="4"/><circle cx="40" cy="-110" r="31" fill="none" stroke="${GOLD}" stroke-width="7"/><path d="M10,-112 L-34,-100" stroke="${GOLD}" stroke-width="6"/><circle cx="70" cy="-142" r="8" fill="#d02a22"/><path d="M50,-76 q-8,10 -2,20 M80,-124 q4,4 3,9" fill="none" ${o(3)}/>`)}<circle cx="-20" cy="-68" r="12" fill="${GOLD}" ${o(4)}/></g></g>
    <g transform="translate(14 -190)">${arm(`${id}-armf`, '#7a3d8a', s, '#2f8a5f')}</g>`; };

  // A tamarind tree with a sleeping face. Origin is the foot of the trunk.
  const tree = (id) => {
    const leaves = []; const greens = ['#1f5c3a', '#2a7446', '#174a35', '#3a8a4a'];
    const clumps = [[-250, -560, 150], [-90, -650, 175], [110, -660, 180], [270, -565, 155], [20, -520, 170], [-170, -470, 120], [205, -470, 125]];
    for (const [cx, cy, r] of clumps) for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r; leaves.push([cx + d * Math.cos(a), cy + d * Math.sin(a) * 0.72, rnd() * 360, greens[Math.floor(rnd() * 4)], 0.75 + rnd() * 0.5]); }
    const frond = `<g id="${id}-frond"><path d="M0,-46 L0,46" stroke="${INK}" stroke-width="4"/>${[-36, -20, -4, 12, 28].map((y) => `<ellipse cx="-16" cy="${y}" rx="17" ry="6.500" transform="rotate(18 -16 ${y})"/><ellipse cx="16" cy="${y}" rx="17" ry="6.500" transform="rotate(-18 16 ${y})"/>`).join('')}</g>`;
    const pod = (n, x, y) => `<g transform="translate(${x} ${y})"><g id="${id}-pod${n}"><path d="M0,0 q-22,26 -8,56 q6,30 -10,52 q26,-2 32,-34 q4,-20 -2,-36 q-2,-22 -4,-38 Z" fill="#8a4a22" ${o(4)}/>${dots([[2, 30], [6, 56], [0, 84]], 4)}</g></g>`;
    return `<defs>${frond}</defs><path d="M-70,0 C-40,-120 -66,-230 -130,-400 L-84,-420 C-50,-350 -20,-320 -4,-330 C10,-400 6,-440 0,-500 L44,-500 C44,-430 48,-380 62,-330 C90,-340 130,-380 160,-440 L200,-418 C130,-300 84,-200 96,0 Q130,14 160,20 L-140,20 Q-96,14 -70,0 Z" fill="#5a2a18" ${o(6)}/>
      ${row(-40, -20, -36, -120, 5, 4)}${row(66, -20, 58, -120, 5, 4)}${row(-70, -300, -104, -392, 5, 3.6)}
      <g id="${id}-canopy">${leaves.map(([x, y, r, c, s]) => `<use href="#${id}-frond" transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${r.toFixed(0)}) scale(${(s * 1.35).toFixed(2)})" fill="${c}"/>`).join('')}${pod(1, -190, -430)}${pod(2, 150, -440)}${pod(3, 262, -500)}</g>
      <g id="${id}-sleep"><path d="M-34,-226 q16,14 32,0 M26,-226 q16,14 32,0 M2,-166 q12,6 24,0" fill="none" stroke="${HOLE}" stroke-width="7" stroke-linecap="round"/></g>
      <g id="${id}-laugh" opacity="0"><path d="M-36,-216 q18,-30 36,0 M24,-216 q18,-30 36,0" fill="none" stroke="${HOLE}" stroke-width="8" stroke-linecap="round"/><path d="M-26,-184 Q12,-170 52,-184 Q44,-124 12,-122 Q-20,-126 -26,-184 Z" fill="${HOLE}" ${o(4)}/></g>`;
  };
  const anklet = (id) => `<g id="${id}"><ellipse cx="0" cy="34" rx="44" ry="33" fill="none" stroke="#ffcf5c" stroke-width="9"/><ellipse cx="0" cy="34" rx="44" ry="33" fill="none" stroke="#8a5410" stroke-width="2"/>${Array.from({ length: 9 }, (_, i) => { const a = 0.35 + i * 0.305; return `<circle cx="${(44 * Math.cos(a)).toFixed(1)}" cy="${(41 + 34 * Math.sin(a)).toFixed(1)}" r="8" fill="#ffcf5c" stroke="#8a5410" stroke-width="2.500"/>`; }).join('')}</g>`;
  // Mango-leaf garland along the top of the stage.
  const toran = () => Array.from({ length: 25 }, (_, i) => `<g transform="translate(${i * 80} 0)"><g class="leaf"><path d="M0,0 C-22,26 -18,66 0,92 C18,66 22,26 0,0Z" fill="${i % 2 ? '#2a7446' : '#1f5c3a'}" ${o(4)}/><path d="M0,10 V74" stroke="${HOLE}" stroke-width="3" stroke-dasharray="3 7"/></g><circle cx="40" cy="6" r="15" fill="${i % 2 ? '#e2a53b' : '#d9661f'}" ${o(4)}/></g>`).join('');
  const kolam = (r, n) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${i * 360 / n})"><path d="M0,${-r} q24,-30 0,-60 q-24,30 0,60 Z" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="0" cy="${-r + 16}" r="4" fill="currentColor"/></g>`).join('');
  window.ART = { vasanthi, ramu, ammamma, tree, anklet, toran, kolam };
})();
