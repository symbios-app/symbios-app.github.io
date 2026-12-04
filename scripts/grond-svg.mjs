// Tekent de grond onder de vallei op de startpagina (docs/decisions/012-de-grond-in.md):
//   public/home/sod.svg    de zode: plukken gras in de hoekige stijl en kleuren van de illustratie, die over de onderrand
//                          van de vallei groeien, met daaronder een golvend bodemoppervlak, een warme snederand en een
//                          zachte schaduw (de doorsnede)
//   public/home/roots.svg  de wortelzone: fijne haarwortels vlak onder het oppervlak (in plukjes onder het gras en los
//                          ertussen) en vijf dunne, vertakte penwortels,
//                          taps toelopend, vanaf het bodemoppervlak naar beneden
//   public/home/grain.svg  onregelmatige steentjes en korrels
// Alle tegels sluiten links en rechts op elkaar aan (repeat-x); zode en wortels zijn even breed, zodat de wortels precies
// onder hun gras liggen. Vaste toevalsreeks: elke keer hetzelfde beeld.
//
//   node scripts/grond-svg.mjs
import { writeFileSync } from 'node:fs';

function random(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (n) => Math.round(n * 10) / 10;
const path = (points, round = r1) => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}`;

/** Een wortel als een wandeling naar beneden: kleine stappen, de richting dwaalt maar trekt terug naar omlaag. */
function walk(rnd, x, y, angle, length, step, wander, pull = 0.12) {
  const points = [[x, y]];
  for (let done = 0; done < length; done += step) {
    angle += (rnd() - 0.5) * wander;
    angle += (Math.PI / 2 - angle) * pull;
    x += Math.cos(angle) * step;
    y += Math.sin(angle) * step;
    points.push([x, y]);
  }
  return points;
}

// ---------- Zode en wortels ----------
// Eén breedte voor beide tegels: de plukken gras en de wortels eronder delen hun plek.
const W = 1600;
// De zode is 260 hoog; de onderrand van de vallei ligt op SEAM. Alles erboven groeit over de illustratie.
const SH = 260;
const SEAM = 130;
const TAU = Math.PI * 2;
{
  const rnd = random(20261204);
  const phase = [rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() * TAU];

  // Plukken gras: hun plek bepaalt ook waar de haarwortels zitten en waar de zode iets opbolt.
  // `roots`: hoeveel haarwortels eronder; sommige plukken laten er nauwelijks zien, zodat er geen kam ontstaat.
  const clumps = [];
  for (let x = rnd() * 30; x < W; x += 34 + rnd() * 52) clumps.push({ x, scale: 0.5 + rnd() ** 0.8 * 0.7, roots: rnd() ** 1.6 });
  // Afstand langs de tegel, rondom gemeten (de tegel herhaalt).
  const around = (a, b) => ((((a - b) % W) + W * 1.5) % W) - W / 2;

  // Het bodemoppervlak: lange, ongelijke golven (hele perioden over de tegel, dus naadloos), kleine kluiten, en onder elke
  // graspluk bolt de zode iets op. De zodelaag is daardoor hier dun en daar een dikke kluit (4 tot ±50 px).
  const edge = (x) => {
    let y = SEAM + 28
      + 10 * Math.sin((TAU * x) / W + phase[0]) + 6.5 * Math.sin((3 * TAU * x) / W + phase[1])
      + 2.8 * Math.sin((8 * TAU * x) / W + phase[2]) + 1.3 * Math.sin((23 * TAU * x) / W + phase[3]);
    for (const c of clumps) y -= 6 * c.scale * Math.exp(-((around(x, c.x) / 26) ** 2));
    return Math.max(SEAM + 4, y);
  };

  // ----- Zode -----
  const sod = [];
  const blades = [];
  const shift = (d, dx) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${r1(Number(x) + dx)} ${y}`);
  const wrap = (d, minX, maxX, attrs) => {
    for (const dx of [-W, 0, W]) {
      if (maxX + dx < -2 || minX + dx > W + 2) continue;
      sod.push(`<path d="${dx ? shift(d, dx) : d}" ${attrs}/>`);
    }
  };
  // Hoekige, spitse bladeren zoals in de illustratie: twee bijna rechte flanken, soms een knik, en vaak een lichtere helft.
  const DEPTH = ['#0f1e1b', '#132420', '#172925', '#1c2f29', '#22362e', '#2a3d33'];
  const LIGHT = ['#14241f', '#192b25', '#1e312a', '#243830', '#2b3f35', '#33483b'];
  for (const clump of clumps) {
    const n = 4 + Math.floor(rnd() * 7);
    const lean = (rnd() - 0.5) * 0.35;
    for (let i = 0; i < n; i++) {
      const spread = (i / Math.max(1, n - 1) - 0.5) * (1.1 + rnd() * 0.5);
      const a = lean + spread + (rnd() - 0.5) * 0.25;
      const h = (34 + 96 * rnd() ** 1.25) * clump.scale * (1 - Math.abs(spread) * 0.35);
      const bx = clump.x + (rnd() - 0.5) * 18;
      const by = SEAM + 6 + rnd() * 24;
      const w = 7 + rnd() * 10;
      blades.push({ bx, by, a, h, w, bend: (rnd() - 0.5) * 0.3, depth: rnd() ** 1.4, split: rnd() < 0.45 });
    }
  }
  // Losse sprieten tussen de plukken, zodat er geen gaten vallen.
  for (let x = 0; x < W; x += 7 + rnd() * 10) {
    blades.push({ bx: x, by: SEAM + 8 + rnd() * 20, a: (rnd() - 0.5) * 1.1, h: 14 + 30 * rnd() ** 1.6, w: 3 + rnd() * 4, bend: (rnd() - 0.5) * 0.3, depth: rnd() * 0.4, split: false });
  }
  blades.sort((p, q) => p.depth - q.depth);

  // Achtergrond van de zode: een kort verloop vanaf de vallei naar de kleur van haar onderrand, dan de zode zelf tot het oppervlak.
  // Het oppervlak loopt ruim over de randen van de tegel door, zodat de vervaagde schaduw ook daar vol is (geen naad).
  const body = [];
  for (let x = W + 48; x >= -48; x -= 6) body.push([x, edge(x)]);
  sod.push(`<rect x="0" y="${SEAM - 54}" width="${W}" height="56" fill="url(#fade)"/>`);
  const cut = (dy) => `M-48 ${SEAM - 1}L${W + 48} ${SEAM - 1}L${path(body.map(([x, y]) => [x, y + dy])).slice(1)}Z`;
  // Schaduw van de zode op de snede: zacht en vervaagd, zoals licht dat van boven komt.
  sod.push(`<path d="${cut(7)}" fill="#000" fill-opacity="0.55" filter="url(#schaduw)"/>`);
  // De zode zelf: groen waar het gras staat, naar beneden donkere humus.
  sod.push(`<path d="${cut(0)}" fill="url(#zode)"/>`);
  // De snederand: een smalle, warme lip waar het licht op de doorgesneden grond valt.
  const lip = path(body.slice().reverse().map(([x, y]) => [x, y - 0.6]));
  sod.push(`<path d="${lip}" fill="none" stroke="#7a5d42" stroke-opacity="0.5" stroke-width="2.4" stroke-linejoin="round"/>`);
  sod.push(`<path d="${path(body.slice().reverse().map(([x, y]) => [x, y + 1.4]))}" fill="none" stroke="#a5835e" stroke-opacity="0.16" stroke-width="1.2"/>`);
  // Kluitjes en strooisel langs het oppervlak.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W;
    const y = edge(x) - 1 + rnd() * 5;
    const rx = 2 + rnd() * 6;
    const ry = rx * (0.4 + rnd() * 0.3);
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const t = (k / 7) * TAU;
      const j = 0.75 + rnd() * 0.4;
      pts.push([x + Math.cos(t) * rx * j, y + Math.sin(t) * ry * j]);
    }
    const litter = rnd() < 0.35;
    wrap(`${path(pts)}Z`, x - rx, x + rx, litter ? `fill="#6f5b3c" fill-opacity="${(0.3 + rnd() * 0.25).toFixed(2)}"` : 'fill="#211b15"');
  }
  for (const b of blades) {
    const tx = b.bx + Math.sin(b.a) * b.h;
    const ty = b.by - Math.cos(b.a) * b.h;
    const nx = Math.cos(b.a);
    const ny = Math.sin(b.a);
    const bend = b.bend * b.h;
    const L = [b.bx - (b.w / 2) * nx, b.by - (b.w / 2) * ny];
    const R = [b.bx + (b.w / 2) * nx, b.by + (b.w / 2) * ny];
    const k1 = [(L[0] + tx) / 2 + nx * bend, (L[1] + ty) / 2 + ny * bend];
    const k2 = [(R[0] + tx) / 2 + nx * bend, (R[1] + ty) / 2 + ny * bend];
    const shade = Math.min(DEPTH.length - 1, Math.floor(b.depth * DEPTH.length));
    const minX = Math.min(L[0], R[0], tx, k1[0]) - 2;
    const maxX = Math.max(L[0], R[0], tx, k2[0]) + 2;
    wrap(`M${r1(L[0])} ${r1(L[1])}Q${r1(k1[0])} ${r1(k1[1])} ${r1(tx)} ${r1(ty)}Q${r1(k2[0])} ${r1(k2[1])} ${r1(R[0])} ${r1(R[1])}Z`, minX, maxX, `fill="${DEPTH[shade]}"`);
    if (b.split) {
      const M = [b.bx, b.by];
      const km = [(M[0] + tx) / 2 + nx * bend, (M[1] + ty) / 2 + ny * bend];
      wrap(`M${r1(M[0])} ${r1(M[1])}Q${r1(km[0])} ${r1(km[1])} ${r1(tx)} ${r1(ty)}Q${r1(k2[0])} ${r1(k2[1])} ${r1(R[0])} ${r1(R[1])}Z`, minX, maxX, `fill="${LIGHT[shade]}"`);
    }
  }
  // Een paar schermbloemen zoals in de illustratie: een dunne steel met een koepeltje gele bolletjes.
  for (let i = 0; i < 3; i++) {
    const x = (i + 0.2 + rnd() * 0.6) * (W / 3);
    const top = SEAM - 60 - rnd() * 40;
    const lean = (rnd() - 0.5) * 14;
    const parts = [`<path d="M${r1(x)} ${SEAM + 12}Q${r1(x + lean * 0.3)} ${r1((SEAM + top) / 2)} ${r1(x + lean)} ${r1(top)}" fill="none" stroke="#3c4a32" stroke-width="1.4"/>`];
    for (let k = 0; k < 7; k++) {
      const t = Math.PI + (k / 6) * Math.PI;
      const rad = 9 + rnd() * 6;
      const fx = x + lean + Math.cos(t) * rad;
      const fy = top + 4 + Math.sin(t) * rad * 0.55;
      parts.push(`<path d="M${r1(x + lean)} ${r1(top + 4)}L${r1(fx)} ${r1(fy)}" fill="none" stroke="#3c4a32" stroke-width="0.8"/><circle cx="${r1(fx)}" cy="${r1(fy)}" r="${r1(2 + rnd() * 1.6)}" fill="#c9a94f"/>`);
    }
    sod.push(`<g>${parts.join('')}</g>`);
  }
  // Korrel zoals in de illustratie: fijne lichte en donkere spikkels, alleen op de getekende vormen.
  const grain = `<filter id="korrel" x="0" y="0" width="${W}" height="${SH}" filterUnits="userSpaceOnUse">`
    + '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="11" stitchTiles="stitch" result="ruis"/>'
    + '<feColorMatrix in="ruis" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 0.92  0 0 0 2.2 -1.25" result="licht"/>'
    + '<feColorMatrix in="ruis" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 0.95" result="donker"/>'
    + '<feComposite in="licht" in2="SourceAlpha" operator="in" result="licht2"/>'
    + '<feComposite in="donker" in2="SourceAlpha" operator="in" result="donker2"/>'
    + '<feComponentTransfer in="licht2" result="licht3"><feFuncA type="linear" slope="0.035"/></feComponentTransfer>'
    + '<feComponentTransfer in="donker2" result="donker3"><feFuncA type="linear" slope="0.14"/></feComponentTransfer>'
    + '<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="licht3"/><feMergeNode in="donker3"/></feMerge></filter>';
  // Alleen verticaal vervagen (dus geen naad tussen tegels), en niet boven de onderrand van de vallei.
  const shadow = `<filter id="schaduw" x="-48" y="${SEAM}" width="${W + 96}" height="${SH - SEAM}" filterUnits="userSpaceOnUse">`
    + '<feGaussianBlur stdDeviation="0 5.5"/></filter>';
  const fade = shadow + '<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#192a25" stop-opacity="0"/>'
    + '<stop offset="0.55" stop-color="#192a25" stop-opacity="0.45"/><stop offset="1" stop-color="#192a25"/></linearGradient>'
    + `<linearGradient id="zode" x1="0" y1="${SEAM}" x2="0" y2="${SEAM + 46}" gradientUnits="userSpaceOnUse"><stop offset="0.2" stop-color="#192a25"/><stop offset="0.55" stop-color="#1f231b"/><stop offset="1" stop-color="#271e17"/></linearGradient>`;
  writeFileSync('public/home/sod.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${SH}" viewBox="0 0 ${W} ${SH}"><defs>${fade}${grain}</defs><g filter="url(#korrel)">${sod.join('')}</g></svg>\n`);

  // ----- Wortels -----
  // Coördinaten van de worteltegel beginnen op de onderrand van de vallei (SEAM in de zode).
  const H = 440;
  const out = [];
  // Een wortel als vlak dat taps toeloopt: dik bij het oppervlak, haarfijn aan het eind.
  const taper = (points, w0, w1) => {
    const left = [];
    const right = [];
    points.forEach(([x, y], i) => {
      const [px, py] = points[Math.max(0, i - 1)];
      const [qx, qy] = points[Math.min(points.length - 1, i + 1)];
      const len = Math.hypot(qx - px, qy - py) || 1;
      const nx = -(qy - py) / len;
      const ny = (qx - px) / len;
      const w = (w0 + (w1 - w0) * (i / (points.length - 1))) / 2;
      left.push([x + nx * w, y + ny * w]);
      right.push([x - nx * w, y - ny * w]);
    });
    return `${path(left.concat(right.reverse()))}Z`;
  };
  const draw = (points, w0, w1, opacity) => {
    const xs = points.map(([x]) => x);
    const d = taper(points, w0, w1);
    for (const dx of [-W, 0, W]) {
      if (Math.max(...xs) + dx < -4 || Math.min(...xs) + dx > W + 4) continue;
      out.push(`<path d="${dx ? shift(d, dx) : d}" fill-opacity="${opacity.toFixed(2)}"/>`);
    }
  };
  const surface = (x) => edge(x) - SEAM;
  // De wortelzone: haarwortels in plukjes onder het gras, het dichtst vlak onder het oppervlak; meer korte dan lange.
  // Per pluk verschilt hoeveel er zichtbaar zijn, en tussen de plukken staan losse haarwortels: geen kam.
  for (const clump of clumps) {
    const n = Math.round((4 + 12 * clump.roots) * (0.5 + clump.scale * 0.5));
    for (let i = 0; i < n; i++) {
      const x = clump.x + (rnd() - 0.5) * 26;
      const length = (12 + 74 * rnd() ** 2) * (0.55 + clump.scale * 0.55);
      const points = walk(rnd, x, surface(x) - 3, Math.PI / 2 + (rnd() - 0.5) * 1.5, length, 5, 0.75, 0.05);
      draw(points, 0.9 + rnd() * 0.7, 0.2, 0.2 + rnd() * 0.26);
    }
  }
  for (let x = rnd() * 20; x < W; x += 9 + rnd() * 26) {
    const points = walk(rnd, x, surface(x) - 2, Math.PI / 2 + (rnd() - 0.5) * 1.2, 8 + 30 * rnd() ** 2, 4, 0.8, 0.05);
    draw(points, 0.7 + rnd() * 0.4, 0.2, 0.14 + rnd() * 0.16);
  }
  // Penwortels van struiken: weinig, dun en stil, met zijwortels die ook taps toelopen. Ze doven uit voor de tekst begint.
  const taps = 5;
  for (let i = 0; i < taps; i++) {
    const x0 = (i + 0.15 + rnd() * 0.7) * (W / taps);
    const length = 150 + rnd() * 170;
    const main = walk(rnd, x0, surface(x0) - 4, Math.PI / 2 + (rnd() - 0.5) * 0.5, length, 9, 0.5);
    const width = 2.6 + rnd() * 1.2;
    draw(main, width, 0.4, 0.36);
    let side = rnd() < 0.5 ? -1 : 1;
    for (let at = 3; at < main.length - 4; at += 3 + Math.floor(rnd() * 4)) {
      const [bx, by] = main[at];
      const depth = at / main.length;
      const lateral = walk(rnd, bx, by, Math.PI / 2 + side * (0.75 + rnd() * 0.5), (100 - depth * 60) * (0.45 + rnd() * 0.55), 6, 0.6, 0.06);
      draw(lateral, width * (1 - depth) * 0.5 + 0.5, 0.2, 0.3 - depth * 0.12);
      for (let k = 2; k < lateral.length - 1; k += 2 + Math.floor(rnd() * 3)) {
        const [hx, hy] = lateral[k];
        draw(walk(rnd, hx, hy, Math.PI / 2 + (rnd() - 0.5) * 1.6, 6 + rnd() * 14, 5, 0.8, 0.04), 0.6, 0.2, 0.16 + rnd() * 0.1);
      }
      side = -side;
    }
  }
  // Een warme, gedempte tint: wortels horen bij de grond, ze moeten niet oplichten.
  writeFileSync('public/home/roots.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="#dcc29c">${out.join('')}</svg>\n`);
}

// ---------- Steentjes en korrels ----------
{
  const GW = 900;
  const GH = 700;
  const rnd = random(4122026);
  const out = [];
  const shape = (cx, cy, rx, ry, turn) => {
    const corners = 7 + Math.floor(rnd() * 4);
    const points = [];
    for (let i = 0; i < corners; i++) {
      const a = (i / corners) * Math.PI * 2;
      const jitter = 0.78 + rnd() * 0.36;
      const x = Math.cos(a) * rx * jitter;
      const y = Math.sin(a) * ry * jitter;
      points.push([cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)]);
    }
    return `${path(points)}Z`;
  };
  const place = (svg, x, y, size) => {
    // Ook aan de overkant als hij over de rand valt, zodat de tegel naadloos herhaalt.
    for (const dx of [-GW, 0, GW]) for (const dy of [-GH, 0, GH]) {
      if (x + dx + size < 0 || x + dx - size > GW || y + dy + size < 0 || y + dy - size > GH) continue;
      out.push(svg.replace('TRANSFORM', `translate(${dx} ${dy})`));
    }
  };
  // Steentjes: een licht vlak met een donkere schaduw eronder.
  for (let i = 0; i < 46; i++) {
    const x = rnd() * GW;
    const y = rnd() * GH;
    const rx = 2.5 + 11 * rnd() ** 2.4;
    const ry = rx * (0.45 + rnd() * 0.35);
    const turn = (rnd() - 0.5) * 0.7;
    place(`<g transform="TRANSFORM"><path d="${shape(x, y + ry * 0.35, rx, ry, turn)}" fill="#000" fill-opacity="0.2"/><path d="${shape(x, y, rx, ry, turn)}" fill="#fff3df" fill-opacity="${(0.05 + rnd() * 0.05).toFixed(2)}"/></g>`, x, y, rx + 2);
  }
  // Korrels.
  for (let i = 0; i < 260; i++) {
    const x = rnd() * GW;
    const y = rnd() * GH;
    const size = 0.5 + rnd() * 1.3;
    const light = rnd() < 0.6;
    place(`<circle transform="TRANSFORM" cx="${r1(x)}" cy="${r1(y)}" r="${r1(size)}" fill="${light ? '#fff0d6' : '#000'}" fill-opacity="${(light ? 0.07 + rnd() * 0.08 : 0.12 + rnd() * 0.1).toFixed(2)}"/>`, x, y, size);
  }
  writeFileSync('public/home/grain.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${GW}" height="${GH}" viewBox="0 0 ${GW} ${GH}">${out.join('')}</svg>\n`);
}
console.log('public/home/sod.svg, roots.svg en grain.svg geschreven');
