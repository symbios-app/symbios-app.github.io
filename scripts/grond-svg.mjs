// Tekent de grond onder de vallei op de startpagina (docs/decisions/012-de-grond-in.md):
//   public/home/roots.svg  een wortelmat: dichte haarwortels bovenin en een paar vertakte penwortels
//   public/home/grain.svg  onregelmatige steentjes en korrels
// Beide tegels sluiten links en rechts op elkaar aan (repeat-x). Vaste toevalsreeks: elke keer hetzelfde beeld.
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
const r0 = (n) => Math.round(n);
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

// ---------- Wortels ----------
const W = 1600;
const H = 440;
{
  const rnd = random(20261204);
  const out = [];
  // Een wortel die over de rand van de tegel loopt, ook aan de overkant, zodat de herhaling naadloos is.
  const draw = (points, width, opacity) => {
    const xs = points.map(([x]) => x);
    const style = `stroke-width="${r1(width)}" stroke-opacity="${opacity.toFixed(2)}"`;
    for (const dx of [-W, 0, W]) {
      if (Math.max(...xs) + dx < -2 || Math.min(...xs) + dx > W + 2) continue;
      out.push(`<path d="${path(points.map(([x, y]) => [x + dx, y]), r0)}" ${style}/>`);
    }
  };
  // Haarwortels van het gras: dicht, kort en fijn; meer korte dan lange.
  for (let x = 0; x < W; x += 4 + rnd() * 9) {
    const length = 14 + 78 * rnd() ** 2.2;
    const points = walk(rnd, x, -2, Math.PI / 2 + (rnd() - 0.5) * 0.9, length, 5, 0.7, 0.05);
    draw(points, 0.5 + rnd() * 0.8, 0.22 + rnd() * 0.34);
  }
  // Penwortels van struiken en bomen: weinig, lang, dunner naar beneden, met zijwortels.
  const taps = 7;
  for (let i = 0; i < taps; i++) {
    const x0 = (i + 0.15 + rnd() * 0.7) * (W / taps);
    const length = 190 + rnd() * 230;
    const main = walk(rnd, x0, -2, Math.PI / 2 + (rnd() - 0.5) * 0.4, length, 9, 0.45);
    const width = 2.4 + rnd() * 1.8;
    // Taps: het stuk dichter bij de oppervlakte is dikker.
    const parts = 5;
    for (let p = 0; p < parts; p++) {
      const from = Math.floor((p * (main.length - 1)) / parts);
      const to = Math.floor(((p + 1) * (main.length - 1)) / parts);
      draw(main.slice(from, to + 1), width * (1 - p / parts) + 0.5, 0.5 - p * 0.05);
    }
    // Zijwortels, afwisselend links en rechts, korter naar beneden.
    let side = rnd() < 0.5 ? -1 : 1;
    for (let at = 3; at < main.length - 4; at += 3 + Math.floor(rnd() * 4)) {
      const [bx, by] = main[at];
      const depth = at / main.length;
      const lateral = walk(rnd, bx, by, Math.PI / 2 + side * (0.75 + rnd() * 0.5), (110 - depth * 70) * (0.5 + rnd() * 0.6), 6, 0.6, 0.06);
      draw(lateral, (width * (1 - depth) * 0.45) + 0.5, 0.34 - depth * 0.12);
      // Haartjes aan de zijwortel.
      for (let k = 2; k < lateral.length - 1; k += 2 + Math.floor(rnd() * 3)) {
        const [hx, hy] = lateral[k];
        draw(walk(rnd, hx, hy, Math.PI / 2 + (rnd() - 0.5) * 1.6, 8 + rnd() * 16, 4, 0.8, 0.04), 0.5, 0.2 + rnd() * 0.12);
      }
      side = -side;
    }
  }
  writeFileSync('public/home/roots.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" stroke="#f3e2c6" stroke-linecap="round" stroke-linejoin="round">${out.join('')}</svg>\n`);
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
console.log('public/home/roots.svg en grain.svg geschreven');
