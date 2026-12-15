/* Procedural studio-style thumbnails for the browser preview library.
   Each render is an 800×600 SVG scene: seamless backdrop, soft contact
   shadows and shaded primitives, returned as a data URI. */

type Stop = [offset: number, color: string, opacity?: number];
type Shades = [light: string, mid: string, dark: string];

interface Kit {
  grad: (kind: 'linear' | 'radial', stops: Stop[], attrs?: string) => string;
  add: (svg: string) => void;
  shadow: (cx: number, cy: number, rx: number, ry: number, opacity?: number) => void;
  sphere: (cx: number, cy: number, r: number, c: Shades, shadow?: boolean) => void;
  box: (x: number, y: number, w: number, h: number, d: number, c: Shades) => void;
  cyl: (cx: number, y: number, rx: number, h: number, c: Shades) => void;
  glow: (cx: number, cy: number, rx: number, ry: number, color: string, opacity?: number) => void;
}

function render(bg: [string, string], draw: (k: Kit) => void, floor = 430): string {
  const defs: string[] = [
    '<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter>',
    '<filter id="bloom" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>',
  ];
  const body: string[] = [];
  let n = 0;
  const grad: Kit['grad'] = (kind, stops, attrs = 'x1="0" y1="0" x2="0" y2="1"') => {
    const id = `g${n++}`;
    const s = stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
    defs.push(`<${kind}Gradient id="${id}" ${attrs}>${s}</${kind}Gradient>`);
    return `url(#${id})`;
  };
  const add = (svg: string) => body.push(svg);
  const shadow: Kit['shadow'] = (cx, cy, rx, ry, o = 0.38) =>
    add(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity="${o}" filter="url(#soft)"/>`);
  const sphere: Kit['sphere'] = (cx, cy, r, [l, m, d], withShadow = true) => {
    if (withShadow) shadow(cx + r * 0.08, cy + r * 0.94, r * 0.85, r * 0.2);
    add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${grad('radial', [[0, l], [0.55, m], [1, d]], 'cx="0.38" cy="0.32" r="0.78"')}"/>`);
  };
  const box: Kit['box'] = (x, y, w, h, d, [l, m, dk]) => {
    const dy = d * 0.55;
    shadow(x + w / 2 + d * 0.4, y + h + 4, w * 0.62 + d * 0.3, 14, 0.32);
    add(`<polygon points="${x},${y} ${x + d},${y - dy} ${x + w + d},${y - dy} ${x + w},${y}" fill="${l}"/>`);
    add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${grad('linear', [[0, m], [1, dk, 0.95]], 'x1="0" y1="0" x2="0.4" y2="1"')}"/>`);
    add(`<polygon points="${x + w},${y} ${x + w + d},${y - dy} ${x + w + d},${y + h - dy} ${x + w},${y + h}" fill="${dk}"/>`);
  };
  const cyl: Kit['cyl'] = (cx, y, rx, h, [l, m, d]) => {
    const ry = rx * 0.3;
    shadow(cx + rx * 0.2, y + h + 2, rx * 1.05, ry * 0.9);
    const side = grad('linear', [[0, d], [0.28, m], [0.42, l], [0.7, m], [1, d]], 'x1="0" y1="0" x2="1" y2="0"');
    add(`<path d="M${cx - rx},${y} V${y + h} A${rx},${ry} 0 0 0 ${cx + rx},${y + h} V${y} Z" fill="${side}"/>`);
    add(`<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${grad('linear', [[0, l], [1, m]])}"/>`);
  };
  const glow: Kit['glow'] = (cx, cy, rx, ry, color, o = 0.8) =>
    add(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${grad('radial', [[0, color, o], [1, color, 0]], 'cx="0.5" cy="0.5" r="0.5"')}"/>`);

  add(`<rect width="800" height="600" fill="${grad('linear', [[0, bg[0]], [1, bg[1]]])}"/>`);
  add(`<rect y="${floor - 80}" width="800" height="${680 - floor}" fill="${grad('linear', [[0, bg[1], 0], [0.35, bg[1], 1], [1, bg[1], 1]])}"/>`);
  draw({ grad, add, shadow, sphere, box, cyl, glow });
  add(`<rect width="800" height="600" fill="${grad('radial', [[0.55, '#000', 0], [1, '#000', 0.32]], 'cx="0.5" cy="0.45" r="0.75"')}"/>`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600"><defs>${defs.join('')}</defs>${body.join('')}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const CLAY: Shades = ['#f2efe9', '#d8d3ca', '#a9a296'];

export const RENDERS = {
  plinths: render(['#dcd9d3', '#c8c4bc'], (k) => {
    k.box(170, 250, 150, 200, 70, ['#ebe8e2', '#d2cdc4', '#aea89d']);
    k.box(360, 330, 200, 120, 80, ['#e6e2db', '#cbc6bc', '#a59f93']);
    k.box(520, 380, 110, 70, 50, ['#efece6', '#d7d2c9', '#b2aca1']);
    k.sphere(445, 280, 42, ['#fbfaf7', '#d9d3c9', '#9d968a']);
  }),
  vases: render(['#efe6da', '#e0d2c0'], (k) => {
    k.cyl(290, 210, 52, 230, ['#e59a73', '#c3683f', '#7d3b20']);
    k.cyl(420, 290, 74, 150, ['#f5efe4', '#d9cfbf', '#9f9280']);
    k.cyl(540, 180, 38, 260, ['#b9c9b4', '#8aa083', '#4f6249']);
  }),
  spheres: render(['#2c3038', '#1c1f25'], (k) => {
    k.sphere(250, 330, 110, ['#ff9b85', '#e0604a', '#6e2418']);
    k.sphere(470, 370, 75, ['#f3e2c4', '#cdb08a', '#6b5638']);
    k.sphere(600, 300, 55, ['#9fb3c8', '#62778e', '#222c38']);
    k.sphere(390, 425, 32, ['#a8f0d4', '#5fc4a0', '#1e5a45']);
  }),
  arch: render(['#f2dbd1', '#e5c3b4'], (k) => {
    k.shadow(420, 455, 230, 22, 0.3);
    k.add(`<path d="M270 460 V240 A140 140 0 0 1 550 240 V460 Z" fill="${k.grad('linear', [[0, '#f6e1d7'], [1, '#dcae9b']], 'x1="0" y1="0" x2="1" y2="1"')}"/>`);
    k.add('<path d="M550 240 A140 140 0 0 0 520 152 L548 140 A160 160 0 0 1 580 240 V448 L550 460 Z" fill="#c9907b"/>');
    k.add(`<path d="M335 460 V270 A75 75 0 0 1 485 270 V460 Z" fill="${k.grad('linear', [[0, '#b97c66'], [1, '#d9a792']])}"/>`);
    k.sphere(410, 418, 40, ['#fff6ef', '#e9c4b2', '#a8705c']);
  }),
  pedestal: render(['#cbd5d5', '#b2bebf'], (k) => {
    k.cyl(400, 330, 125, 120, ['#fbfcfc', '#dfe5e5', '#a7b2b3']);
    k.shadow(408, 330, 70, 14, 0.35);
    k.sphere(400, 262, 66, ['#ffffff', '#8d969e', '#1f2429'], false);
    k.add('<ellipse cx="378" cy="236" rx="16" ry="10" fill="#fff" opacity="0.75"/>');
  }),
  threePoint: render(['#17181c', '#0c0d10'], (k) => {
    k.glow(170, 170, 230, 200, '#ffb46b', 0.5);
    k.glow(650, 220, 200, 180, '#6bb7ff', 0.35);
    k.add('<rect x="110" y="90" width="90" height="140" rx="6" fill="#fff4e3" transform="rotate(-18 155 160)"/>');
    k.add('<rect x="620" y="150" width="70" height="100" rx="6" fill="#e3f1ff" opacity="0.9" transform="rotate(16 655 200)"/>');
    k.sphere(410, 330, 105, ['#fff1dc', '#8a7a6c', '#101114']);
    k.add('<path d="M500 280 A105 105 0 0 1 470 415" stroke="#9fd0ff" stroke-width="5" fill="none" opacity="0.7" filter="url(#bloom)"/>');
  }),
  neon: render(['#14101f', '#0a0910'], (k) => {
    const tubes: [string, string][] = [
      ['M170 420 L170 190 Q170 150 210 150 L330 150', '#ff4fd8'],
      ['M300 430 C380 250 470 250 540 430', '#4fd1ff'],
      ['M480 160 L640 160 L560 300 L650 300', '#ffd24f'],
    ];
    for (const [d, c] of tubes) {
      k.add(`<path d="${d}" stroke="${c}" stroke-width="26" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.55" filter="url(#bloom)"/>`);
      k.add(`<path d="${d}" stroke="${c}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
      k.add(`<path d="${d}" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>`);
    }
    k.glow(400, 470, 330, 50, '#b46bff', 0.35);
  }),
  sunset: render(['#f7c08a', '#dd6f6a'], (k) => {
    k.glow(600, 170, 220, 220, '#fff1c9', 0.9);
    k.sphere(380, 330, 120, ['#fff4e8', '#e7a58b', '#5e2f45']);
    k.cyl(380, 452, 150, 18, ['#f9d6bf', '#d98c7a', '#8c4652']);
  }, 460),
  rim: render(['#0d0d0f', '#050506'], (k) => {
    k.glow(400, 280, 220, 260, '#5a7bff', 0.28);
    k.cyl(400, 190, 72, 250, ['#3b3f46', '#16171a', '#060607']);
    k.add('<rect x="328" y="190" width="5" height="250" fill="#cfe0ff" opacity="0.85" filter="url(#bloom)"/>');
    k.add('<rect x="467" y="190" width="5" height="250" fill="#ffe3c4" opacity="0.85" filter="url(#bloom)"/>');
    k.add('<rect x="330" y="190" width="2" height="250" fill="#fff" opacity="0.8"/><rect x="468" y="190" width="2" height="250" fill="#fff" opacity="0.8"/>');
    k.cyl(400, 150, 26, 44, ['#5a5e66', '#25272b', '#0b0b0c']);
  }),
  clonerGrid: render(['#eaedf3', '#d3d9e4'], (k) => {
    const hues = [['#c9d4ff', '#6f82f0', '#2a2f7a'], ['#d6c6ff', '#8c6cf0', '#3a2378'], ['#bfe6ff', '#4fa6e8', '#173f66']] as Shades[];
    for (let row = 0; row < 5; row++) {
      const y = 150 + row * 70 + row * row * 6;
      const r = 16 + row * 6;
      const count = 7;
      const spread = 70 + row * 18;
      for (let col = 0; col < count; col++) {
        const x = 400 + (col - (count - 1) / 2) * spread;
        k.sphere(x, y, r, hues[(row + col) % 3]);
      }
    }
  }),
  waveField: render(['#11161b', '#0a0d10'], (k) => {
    for (let i = 0; i < 22; i++) {
      const h = 70 + Math.sin(i * 0.42) * 55 + Math.sin(i * 0.13 + 1) * 60 + 60;
      const x = 90 + i * 27;
      const t = i / 21;
      const top = `hsl(${185 - t * 95} 85% 70%)`;
      const front = `hsl(${185 - t * 95} 70% 48%)`;
      const side = `hsl(${185 - t * 95} 65% 30%)`;
      k.box(x, 440 - h, 18, h, 10, [top, front, side]);
    }
  }),
  sweep: render(['#f5f0ea', '#e6ded3'], (k) => {
    const d = 'M170 360 C170 160 400 140 420 300 C440 460 650 440 640 260 C630 120 420 170 360 260';
    k.shadow(410, 455, 230, 20, 0.22);
    const g = k.grad('linear', [[0, '#ff9a3d'], [0.5, '#ff4f7b'], [1, '#8f5cff']], 'x1="0" y1="0" x2="1" y2="0.4"');
    k.add(`<path d="${d}" stroke="#000" stroke-width="40" fill="none" stroke-linecap="round" opacity="0.15" transform="translate(6 14)" filter="url(#bloom)"/>`);
    k.add(`<path d="${d}" stroke="${g}" stroke-width="40" fill="none" stroke-linecap="round"/>`);
    k.add(`<path d="${d}" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.45" transform="translate(-6 -9)"/>`);
  }),
  fracture: render(['#1c1e23', '#121317'], (k) => {
    const r = rand(7);
    const cols = 9;
    const rows = 6;
    const pts = Array.from({ length: rows + 1 }, (_, y) => Array.from({ length: cols + 1 }, (_, x) => [
      160 + x * 54 + (x && x < cols ? (r() - 0.5) * 30 : 0),
      140 + y * 52 + (y && y < rows ? (r() - 0.5) * 30 : 0),
    ]));
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const lift = Math.max(0, (x + y - 7) * 6) * r();
        const poly = [pts[y][x], pts[y][x + 1], pts[y + 1][x + 1], pts[y + 1][x]].map(([px, py]) => `${px + lift * 0.6},${py - lift}`).join(' ');
        const l = 48 + r() * 18;
        k.add(`<polygon points="${poly}" fill="hsl(${32 + r() * 10} 70% ${l}%)" stroke="#121317" stroke-width="3" stroke-linejoin="round"/>`);
      }
    }
    k.glow(560, 210, 160, 120, '#ffb44f', 0.25);
  }),
  radial: render(['#ebe6f4', '#d3cce6'], (k) => {
    k.shadow(400, 450, 210, 22, 0.25);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 360;
      const g = k.grad('linear', [[0, '#e4d9ff'], [1, '#6a4fd8']]);
      k.add(`<rect x="388" y="150" width="24" height="96" rx="12" fill="${g}" transform="rotate(${a} 400 300)"/>`);
    }
    k.sphere(400, 300, 48, ['#ffffff', '#c3b6f0', '#4f3a9c'], false);
  }),
  clayHead: render(['#d6d2cb', '#c1bcb3'], (k) => {
    k.cyl(400, 400, 90, 50, CLAY);
    k.box(372, 330, 56, 70, 16, CLAY);
    k.sphere(400, 255, 95, ['#f4f1ec', '#d2ccc2', '#948d81'], false);
  }),
};
